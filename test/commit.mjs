/** Offline snapshot transaction and per-path serialization regressions. */
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { apply, loadData } from '../lib/index.js';
import { SnapshotCommitUncertainError } from '../lib/snapshot-error.js';

const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'linksub-commit-'));
const previousHome = process.env.DSH_HOME;
const previousFetch = globalThis.fetch;
const originalRename = fsp.rename;
const originalWriteFile = fsp.writeFile;
const originalRm = fsp.rm;
const requestLog = [];
const releases = new Set();
const operations = new Set();
let selfHook = null;
let renameHook = null;
let writeFileHook = null;
let rmHook = null;
let failFetches = false;

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
	releases.add(resolve);
	return { promise, resolve, reject };
}

function track(promise) {
	operations.add(promise);
	promise.then(() => operations.delete(promise), () => operations.delete(promise));
	return promise;
}

const immediate = () => new Promise((resolve) => setImmediate(resolve));
async function withTimeout(promise, label, ms = 5000) {
	let timer;
	try {
		return await Promise.race([
			promise,
			new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Timed out: ${label}`)), ms); }),
		]);
	} finally {
		clearTimeout(timer);
	}
}

function jsonResponse(payload) {
	return { status: 200, text: async () => JSON.stringify(payload) };
}

function userResponse(token) {
	return jsonResponse({
		success: true,
		data: { id: 1, username: token, quota: 500000, used_quota: 0, request_count: 1 },
	});
}

globalThis.fetch = async (input, init = {}) => {
	const raw = String(input);
	const url = new URL(raw);
	const authorization = init.headers?.authorization ?? '';
	const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
	requestLog.push({ raw, token, pathname: url.pathname });
	assert.ok(['https://linksub.fun', 'https://api.linksub.fun'].includes(url.origin), raw);
	assert.equal(init.redirect, 'manual');
	assert.ok(init.signal, `missing signal: ${raw}`);
	if (authorization !== '') assert.ok(token.startsWith('FAKE-'), `unexpected authorization: ${authorization}`);
	if (url.pathname !== '/api/status') assert.ok(token.startsWith('FAKE-'), `missing fake auth: ${raw}`);
	if (failFetches) throw new Error('fetch disabled for memory probe');
	if (init.signal.aborted) throw init.signal.reason;

	if (url.pathname === '/api/status') {
		return jsonResponse({ success: true, data: {
			quota_per_unit: 500000,
			quota_display_type: 'USD',
			usd_exchange_rate: 1,
		} });
	}
	if (url.pathname === '/api/pricing') {
		return jsonResponse({ success: true, data: [], group_ratio: { default: 1 }, usable_group: {} });
	}
	if (url.pathname === '/api/perf-metrics/summary') {
		return jsonResponse({ success: true, data: { models: [] } });
	}
	if (url.pathname === '/api/user/self') {
		return selfHook ? selfHook({ token, url, init }) : userResponse(token);
	}
	if (url.pathname === '/api/data/self') return jsonResponse({ success: true, data: [] });
	if (url.pathname === '/api/token/' || url.pathname === '/api/user/topup/self') {
		return jsonResponse({ success: true, data: { total: 0, items: [] } });
	}
	throw new Error(`unexpected fetch: ${raw}`);
};

fsp.rename = async (from, to) => {
	if (renameHook) return renameHook(from, to, originalRename);
	return originalRename(from, to);
};
fsp.writeFile = async (file, data, options) => {
	if (writeFileHook) return writeFileHook(file, data, options, originalWriteFile);
	return originalWriteFile(file, data, options);
};
fsp.rm = async (file, options) => {
	if (rmHook) return rmHook(file, options, originalRm);
	return originalRm(file, options);
};

async function makePaths(name, token) {
	const dir = path.join(tempRoot, name);
	const p = {
		dir,
		credentials: path.join(dir, 'credentials.json'),
		cache: path.join(dir, 'last-good.json'),
		diag: path.join(dir, 'diag.log'),
	};
	await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
	await fsp.writeFile(p.credentials, JSON.stringify({ accessToken: token }), { mode: 0o600 });
	return p;
}

async function makeRoutePaths(name, token) {
	const home = path.join(tempRoot, name);
	process.env.DSH_HOME = home;
	const dir = path.join(home, 'linksub-usage');
	const p = {
		dir,
		credentials: path.join(dir, 'credentials.json'),
		cache: path.join(dir, 'last-good.json'),
		diag: path.join(dir, 'diag.log'),
	};
	await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
	await fsp.writeFile(p.credentials, JSON.stringify({ accessToken: token }), { mode: 0o600 });
	let route;
	apply({
		webServer: { register(value) { route = value; return () => {}; } },
		effect(fn) { return fn(); },
		logger: { info() {}, warn() {} },
	});
	assert.ok(route);
	return { p, route };
}

async function invokeRoute(route, sub, body) {
	const bytes = body === undefined ? null : Buffer.from(JSON.stringify(body));
	let sent = false;
	const req = Object.assign(new Readable({
		read() {
			if (sent) return;
			sent = true;
			if (bytes !== null) this.push(bytes);
			this.push(null);
		},
	}), { method: 'POST', url: `/api/dsh-linksub${sub}`, headers: {} });
	let status = 0;
	let raw = '';
	const res = {
		writeHead(code) { status = code; return res; },
		end(chunk) { if (chunk !== undefined) raw += String(chunk); },
	};
	await route.handler(req, res, { principal: { kind: 'owner' } });
	return { status, json: raw === '' ? undefined : JSON.parse(raw) };
}

function isNewSnapshotRename(from, to, p) {
	return to === p.cache && String(from).startsWith(`${p.cache}.`) && String(from).includes('.new.');
}

async function assertNoTemporaryFiles(p) {
	const entries = await fsp.readdir(p.dir);
	assert.deepEqual(entries.filter((name) => name.startsWith(`${path.basename(p.cache)}.`)), []);
}

async function assertMemoryNotCommitted(p) {
	const before = requestLog.length;
	failFetches = true;
	try {
		await assert.rejects(withTimeout(loadData(p, { force: false }), 'uncached memory probe'));
	} finally {
		failFetches = false;
	}
	assert.ok(requestLog.length > before, 'cancelled data incorrectly satisfied the memory cache');
}

async function assertAbort(promise, controller, label) {
	await assert.rejects(
		withTimeout(promise, label),
		(error) => error === controller.signal.reason || error?.name === 'AbortError',
	);
}

async function readSnapshot(p) {
	return JSON.parse(await fsp.readFile(p.cache, 'utf8'));
}

async function rejection(promise) {
	try {
		await promise;
		return null;
	} catch (error) {
		return error;
	}
}

try {
	process.env.DSH_HOME = tempRoot;

	// 1. Abort before the rename call: no destination and no memory commit.
	{
		const token = 'FAKE-ABORT-BEFORE-RENAME';
		const p = await makePaths('abort-before-rename', token);
		const controller = new AbortController();
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				controller.abort();
				throw controller.signal.reason;
			}
			return original(from, to);
		};
		await assertAbort(track(loadData(p, { force: true, signal: controller.signal })), controller, 'abort before rename');
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), false);
		await assertNoTemporaryFiles(p);
		await assertMemoryNotCommitted(p);
		renameHook = null;
	}

	// 2. Abort while rename is in flight: restore the exact previous bytes.
	{
		const token = 'FAKE-ABORT-DURING-RENAME';
		const p = await makePaths('abort-during-rename', token);
		const oldContent = Buffer.from(`${JSON.stringify({ fetchedAt: 1, user: { username: 'FAKE-OLD-DURING' }, tokens: [] }, null, 2)}\n`);
		await fsp.writeFile(p.cache, oldContent, { mode: 0o600 });
		const controller = new AbortController();
		let abortedDuringRename = false;
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				const pending = original(from, to);
				controller.abort();
				abortedDuringRename = true;
				await pending;
				return;
			}
			return original(from, to);
		};
		await assertAbort(track(loadData(p, { force: true, signal: controller.signal })), controller, 'abort during rename');
		assert.equal(abortedDuringRename, true);
		assert.deepEqual(await fsp.readFile(p.cache), oldContent);
		await assertNoTemporaryFiles(p);
		await assertMemoryNotCommitted(p);
		renameHook = null;
	}

	// 3. Abort after rename but before the synchronous memory commit.
	{
		const token = 'FAKE-ABORT-AFTER-RENAME';
		const p = await makePaths('abort-after-rename', token);
		const oldContent = Buffer.from(`${JSON.stringify({ fetchedAt: 2, user: { username: 'FAKE-OLD-AFTER' }, tokens: [] }, null, 2)}\n`);
		await fsp.writeFile(p.cache, oldContent, { mode: 0o600 });
		const controller = new AbortController();
		let abortedAfterRename = false;
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				await original(from, to);
				controller.abort();
				abortedAfterRename = true;
				return;
			}
			return original(from, to);
		};
		await assertAbort(track(loadData(p, { force: true, signal: controller.signal })), controller, 'abort after rename');
		assert.equal(abortedAfterRename, true);
		assert.deepEqual(await fsp.readFile(p.cache), oldContent);
		await assertNoTemporaryFiles(p);
		await assertMemoryNotCommitted(p);
		renameHook = null;
	}

	// 4. Rollback write failure is an uncertain commit, not a normal cancellation.
	{
		const token = 'FAKE-ROLLBACK-WRITE-ERROR';
		const p = await makePaths('rollback-write-error', token);
		await fsp.writeFile(p.cache, JSON.stringify({ user: { username: 'FAKE-OLD-ROLLBACK-WRITE' }, tokens: [] }), { mode: 0o600 });
		const controller = new AbortController();
		const rollbackError = Object.assign(new Error('fake rollback write failure'), { code: 'ENOSPC' });
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				await original(from, to);
				controller.abort();
				return;
			}
			return original(from, to);
		};
		writeFileHook = async (file, data, options, original) => {
			if (String(file).includes('.rollback.')) throw rollbackError;
			return original(file, data, options);
		};
		const error = await rejection(withTimeout(track(loadData(p, { force: true, signal: controller.signal })), 'rollback write failure'));
		assert.ok(error instanceof SnapshotCommitUncertainError);
		assert.equal(error.name, 'SnapshotCommitUncertainError');
		assert.equal(error.cause, controller.signal.reason);
		assert.equal(error.rollbackError, rollbackError);
		await assertNoTemporaryFiles(p);
		await assertMemoryNotCommitted(p);
		renameHook = null;
		writeFileHook = null;
	}

	// 5. Rollback rename failure preserves both the original cause and rollback error.
	{
		const token = 'FAKE-ROLLBACK-RENAME-ERROR';
		const p = await makePaths('rollback-rename-error', token);
		await fsp.writeFile(p.cache, JSON.stringify({ user: { username: 'FAKE-OLD-ROLLBACK-RENAME' }, tokens: [] }), { mode: 0o600 });
		const controller = new AbortController();
		const rollbackError = Object.assign(new Error('fake rollback rename failure'), { code: 'EIO' });
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				await original(from, to);
				controller.abort();
				return;
			}
			if (String(from).includes('.rollback.')) throw rollbackError;
			return original(from, to);
		};
		const error = await rejection(withTimeout(track(loadData(p, { force: true, signal: controller.signal })), 'rollback rename failure'));
		assert.ok(error instanceof SnapshotCommitUncertainError);
		assert.equal(error.cause, controller.signal.reason);
		assert.equal(error.rollbackError, rollbackError);
		await assertNoTemporaryFiles(p);
		await assertMemoryNotCommitted(p);
		renameHook = null;
	}

	// 6. Non-cancellation disk errors still degrade to a usable memory-only result.
	{
		const token = 'FAKE-DISK-ERROR';
		const p = await makePaths('disk-error', token);
		writeFileHook = async (file, data, options, original) => {
			if (String(file).startsWith(`${p.cache}.`) && String(file).includes('.new.')) {
				const error = new Error('fake disk full');
				error.code = 'ENOSPC';
				throw error;
			}
			return original(file, data, options);
		};
		const result = await withTimeout(loadData(p, { force: true }), 'disk error fallback');
		assert.equal(result.user.username, token);
		assert.deepEqual(result.partial, []);
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), false);
		await assertNoTemporaryFiles(p);
		writeFileHook = null;

		const before = requestLog.length;
		failFetches = true;
		let cached;
		try {
			cached = await loadData(p, { force: false });
		} finally {
			failFetches = false;
		}
		assert.equal(cached.cached, true);
		assert.equal(cached.user.username, token);
		assert.equal(requestLog.length, before, 'memory-only fallback was not cached');
	}

	// 7. Same path: the new operation cannot start before the old one fully commits.
	{
		const oldToken = 'FAKE-SERIAL-OLD';
		const newToken = 'FAKE-SERIAL-NEW';
		const p = await makePaths('serial', oldToken);
		const oldStarted = deferred();
		const newStarted = deferred();
		const releaseOld = deferred();
		const releaseNew = deferred();
		const commits = [];
		let newStartedEarly = false;
		selfHook = ({ token }) => {
			if (token === oldToken) {
				oldStarted.resolve();
				return releaseOld.promise.then(() => userResponse(token));
			}
			if (token === newToken) {
				newStartedEarly = true;
				newStarted.resolve();
				return releaseNew.promise.then(() => userResponse(token));
			}
			throw new Error(`unexpected serial token: ${token}`);
		};
		renameHook = async (from, to, original) => {
			if (isNewSnapshotRename(from, to, p)) {
				const pending = JSON.parse(await fsp.readFile(from, 'utf8'));
				commits.push(pending.user.username);
			}
			return original(from, to);
		};

		const oldOperation = track(loadData(p, { force: true }));
		await withTimeout(oldStarted.promise, 'old operation start');
		await fsp.writeFile(p.credentials, JSON.stringify({ accessToken: newToken }), { mode: 0o600 });
		const newOperation = track(loadData(p, { force: true }));
		await immediate();
		assert.equal(newStartedEarly, false, 'new same-path operation started before old completion');
		releaseOld.resolve();
		const oldResult = await withTimeout(oldOperation, 'old operation completion');
		await withTimeout(newStarted.promise, 'new operation start after old commit');
		releaseNew.resolve();
		const newResult = await withTimeout(newOperation, 'new operation completion');
		assert.equal(oldResult.user.username, oldToken);
		assert.equal(newResult.user.username, newToken);
		assert.deepEqual(commits, [oldToken, newToken]);
		assert.equal((await readSnapshot(p)).user.username, newToken, 'old operation overwrote new snapshot');
		selfHook = null;
		renameHook = null;

		const before = requestLog.length;
		failFetches = true;
		let cached;
		try {
			cached = await loadData(p, { force: false });
		} finally {
			failFetches = false;
		}
		assert.equal(cached.cached, true);
		assert.equal(cached.user.username, newToken);
		assert.equal(requestLog.length, before);
	}

	// 8. Different paths run concurrently and keep independent memory entries.
	{
		const tokenA = 'FAKE-PARALLEL-A';
		const tokenB = 'FAKE-PARALLEL-B';
		const pA = await makePaths('parallel-a', tokenA);
		const pB = await makePaths('parallel-b', tokenB);
		const startedA = deferred();
		const startedB = deferred();
		const releaseA = deferred();
		const releaseB = deferred();
		selfHook = ({ token }) => {
			if (token === tokenA) {
				startedA.resolve();
				return releaseA.promise.then(() => userResponse(token));
			}
			if (token === tokenB) {
				startedB.resolve();
				return releaseB.promise.then(() => userResponse(token));
			}
			throw new Error(`unexpected parallel token: ${token}`);
		};
		const operationA = track(loadData(pA, { force: true }));
		const operationB = track(loadData(pB, { force: true }));
		await withTimeout(Promise.all([startedA.promise, startedB.promise]), 'different paths must run in parallel');
		releaseA.resolve();
		releaseB.resolve();
		const [resultA, resultB] = await withTimeout(Promise.all([operationA, operationB]), 'parallel completion');
		assert.equal(resultA.user.username, tokenA);
		assert.equal(resultB.user.username, tokenB);
		assert.equal((await readSnapshot(pA)).user.username, tokenA);
		assert.equal((await readSnapshot(pB)).user.username, tokenB);
		selfHook = null;

		const before = requestLog.length;
		failFetches = true;
		let cachedA;
		let cachedB;
		try {
			[cachedA, cachedB] = await Promise.all([loadData(pA, { force: false }), loadData(pB, { force: false })]);
		} finally {
			failFetches = false;
		}
		assert.equal(cachedA.cached, true);
		assert.equal(cachedB.cached, true);
		assert.equal(cachedA.user.username, tokenA);
		assert.equal(cachedB.user.username, tokenB);
		assert.equal(requestLog.length, before, 'one path cleared the other path memory cache');
	}

	// 9. Disconnect wins the queue: a waiting old load sees no credentials and cannot rebuild state.
	{
		const token = 'FAKE-DISCONNECT-FIRST';
		const { p, route } = await makeRoutePaths('disconnect-first', token);
		const deleteStarted = deferred();
		const releaseDelete = deferred();
		let blocked = false;
		rmHook = async (file, options, original) => {
			if (file === p.credentials && !blocked) {
				blocked = true;
				deleteStarted.resolve();
				await releaseDelete.promise;
			}
			return original(file, options);
		};
		const disconnect = track(invokeRoute(route, '/disconnect'));
		await withTimeout(deleteStarted.promise, 'disconnect delete start');
		const before = requestLog.length;
		const oldOperation = track(loadData(p, { force: true }));
		await immediate();
		releaseDelete.resolve();
		const response = await withTimeout(disconnect, 'disconnect completion');
		assert.equal(response.status, 200);
		assert.equal(response.json.ok, true);
		const error = await rejection(withTimeout(oldOperation, 'old load after disconnect'));
		assert.equal(error?.kind, 'no-credentials');
		assert.equal(requestLog.length, before, 'old load fetched after credentials were deleted');
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), false);
		rmHook = null;
	}

	// 10. Old load wins the queue: its commit finishes, then disconnect deletes disk and memory.
	{
		const token = 'FAKE-DISCONNECT-AFTER-OLD';
		const { p, route } = await makeRoutePaths('disconnect-after-old', token);
		const oldStarted = deferred();
		const releaseOld = deferred();
		selfHook = ({ token: current }) => {
			assert.equal(current, token);
			oldStarted.resolve();
			return releaseOld.promise.then(() => userResponse(current));
		};
		const oldOperation = track(loadData(p, { force: true }));
		await withTimeout(oldStarted.promise, 'old load before disconnect');
		let disconnectDone = false;
		const disconnect = track(invokeRoute(route, '/disconnect').then((response) => {
			disconnectDone = true;
			return response;
		}));
		await immediate();
		assert.equal(disconnectDone, false, 'disconnect bypassed the old load queue');
		releaseOld.resolve();
		const oldResult = await withTimeout(oldOperation, 'old commit before disconnect');
		assert.equal(oldResult.user.username, token);
		const response = await withTimeout(disconnect, 'disconnect after old commit');
		assert.equal(response.status, 200);
		assert.equal(await fsp.stat(p.credentials).then(() => true, () => false), false);
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), false);
		selfHook = null;

		// Recreate only the fake credential: a cache hit would prove memory was not invalidated.
		await fsp.writeFile(p.credentials, JSON.stringify({ accessToken: token }), { mode: 0o600 });
		const before = requestLog.length;
		failFetches = true;
		let error;
		try {
			error = await rejection(loadData(p, { force: false }));
		} finally {
			failFetches = false;
		}
		assert.ok(error, 'disconnect left the old memory entry usable');
		assert.ok(requestLog.length > before);
	}

	// 11. Token replacement waits for old load, removes old snapshot and invalidates old memory.
	{
		const oldToken = 'FAKE-TOKEN-OLD';
		const newToken = 'FAKE-TOKEN-NEW';
		const { p, route } = await makeRoutePaths('token-after-old', oldToken);
		const oldStarted = deferred();
		const releaseOld = deferred();
		let probeStarted = false;
		selfHook = ({ token }) => {
			if (token === oldToken) {
				oldStarted.resolve();
				return releaseOld.promise.then(() => userResponse(token));
			}
			assert.equal(token, newToken);
			probeStarted = true;
			return userResponse(token);
		};
		const oldOperation = track(loadData(p, { force: true }));
		await withTimeout(oldStarted.promise, 'old load before token replacement');
		const replacement = track(invokeRoute(route, '/token', { accessToken: newToken }));
		await immediate();
		assert.equal(probeStarted, false, 'token probe bypassed the old load queue');
		releaseOld.resolve();
		await withTimeout(oldOperation, 'old commit before token replacement');
		const response = await withTimeout(replacement, 'token replacement completion');
		assert.equal(response.status, 200);
		assert.equal(response.json.ok, true);
		assert.equal(probeStarted, true);
		assert.equal(JSON.parse(await fsp.readFile(p.credentials, 'utf8')).accessToken, newToken);
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), false, 'old snapshot survived token replacement');

		const before = requestLog.length;
		failFetches = true;
		let error;
		try {
			error = await rejection(loadData(p, { force: false }));
		} finally {
			failFetches = false;
		}
		assert.ok(error, 'token replacement left old memory usable');
		assert.ok(requestLog.length > before);
		selfHook = null;
		const newResult = await withTimeout(loadData(p, { force: true }), 'new token load');
		assert.equal(newResult.user.username, newToken);
		assert.equal((await readSnapshot(p)).user.username, newToken);
	}

	// 12. Token probe wins the queue: a waiting old operation reads the new credential.
	{
		const oldToken = 'FAKE-TOKEN-BEFORE-OLD';
		const newToken = 'FAKE-TOKEN-AFTER-OLD';
		const { p, route } = await makeRoutePaths('token-before-old', oldToken);
		const probeStarted = deferred();
		const releaseProbe = deferred();
		selfHook = ({ token }) => {
			assert.equal(token, newToken);
			probeStarted.resolve();
			return releaseProbe.promise.then(() => userResponse(token));
		};
		const replacement = track(invokeRoute(route, '/token', { accessToken: newToken }));
		await withTimeout(probeStarted.promise, 'token probe before old load');
		const oldOperation = track(loadData(p, { force: true }));
		releaseProbe.resolve();
		const response = await withTimeout(replacement, 'token probe completion');
		assert.equal(response.status, 200);
		const result = await withTimeout(oldOperation, 'old operation after token replacement');
		assert.equal(result.user.username, newToken, 'waiting operation used the old credential');
		assert.equal((await readSnapshot(p)).user.username, newToken);
		selfHook = null;
	}

	// 13. Delete failures reach the route as failure and still invalidate memory via finally.
	{
		const token = 'FAKE-DELETE-FAILURE';
		const { p, route } = await makeRoutePaths('delete-failure', token);
		await withTimeout(loadData(p, { force: true }), 'populate before delete failure');
		const credentialError = Object.assign(new Error('fake credential rm failure'), { code: 'EACCES' });
		const cacheError = Object.assign(new Error('fake cache rm failure'), { code: 'EIO' });
		rmHook = async (file, options, original) => {
			if (file === p.credentials) throw credentialError;
			if (file === p.cache) throw cacheError;
			return original(file, options);
		};
		const response = await withTimeout(invokeRoute(route, '/disconnect'), 'failed disconnect');
		assert.equal(response.status, 500);
		assert.equal(response.json.ok, false);
		assert.match(response.json.message, /无法删除凭据或快照/);
		rmHook = null;
		assert.equal(await fsp.stat(p.credentials).then(() => true, () => false), true);
		assert.equal(await fsp.stat(p.cache).then(() => true, () => false), true);

		const before = requestLog.length;
		failFetches = true;
		let error;
		try {
			error = await rejection(loadData(p, { force: false }));
		} finally {
			failFetches = false;
		}
		assert.ok(error, 'failed disconnect returned ok or left memory valid');
		assert.ok(requestLog.length > before);
	}

	console.log('COMMIT_OK: uncertain rollback, credential lifecycle queues, delete failures, transaction and per-path ordering');
} finally {
	for (const resolve of releases) resolve();
	await Promise.allSettled([...operations]);
	selfHook = null;
	renameHook = null;
	writeFileHook = null;
	rmHook = null;
	failFetches = false;
	fsp.rename = originalRename;
	fsp.writeFile = originalWriteFile;
	fsp.rm = originalRm;
	if (previousFetch === undefined) delete globalThis.fetch;
	else globalThis.fetch = previousFetch;
	if (previousHome === undefined) delete process.env.DSH_HOME;
	else process.env.DSH_HOME = previousHome;
	await fsp.rm(tempRoot, { recursive: true, force: true });
}
