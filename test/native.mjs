import assert from 'node:assert/strict';
import { SnapshotCommitUncertainError } from '../lib/snapshot-error.js';
import {
	NATIVE_ACCOUNT_PANEL_ID,
	NATIVE_PANEL_ID,
	NATIVE_PANEL_IDS,
	NATIVE_PRICING_PANEL_ID,
	NATIVE_SETTING_ID,
	NATIVE_TOKENS_PANEL_ID,
	registerNativeLinksub,
} from '../lib/native.js';

const FULL_KEY = 'sk-MUST-NOT-LEAK';
const ACCESS_TOKEN = 'fake-token-not-for-output';
const PRIVATE_PATH = '/example/private/diag.log';
const snapshot = {
	fetchedAt: 1_797_874_000_000,
	rangeDays: 30,
	currency: 'USD',
	priceRatio: 1,
	quotaPerUnit: 500000,
	user: {
		displayName: 'Demo', username: 'demo', group: 'default', status: 1,
		remainingUsd: 12.5, usedUsd: 3.25, totalUsd: 15.75, requestCount: 42,
		remainingQuota: 100, usedQuota: 50, affCode: 'INVITE-MUST-NOT-LEAK',
	},
	usage: {
		bucket: 'day', totalCount: 42, totalTokens: 100, totalUsd: 2,
		today: { usd: 1, count: 2, tokens: 20 },
		days: [{ day: '2026-12-22', usd: 1, count: 2 }],
		models: [{ model: 'demo-model', usd: 1, quota: 100 }],
	},
	tokens: [{ name: 'demo-key', key: FULL_KEY, maskedKey: FULL_KEY, group: 'default', status: 1, usedUsd: 1, remainUsd: 2 }],
	topups: [{ createdAt: 1_797_874_000, money: 10, amountQuota: 500, status: '成功', tradeNo: 'trade-MUST-NOT-LEAK' }],
	groupRatios: {
		fetchedAt: 1_797_874_000_000,
		source: 'site',
		groups: [{ group: 'default', ratio: 1, note: 'Default', models: [{ name: 'demo-model', groupRatio: 1, inputPrice: 1, outputPrice: 2, perf: { tps: 100, successRate: 99, latencyMs: 100 } }] }],
	},
	partial: [{ part: 'API 令牌', message: `failed ${PRIVATE_PATH} ${FULL_KEY}` }],
	rawRows: [{ secret: 'raw-MUST-NOT-LEAK' }],
	accessToken: ACCESS_TOKEN,
};

