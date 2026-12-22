/**
 * Offline runtime regression for independent service mounting and cancellation.
 * Run directly with: node test/runtime.mjs
 *
 * No real credentials or network are used.  The only credentials read by the
 * plugin are the explicitly fake file created below in a fresh temporary DSH_HOME.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const FAKE_TOKEN = 'FAKE-TOKEN-OFFLINE-RUNTIME-NOT-REAL';
const SITE_ORIGINS = new Set(['https://linksub.fun', 'https://api.linksub.fun']);
const COLLECTION_PATHS = ['/api/data/self', '/api/token/', '/api/user/topup/self'];

const tempHome = await fsp.mkdtemp(path.join(os.tmpdir(), 'linksub-runtime-'));
const previousHome = process.env.DSH_HOME;
const previousFetch = globalThis.fetch;
const dataDir = path.join(tempHome, 'linksub-usage');
const cacheFile = path.join(dataDir, 'last-good.json');

const fetchCalls = [];
const unexpectedRequests = [];
const collectionRecords = [];
const selfState = { fetchReturned: false, bodyRead: false };

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const collectionStarted = deferred();
const selfBodyRead = deferred();
const immediate = () => new Promise((resolve) => setImmediate(resolve));

async function withTimeout(promise, ms, label) {
	let timer;
	try {
		return await Promise.race([
			promise,
			new Promise((_, reject) => {
				timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), ms);
			}),
		]);
	} finally {
		clearTimeout(timer);
	}
}

function abortError(signal, url) {
	if (signal?.reason?.name === 'AbortError') return signal.reason;
	const error = new Error(`Aborted: ${url}`);
	error.name = 'AbortError';
	return error;
}

function waitForCollection(url, signal) {
	const record = { url, signal, settled: false, error: undefined };
	collectionRecords.push(record);
	if (COLLECTION_PATHS.every((pathname) => collectionRecords.some((item) => new URL(item.url).pathname === pathname))) {
		collectionStarted.resolve();
	}
	return new Promise((resolve, reject) => {
		const onAbort = () => {
			signal?.removeEventListener('abort', onAbort);
			record.settled = true;
			record.error = abortError(signal, url);
			reject(record.error);
		};
		if (!signal) {
			record.settled = true;
			record.error = new Error(`Missing abort signal: ${url}`);
			reject(record.error);
		} else if (signal.aborted) {
			onAbort();
		} else {
			signal.addEventListener('abort', onAbort, { once: true });
		}
	});
}

function jsonResponse(payload, status = 200, onText) {
	return {
		status,
		async text() {
			onText?.();
			return JSON.stringify(payload);
		},
	};
}

function unexpected(message) {
	unexpectedRequests.push(message);
	return new Error(message);
}

/** Every fetch is handled here; there is deliberately no real-fetch fallback. */
async function mockFetch(input, init = {}) {
	const raw = String(input);
	let url;
	try {
		url = new URL(raw);
	} catch {
		throw unexpected(`Unexpected non-URL fetch: ${raw}`);
	}
	fetchCalls.push({ url: raw, method: init.method ?? 'GET' });
	if (!SITE_ORIGINS.has(url.origin)) throw unexpected(`Unexpected fetch origin: ${raw}`);
	if ((init.method ?? 'GET') !== 'GET') throw unexpected(`Unexpected fetch method: ${raw}`);
	if (init.redirect !== 'manual') throw unexpected(`Unexpected redirect mode: ${raw}`);
	if (!init.signal) throw unexpected(`Missing fetch signal: ${raw}`);

	const authorization = init.headers?.authorization;
	if (authorization !== undefined && authorization !== `Bearer ${FAKE_TOKEN}`) {
		throw unexpected(`Unexpected authorization for ${url.pathname}`);
	}
	const needsAuth = url.pathname !== '/api/status';
	if (needsAuth && authorization !== `Bearer ${FAKE_TOKEN}`) {
		throw unexpected(`Missing fake authorization for ${url.pathname}`);
	}
	if (init.signal.aborted) throw abortError(init.signal, raw);

	if (url.pathname === '/api/status' && url.search === '') {
		return jsonResponse({
			success: true,
			data: {
				quota_per_unit: 500000,
				price: 7.3,
				quota_display_type: 'USD',
				usd_exchange_rate: 1,
			},
		});
	}
	if (url.pathname === '/api/pricing' && url.search === '') {
		return jsonResponse({
			success: true,
			data: [{
				model_name: 'offline-fake-model',
				model_ratio: 1,
				completion_ratio: 1,
				enable_groups: ['default'],
			}],
			group_ratio: { default: 1 },
			usable_group: { default: 'offline fake group' },
		});
	}
	if (url.pathname === '/api/perf-metrics/summary' && url.search === '?hours=24') {
		return jsonResponse({
			success: true,
			data: {
				models: [{
					model_name: 'offline-fake-model',
					avg_latency_ms: 12,
					success_rate: 100,
					avg_tps: 34,
				}],
			},
		});
	}
	if (url.pathname === '/api/user/self' && url.search === '') {
		selfState.fetchReturned = true;
		return jsonResponse({
			success: true,
			data: {
				id: 1,
				username: 'offline-fake-user',
				quota: 500000,
				used_quota: 0,
				request_count: 1,
			},
		}, 200, () => {
			selfState.bodyRead = true;
			// Let the real request/get/soft promise chain finish before the test aborts.
			setImmediate(() => selfBodyRead.resolve());
		});
	}
	if (url.pathname === '/api/data/self') {
		const keys = [...url.searchParams.keys()].sort();
		if (keys.join(',') !== 'end_timestamp,start_timestamp') {
			throw unexpected(`Unexpected data/self query: ${raw}`);
		}
		return waitForCollection(raw, init.signal);
	}
	if (url.pathname === '/api/token/' && url.search === '?p=1&page_size=100') {
		return waitForCollection(raw, init.signal);
	}
	if (url.pathname === '/api/user/topup/self' && url.search === '?p=1&page_size=20') {
		return waitForCollection(raw, init.signal);
	}
	throw unexpected(`Unexpected fetch address: ${raw}`);
}

