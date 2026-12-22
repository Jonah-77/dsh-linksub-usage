/** 离线安全回归：不加载 Cordis、不启动服务、不访问真实 linksub。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const TMP_HOME = await fsp.mkdtemp(path.join(os.tmpdir(), 'linksub-security-'));
const previousHome = process.env.DSH_HOME;
process.env.DSH_HOME = TMP_HOME;
const realFetch = globalThis.fetch;
const OWNER = { principal: { kind: 'owner' } };
const FAKE_TOKEN = 'fake-system-token-for-offline-test-only';
const FULL_KEY = 'sk-FULL-SECRET-1234567890';
const EXPECTED_ORIGINS = ['https://linksub.fun', 'https://api.linksub.fun'];
const calls = [];
const now = Math.floor(Date.now() / 1000);

const source = fs.readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8');
const clientSource = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.equal(pkg.version, '1.0.1-local.6');
assert.equal(pkg.engines?.dsh, '>=0.2.1-rc.2 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0');
assert.equal(pkg.engines?.node, '>=22.12.0');
assert.equal(source.includes('http://api.linksub.fun'), false, 'HTTP 候选仍存在');
assert.equal(source.includes('upstream.write('), false, '通用 Key 写通道仍存在');
for (const forbidden of ['/token-key', '/token-create', '/token-update', '/token-delete', 'navigator.clipboard', 'copyKey', 'toggleKey']) {
	assert.equal(clientSource.includes(forbidden), false, `客户端仍包含 ${forbidden}`);
}
assert.ok(clientSource.includes('tokenMaskedKey') && clientSource.includes('modelFees'), '只读用量/资费 UI 不应被误删');

const reply = (payload, status = 200) => ({ status, text: async () => JSON.stringify(payload) });
globalThis.fetch = async (input, init = {}) => {
	const url = String(input);
	const parsed = new URL(url);
	const headers = init.headers ?? {};
	const authorization = headers.authorization ?? headers.Authorization ?? '';
	calls.push({ url, method: init.method ?? 'GET', authorization, redirect: init.redirect });
	assert.ok(EXPECTED_ORIGINS.includes(parsed.origin), `拦截预期外上游地址: ${url}`);
	assert.equal(parsed.protocol, 'https:');
	assert.equal(init.redirect, 'manual', '上游请求必须禁止自动重定向');
	if (authorization !== '') {
		assert.ok(EXPECTED_ORIGINS.includes(parsed.origin), 'Bearer 令牌泄漏到了预期外主机');
		assert.equal(authorization, `Bearer ${FAKE_TOKEN}`);
	}

	if (parsed.pathname === '/api/status') {
		return reply({ success: true, data: { quota_per_unit: 500000, quota_display_type: 'USD', usd_exchange_rate: 1 } });
	}
	if (parsed.pathname === '/api/user/self') {
		return reply({ success: true, data: { id: 1, username: 'fake-user', quota: 100000, used_quota: 5000, request_count: 2 } });
	}
	if (parsed.pathname === '/api/pricing') {
		return reply({ success: true, data: [], group_ratio: { default: 1 }, usable_group: {} });
	}
	if (parsed.pathname === '/api/perf-metrics/summary') {
		return reply({ success: true, data: { models: [] } });
	}
	if (parsed.pathname === '/api/data/self') {
		const start = Number(parsed.searchParams.get('start_timestamp'));
		const end = Number(parsed.searchParams.get('end_timestamp'));
		const rows = now >= start && now <= end ? [{
			created_at: now,
			model_name: 'fake-model',
			quota: 5000,
			count: 1,
			token_used: 20,
			username: 'raw-username-must-not-leak',
			token_id: 'raw-token-id-must-not-leak',
			secret: 'raw-secret-must-not-leak',
		}] : [];
		return reply({ success: true, data: rows });
	}
	if (parsed.pathname === '/api/token/' && (init.method ?? 'GET') === 'GET') {
		return reply({ success: true, data: { total: 1, items: [{
			id: 7,
			name: 'fake-key',
			key: FULL_KEY,
			used_quota: 5000,
			remain_quota: 1000,
			status: 1,
			group: 'default',
		}] } });
	}
	if (parsed.pathname === '/api/user/topup/self') {
		return reply({ success: true, data: { total: 0, items: [] } });
	}
	throw new Error(`离线 stub 未预期的上游请求: ${init.method ?? 'GET'} ${url}`);
};

const plugin = await import('../lib/index.js');
let route;
let connection = {};
let connectionFailure;
const ctx = {
	webServer: { register(value) { route = value; return () => {}; } },
	get(key) {
		if (key !== 'connection') return undefined;
		if (connectionFailure) throw connectionFailure;
		return connection;
	},
	effect(fn) { return fn(); },
	logger: { info() {}, warn() {} },
};
plugin.apply(ctx);
assert.ok(route, '路由未注册');
assert.equal(route.auth, 'required');
assert.equal(route.handler.length, 3, 'handler 必须接收第三个 peer 参数');

async function invoke(sub, options = {}) {
	const { method = 'GET', body } = options;
	const peer = Object.prototype.hasOwnProperty.call(options, 'peer') ? options.peer : OWNER;
	const bytes = body === undefined ? null : Buffer.from(JSON.stringify(body));
	let sent = false;
	const req = Object.assign(
		new Readable({
			read() {
				if (sent) return;
				sent = true;
				if (bytes !== null) this.push(bytes);
				this.push(null);
			},
		}),
		{ method, url: '/api/dsh-linksub' + sub, headers: {} },
	);
	let status = 0;
	let raw = '';
	let headers;
	const res = {
		writeHead(code, value) { status = code; headers = value; return res; },
		end(chunk) { if (chunk !== undefined) raw += String(chunk); },
	};
	await route.handler(req, res, peer);
	return { status, headers, raw, json: raw === '' ? undefined : JSON.parse(raw) };
}

try {
	// 新版 connection 没有 legacy 方法时，缺 peer 或 kind 非 owner 都必须 403。
	for (const peer of [undefined, {}, { principal: null }, { principal: { kind: 'user' } }]) {
		const res = await invoke('/status', { peer });
		assert.equal(res.status, 403);
		assert.equal(res.json.error, 'forbidden');
	}
	for (const sub of ['/data', '/diag', '/token', '/disconnect', '/redeem', '/token-key', '/token-create', '/token-update', '/token-delete', '/nope']) {
		const res = await invoke(sub, { method: 'POST', body: {}, peer: { principal: { kind: 'guest' } } });
		assert.equal(res.status, 403, `${sub} 的 owner 检查不是最前`);
	}
	assert.equal(calls.length, 0, '非 owner 请求触发了上游访问');

	// connection 完全不可用时 fail-closed；owner/非 owner 的优先级不受影响。
	connection = undefined;
	assert.equal((await invoke('/status', { peer: undefined })).status, 503);
	assert.equal((await invoke('/status', { peer: OWNER })).status, 200);
	assert.equal((await invoke('/status', { peer: { principal: { kind: 'user' } } })).status, 403);

	// 有 peer 时绝不调用 legacy；只有缺 peer 才进入旧桌面单人模式分支。
	let legacyCalls = 0;
	connection = { requestRejection() { legacyCalls += 1; return 403; } };
	assert.equal((await invoke('/status', { peer: OWNER })).status, 200);
	assert.equal((await invoke('/status', { peer: { principal: { kind: 'user' } } })).status, 403);
	assert.equal(legacyCalls, 0, 'owner 或非 owner 错误回退到了 legacy');
	assert.equal((await invoke('/status', { peer: undefined })).status, 403);
	assert.equal(legacyCalls, 1, '缺 peer 未调用 legacy 拒绝检查');

	legacyCalls = 0;
	connection = { requestRejection() { legacyCalls += 1; return undefined; } };
	assert.equal((await invoke('/status', { peer: undefined })).status, 200);
	assert.equal(legacyCalls, 1, 'legacy 放行分支未生效');

	connection = { requestRejection() { throw new Error('fake legacy failure'); } };
	assert.equal((await invoke('/status', { peer: undefined })).status, 503);
	connectionFailure = new Error('fake connection failure');
	assert.equal((await invoke('/status', { peer: undefined })).status, 503);
	connectionFailure = undefined;
	connection = {};
	assert.equal(calls.length, 0, '鉴权兼容测试触发了上游访问');

	// owner 可通过；保留的登录/断开/兑换路由仍存在，但 Key 管理路由已删除。
	assert.equal((await invoke('/status')).status, 200);
	assert.equal((await invoke('/nope')).status, 404);
	assert.equal((await invoke('/diag')).status, 200);
	assert.equal((await invoke('/token', { method: 'POST', body: {} })).status, 400);
	assert.equal((await invoke('/redeem', { method: 'POST', body: {} })).status, 401);
	assert.equal((await invoke('/disconnect', { method: 'POST' })).status, 200);
	for (const sub of ['/token-key', '/token-create', '/token-update', '/token-delete']) {
		const res = await invoke(sub, { method: 'POST', body: { id: 7, name: 'fake', status: 2 } });
		assert.equal(res.status, 404, `${sub} 仍可被 owner 调用`);
		assert.equal(res.json.error, 'not-found');
	}
	assert.equal(calls.length, 0, '未配置时的路由检查不应访问上游');

	// 假令牌登录及后续抓取全部被 stub 截获，不会发生真实网络请求。
	const login = await invoke('/token', { method: 'POST', body: { accessToken: FAKE_TOKEN } });
	assert.equal(login.status, 200, login.raw);
	assert.equal(login.json.ok, true);
	assert.equal(login.raw.includes(FAKE_TOKEN), false, '登录响应泄漏完整系统令牌');
	assert.ok(calls.length > 0, '假登录没有经过上游 stub，测试无效');

	const snapshotPath = path.join(TMP_HOME, 'linksub-usage', 'last-good.json');
	await fsp.writeFile(snapshotPath, JSON.stringify({
		rawRows: [{ secret: 'raw-secret-must-not-leak' }],
		tokens: [{ key: FULL_KEY }],
		user: { remainingUsd: 1 },
	}));
	const legacySnapshot = await invoke('/status');
	assert.equal(legacySnapshot.status, 200);
	assert.equal(legacySnapshot.json.snapshot.rawRows, undefined);
	assert.equal(legacySnapshot.raw.includes('raw-secret-must-not-leak'), false);
	assert.equal(legacySnapshot.raw.includes(FULL_KEY), false);

	const data = await invoke('/data?force=1&days=1');
	assert.equal(data.status, 200, data.raw);
	assert.equal(data.json.ok, true);
	assert.equal(data.json.data.rawRows, undefined);
	assert.equal(data.json.data.tokens[0].maskedKey, '****');
	for (const secret of ['raw-username-must-not-leak', 'raw-token-id-must-not-leak', 'raw-secret-must-not-leak', FULL_KEY]) {
		assert.equal(data.raw.includes(secret), false, `客户端响应泄漏: ${secret}`);
	}

	const snapshotRaw = await fsp.readFile(snapshotPath, 'utf8');
	const snapshot = JSON.parse(snapshotRaw);
	assert.equal(snapshot.rawRows, undefined);
	for (const secret of ['raw-username-must-not-leak', 'raw-token-id-must-not-leak', 'raw-secret-must-not-leak', FULL_KEY]) {
		assert.equal(snapshotRaw.includes(secret), false, `磁盘快照泄漏: ${secret}`);
	}
	const status = await invoke('/status');
	assert.equal(status.status, 200);
	assert.equal(status.json.snapshot.rawRows, undefined);
	assert.equal(status.raw.includes(FULL_KEY), false);

	// 切档仍可使用服务端私有的最小化行，但响应和缓存不得带回原始明细。
	const callCount = calls.length;
	const cached = await invoke('/data?days=7');
	assert.equal(cached.status, 200, cached.raw);
	assert.equal(cached.json.data.cached, true);
	assert.equal(cached.json.data.usage.bucket, 'half');
	assert.equal(cached.json.data.rawRows, undefined);
	assert.equal(calls.length, callCount, '切档应命中缓存');
	assert.equal(cached.raw.includes('raw-secret-must-not-leak'), false);

	assert.ok(calls.some((call) => call.authorization !== ''), '测试没有验证 Bearer 请求');
	for (const call of calls) {
		assert.ok(EXPECTED_ORIGINS.includes(new URL(call.url).origin));
		assert.equal(call.url.startsWith('http://'), false);
		assert.equal(call.redirect, 'manual');
	}

	console.log(`SECURITY_OK: 新旧鉴权兼容、HTTPS 白名单、Key 路由禁用、响应/快照脱敏（${calls.length} 个 mock 上游请求）`);
} finally {
	globalThis.fetch = realFetch;
	await fsp.rm(TMP_HOME, { recursive: true, force: true }).catch(() => {});
	if (previousHome === undefined) delete process.env.DSH_HOME;
	else process.env.DSH_HOME = previousHome;
}