const secrets = [FULL_KEY, ACCESS_TOKEN, PRIVATE_PATH, 'raw-MUST-NOT-LEAK', 'trade-MUST-NOT-LEAK', 'INVITE-MUST-NOT-LEAK'];
function assertNoSecrets(value, label) {
	const json = JSON.stringify(value);
	for (const secret of secrets) assert.equal(json.includes(secret), false, `${label} leaked ${secret}`);
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

const panels = new Map();
let settings;
const ctx = {
	inject(services, callback) {
		assert.deepEqual(services, ['dshGo']);
		callback({
			dshGo: {
				panel(id, definition) { panels.set(id, { id, definition }); },
				settings(definition) { settings = definition; },
			},
		});
	},
};

let configured = true;
let readSnapshotImpl = async () => snapshot;
let loadImpl = async (options) => ({
	...snapshot,
	rangeDays: options.rangeDays,
	usage: { ...snapshot.usage, totalCount: options.rangeDays },
});
const loadCalls = [];
const connectCalls = [];
const redeemCalls = [];
const disconnectCalls = [];
let connectResult = { status: 200, body: { ok: true, tokenHint: 'fake…oken' } };
let redeemResult = { status: 200, body: { ok: true, message: '兑换成功' } };
let diagnosticCalls = 0;
const paths = { cache: '/fake/not-read/last-good.json' };
const helpers = {
	paths: () => paths,
	readCredentials: () => configured ? { accessToken: ACCESS_TOKEN } : undefined,
	readSnapshot: (...args) => readSnapshotImpl(...args),
	readDiagnostics: async () => {
		diagnosticCalls += 1;
		return [`02:03:04.005 [data] failed ${PRIVATE_PATH} ${FULL_KEY}`];
	},
	loadData: async (actualPaths, options) => {
		assert.equal(actualPaths, paths);
		loadCalls.push(options);
		return loadImpl(options);
	},
	connectAccount: async (actualPaths, token, options) => {
		assert.equal(actualPaths, paths);
		connectCalls.push({ token, options });
		if (connectResult.status === 200) configured = true;
		return connectResult;
	},
	redeemAccount: async (actualPaths, code, options) => {
		assert.equal(actualPaths, paths);
		redeemCalls.push({ code, options });
		return redeemResult;
	},
	disconnectAccount: async (actualPaths) => {
		assert.equal(actualPaths, paths);
		disconnectCalls.push(true);
		configured = false;
		return { status: 200, body: { ok: true } };
	},
};

registerNativeLinksub(ctx, helpers);
assert.deepEqual([...panels.keys()], NATIVE_PANEL_IDS);
assert.equal(typeof settings, 'function');
assert.ok(panels.has(NATIVE_PANEL_ID));
assert.equal(panels.size, 1);

// Opening the panel loads the default last day; settings stays local-only.
for (const [id, panel] of panels) {
	const emitted = [];
	const dispose = panel.definition.data({}, (value) => emitted.push(value), { locale: 'en' });
	await flush();
	assert.equal(emitted.length, 1, `${id} did not emit exactly once`);
	assert.equal(emitted[0].configured, true);
	assert.equal(emitted[0].rangeDays, 1, 'initial range must default to one day');
	assertNoSecrets(emitted[0], id);
	dispose();
}
assert.equal(loadCalls.length, 1, 'opening the dashboard must load one-day data');
assert.equal(loadCalls[0].rangeDays, 1);
assert.equal(loadCalls[0].force, false);
assert.equal(diagnosticCalls, 1, 'only the account panel should request optional local diagnostics');

const settingsEmitted = [];
const disposeSettings = settings({}, (value) => settingsEmitted.push(value), { locale: 'en' });
await flush();
assert.equal(settingsEmitted[0][NATIVE_SETTING_ID].subtitle, 'Connected');
assertNoSecrets(settingsEmitted, 'settings');
disposeSettings();
assert.equal(loadCalls.length, 1, 'settings triggered loadData');

// Disposing a local feed suppresses a late snapshot read.
let resolveLate;
readSnapshotImpl = () => new Promise((resolve) => { resolveLate = resolve; });
const lateEmitted = [];
const disposeLate = panels.get(NATIVE_PANEL_ID).definition.data({}, (value) => lateEmitted.push(value), { locale: 'en' });
disposeLate();
resolveLate(snapshot);
await flush();
assert.equal(lateEmitted.length, 0);
readSnapshotImpl = async () => snapshot;
loadCalls.length = 0;

// Pricing pagination reads local snapshots only; expansion is entirely App-local.
const usage = panels.get(NATIVE_PANEL_ID).definition;
assert.deepEqual(Object.keys(usage.actions).sort(), ['connect', 'disconnect', 'pricing-page', 'range', 'redeem', 'refresh']);
const paged = await usage.actions['pricing-page']({}, { locale: 'en', value: { delta: 1 } });
assert.ok(paged.patch.pricing);
assert.equal(loadCalls.length, 0, 'local paging triggered loadData');
assertNoSecrets(paged, 'local paging');

// Explicit refresh keeps the existing force/transaction behavior and patches only usage.
const pending = usage.actions.refresh({}, { locale: 'en' });
assert.equal(pending.pending.timeoutMs, 60_000);
const refreshController = new AbortController();
const refreshed = await pending.result(refreshController.signal);
assert.equal(loadCalls.at(-1).force, true);
assert.equal(loadCalls.at(-1).rangeDays, 1);
assert.equal(loadCalls.at(-1).signal, refreshController.signal);
assert.equal(refreshed.patch.configured, true);
assert.equal(refreshed.patch.rangeDays, 1);
assertNoSecrets(refreshed, 'refresh');

// Range actions are explicit, validated, use the cache-friendly force=false path and patch usage.
const rangePending = usage.actions.range({}, { locale: 'en', value: { days: 7 } });
assert.equal(rangePending.pending.label, 'Switching');
const ranged = await rangePending.result(new AbortController().signal);
assert.equal(loadCalls.at(-1).force, false);
assert.equal(loadCalls.at(-1).rangeDays, 7);
assert.equal(ranged.patch.rangeDays, 7);
assert.equal(ranged.patch.requests, '7');
assertNoSecrets(ranged, 'range');
const callCountBeforeInvalid = loadCalls.length;
assert.deepEqual(
	usage.actions.range({}, { locale: 'en', value: { days: 3 } }),
	{ toast: 'Choose 1, 7 or 30 days' },
);
assert.equal(loadCalls.length, callCountBeforeInvalid, 'invalid range triggered loadData');

// The successful range becomes the range used by the next explicit refresh.
await usage.actions.refresh({}, { locale: 'en' }).result(new AbortController().signal);
assert.equal(loadCalls.at(-1).rangeDays, 7);
assert.equal(loadCalls.at(-1).force, true);

// Transaction already successful: a later abort cannot rewrite success as Cancelled.
const committedController = new AbortController();
loadImpl = async (options) => {
	committedController.abort();
	return { ...snapshot, rangeDays: options.rangeDays };
};
const committed = await usage.actions.refresh({}, { locale: 'en' }).result(committedController.signal);
assert.equal(committed.patch.configured, true);
assert.equal(committed.toast, undefined);

// Cancellation before commit still returns Cancelled.
const cancelledController = new AbortController();
loadImpl = async () => {
	cancelledController.abort();
	throw cancelledController.signal.reason;
};
const cancelled = await usage.actions.refresh({}, { locale: 'en' }).result(cancelledController.signal);
assert.deepEqual(cancelled, { toast: 'Cancelled' });

// Rollback failure remains “commit uncertain”, even when the signal is also aborted.
const uncertainController = new AbortController();
loadImpl = async () => {
	uncertainController.abort();
	throw new SnapshotCommitUncertainError(new Error('fake abort cause'), new Error('fake rollback failure'));
};
const uncertain = await usage.actions.refresh({}, { locale: 'zh' }).result(uncertainController.signal);
assert.equal(uncertain.toast, undefined);
assert.equal(uncertain.patch.tone, 'bad');
assert.equal(uncertain.patch.notice, '提交状态未知，请核对快照');
assertNoSecrets(uncertain, 'uncertain');

// Ordinary failures fall back to the local snapshot with a fixed, non-sensitive notice.
loadImpl = async () => { throw new Error(`fake network ${PRIVATE_PATH} ${ACCESS_TOKEN}`); };
const failed = await usage.actions.refresh({}, { locale: 'en' }).result(new AbortController().signal);
assert.equal(failed.patch.tone, 'bad');
assert.equal(failed.patch.notice, 'Refresh failed. Please try again');
assertNoSecrets(failed, 'failed refresh');

// The compact segmented control sends its selected value as the action value.
loadImpl = async (options) => ({ ...snapshot, rangeDays: options.rangeDays });
const segmentedPending = usage.actions.range({}, { locale: 'en', value: { value: '7' } });
assert.equal(segmentedPending.pending.timeoutMs, 60_000);
const segmented = await segmentedPending.result(new AbortController().signal);
assert.equal(loadCalls.at(-1).rangeDays, 7);
assert.equal(segmented.patch.rangeDays, 7);
assertNoSecrets(segmented, 'segmented range');

// Native account actions use the same shared host operations as Web.
const NEW_TOKEN = 'FAKE-NEW-NATIVE-TOKEN-NOT-REAL';
configured = false;
const connectPending = usage.actions.connect({}, { locale: 'en', value: { connectToken: NEW_TOKEN } });
assert.equal(connectPending.pending.timeoutMs, 60_000);
const connected = await connectPending.result(new AbortController().signal);
assert.equal(connectCalls.at(-1).token, NEW_TOKEN);
assert.equal(connected.patch.configured, true);
assert.equal(connected.patch.notice, 'Connected');
assert.equal(JSON.stringify(connected).includes(NEW_TOKEN), false, 'connect result leaked the token');
assert.equal(loadCalls.at(-1).rangeDays, 1, 'connect must load the default one-day view');

redeemResult = { status: 200, body: { ok: true, message: 'Redeemed' } };
const redeemPending = usage.actions.redeem({}, { locale: 'en', value: { redeemCode: 'FAKE-GIFT-CODE-NOT-REAL' } });
assert.equal(redeemPending.pending.timeoutMs, 60_000);
const redeemed = await redeemPending.result(new AbortController().signal);
assert.equal(redeemCalls.at(-1).code, 'FAKE-GIFT-CODE-NOT-REAL');
assert.equal(redeemed.patch.notice, 'Redeemed');
assert.equal(JSON.stringify(redeemed).includes('FAKE-GIFT-CODE-NOT-REAL'), false, 'redeem result leaked the code');
assert.equal(loadCalls.at(-1).force, true);

const disconnectedAction = await usage.actions.disconnect({}, { locale: 'en' });
assert.equal(disconnectCalls.length, 1);
assert.equal(disconnectedAction.patch.configured, false);
assert.equal(disconnectedAction.patch.notice, 'Disconnected');

// Failed inputs report the host's human-readable message without echoing the secret.
configured = false;
connectResult = { status: 401, body: { ok: false, error: 'login', message: 'Token rejected' } };
const rejected = await usage.actions.connect({}, { locale: 'en', value: { connectToken: NEW_TOKEN } }).result(new AbortController().signal);
assert.equal(rejected.patch.tone, 'bad');
assert.equal(rejected.patch.notice, 'Token rejected');
assert.equal(JSON.stringify(rejected).includes(NEW_TOKEN), false, 'rejected connect leaked the token');
connectResult = { status: 401, body: { ok: false, error: 'login', message: `rejected ${NEW_TOKEN}` } };
const rejectedEcho = await usage.actions.connect({}, { locale: 'en', value: { connectToken: NEW_TOKEN } }).result(new AbortController().signal);
assert.equal(rejectedEcho.patch.notice, 'rejected ****');

configured = true;
redeemResult = { status: 400, body: { ok: false, message: 'bad FAKE-GIFT-CODE-NOT-REAL' } };
const redeemRejected = await usage.actions.redeem({}, { locale: 'en', value: { redeemCode: 'FAKE-GIFT-CODE-NOT-REAL' } }).result(new AbortController().signal);
assert.equal(redeemRejected.patch.notice, 'bad ****');
assert.equal(JSON.stringify(redeemRejected).includes('FAKE-GIFT-CODE-NOT-REAL'), false, 'rejected redeem leaked the code');

// No credentials means an immediate local patch; neither action calls loadData.
configured = false;
const beforeDisconnected = loadCalls.length;
const disconnected = usage.actions.refresh({}, { locale: 'en' });
assert.equal(disconnected.pending, undefined);
assert.equal(disconnected.patch.configured, false);
const disconnectedRange = usage.actions.range({}, { locale: 'en', value: { days: 1 } });
assert.equal(disconnectedRange.pending, undefined);
assert.equal(disconnectedRange.patch.configured, false);
assert.equal(loadCalls.length, beforeDisconnected);
assertNoSecrets(disconnected, 'disconnected');
assertNoSecrets(disconnectedRange, 'disconnected range');

console.log('NATIVE_OK: single local-only dashboard/settings, local paging, explicit refresh/range, transactions and secret filtering');