/** A small Cordis-like host: an unavailable service never runs its callback. */
function makeHost(...availableServices) {
	const state = { injections: [], routes: [], panels: new Map(), settings: [] };
	const root = {
		logger: { info() {}, warn() {} },
		effect(fn) { return fn(); },
		inject(services, callback) {
			assert.equal(services.length, 1);
			const service = services[0];
			state.injections.push([...services]);
			if (!availableServices.includes(service)) return undefined;
			const child = Object.create(root);
			if (service === 'webServer') {
				child.webServer = {
					register(route) {
						state.routes.push(route);
						return () => {};
					},
				};
			} else if (service === 'dshGo') {
				child.dshGo = {
					panel(id, definition) { state.panels.set(id, definition); },
					settings(definition) { state.settings.push(definition); },
				};
			} else {
				throw new Error(`Unexpected service: ${service}`);
			}
			return callback(child);
		},
	};
	return { root, state };
}

let controller;
let refreshPromise;
try {
	process.env.DSH_HOME = tempHome;
	globalThis.fetch = mockFetch;
	const plugin = await import('../lib/index.js');
	const { NATIVE_PANEL_ID } = await import('../lib/native.js');

	assert.deepEqual(plugin.inject, [], 'top-level inject must stay empty');

	const webOnly = makeHost('webServer');
	assert.doesNotThrow(() => plugin.apply(webOnly.root), 'missing dshGo must not block HTTP mounting');
	assert.deepEqual(webOnly.state.injections, [['dshGo'], ['webServer']]);
	assert.equal(webOnly.state.routes.length, 1);
	assert.equal(webOnly.state.routes[0].path, '/api/dsh-linksub');
	assert.equal(webOnly.state.panels.size, 0);
	assert.equal(webOnly.state.settings.length, 0);

	const nativeOnly = makeHost('dshGo');
	assert.doesNotThrow(() => plugin.apply(nativeOnly.root), 'missing webServer must not block native mounting');
	assert.deepEqual(nativeOnly.state.injections, [['dshGo'], ['webServer']]);
	assert.equal(nativeOnly.state.routes.length, 0);
	assert.equal(nativeOnly.state.panels.has(NATIVE_PANEL_ID), true);
	assert.equal(nativeOnly.state.settings.length, 1);
	assert.equal(typeof nativeOnly.state.settings[0], 'function');

	// This is the only credentials file the plugin is allowed to read in this test.
	await fsp.mkdir(dataDir, { recursive: true, mode: 0o700 });
	await fsp.writeFile(
		path.join(dataDir, 'credentials.json'),
		JSON.stringify({ accessToken: FAKE_TOKEN }),
		{ mode: 0o600 },
	);
	assert.equal(fs.existsSync(cacheFile), false);

	const panel = nativeOnly.state.panels.get(NATIVE_PANEL_ID);
	const pending = panel.actions.refresh({}, { locale: 'en' });
	assert.equal(pending.pending.timeoutMs, 60_000);
	controller = new AbortController();
	refreshPromise = pending.result(controller.signal);
	// Keep a rejection handler attached even if an earlier assertion fails.
	void refreshPromise.catch(() => {});

	await withTimeout(
		Promise.all([collectionStarted.promise, selfBodyRead.promise]),
		5000,
		'collection requests and successful self response',
	);
	await immediate();
	assert.equal(selfState.fetchReturned, true);
	assert.equal(selfState.bodyRead, true, 'self must finish before cancellation');
	assert.ok(fetchCalls.some((call) => new URL(call.url).pathname === '/api/status'));
	assert.ok(fetchCalls.some((call) => new URL(call.url).pathname === '/api/pricing'));
	assert.ok(fetchCalls.some((call) => new URL(call.url).pathname === '/api/perf-metrics/summary'));

	controller.abort();
	const effect = await withTimeout(refreshPromise, 5000, 'cancelled native refresh');
	assert.deepEqual(effect, { toast: 'Cancelled' });

	for (const pathname of COLLECTION_PATHS) {
		const records = collectionRecords.filter((record) => new URL(record.url).pathname === pathname);
		assert.ok(records.length > 0, `${pathname} should have started`);
		for (const record of records) {
			assert.equal(record.settled, true, `${pathname} should settle on abort`);
			assert.equal(record.error?.name, 'AbortError', `${pathname} should reject with AbortError`);
		}
	}
	assert.deepEqual(unexpectedRequests, [], 'all fetch addresses must be explicitly mocked');
	assert.equal(fs.existsSync(cacheFile), false, 'cancelled refresh must not commit last-good.json');
	const entries = await fsp.readdir(dataDir);
	assert.deepEqual(
		entries.filter((name) => name.startsWith('last-good.json')),
		[],
		'cancelled refresh must leave no snapshot or temporary snapshot files',
	);
} finally {
	controller?.abort();
	if (previousFetch === undefined) delete globalThis.fetch;
	else globalThis.fetch = previousFetch;
	if (previousHome === undefined) delete process.env.DSH_HOME;
	else process.env.DSH_HOME = previousHome;
	await fsp.rm(tempHome, { recursive: true, force: true });
}

console.log('RUNTIME_OK: inject=[]; independent webServer/dshGo mounting; native refresh Cancelled; no partial snapshot');
