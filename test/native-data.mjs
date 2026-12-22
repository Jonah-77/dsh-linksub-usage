import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
	NATIVE_DATA_LIMITS,
	nativeAccountData,
	nativePanelData,
	nativePricingData,
	nativeTokensData,
} from '../lib/native-data.js';
import {
	nativeAccountView,
	nativeDashboardData,
	nativePanelView,
	nativePricingView,
	nativeTokensView,
} from '../lib/native.js';

const defaultKitDir = path.join(
	process.env.DSH_HOME || path.join(homedir(), '.dsh'),
	'skills', 'dsh-go-plugin', 'kit',
);
const kitDir = process.env.DSH_GO_PLUGIN_KIT ?? (existsSync(defaultKitDir)
	? defaultKitDir
	: path.join(homedir(), '.dsh', 'skills', 'dsh-go-plugin', 'kit'));
const { checkView } = await import(pathToFileURL(path.join(kitDir, 'lib/view-check.js')).href);

const FULL_KEY = 'sk-MUST-NOT-LEAK-1234567890';
const RAW_SECRET = 'raw-MUST-NOT-LEAK';
const ACCESS_TOKEN = 'fake-token-not-for-output';
const PRIVATE_PATH = '/example/private/diag.log';
const TRADE_SECRET = 'trade-MUST-NOT-LEAK';
const secrets = [FULL_KEY, RAW_SECRET, ACCESS_TOKEN, PRIVATE_PATH, TRADE_SECRET];

const snapshot = {
	fetchedAt: 1_797_874_000_000,
	rangeDays: 30,
	currency: 'USD',
	priceRatio: 1,
	quotaPerUnit: 500000,
	quotaSource: 'site',
	accessToken: ACCESS_TOKEN,
	user: {
		displayName: 'Demo User',
		username: 'demo',
		email: 'demo@example.test',
		group: 'vip',
		status: 1,
		remainingUsd: 12.5,
		remainingCny: 12.5,
		usedUsd: 3.25,
		usedCny: 3.25,
		totalUsd: 15.75,
		remainingQuota: 6_250_000,
		usedQuota: 1_625_000,
		requestCount: 100,
		affUsd: 1,
		affHistoryUsd: 2,
		affCode: 'INVITE-MUST-NOT-LEAK',
	},
	usage: {
		bucket: 'day',
		totalCount: 42,
		totalTokens: 1000,
		totalUsd: 4.5,
		today: { usd: 1.25, count: 3, tokens: 200 },
		days: Array.from({ length: 40 }, (_, index) => ({
			day: `2026-12-${String((index % 28) + 1).padStart(2, '0')}`,
			usd: index / 10,
			count: index,
		})),
		models: Array.from({ length: 20 }, (_, index) => ({
			model: `model-${index}`,
			usd: index + 1,
			quota: (index + 1) * 1000,
		})),
	},
	tokens: Array.from({ length: 25 }, (_, index) => ({
		id: index + 1,
		name: `token-${index}`,
		key: FULL_KEY,
		maskedKey: FULL_KEY,
		accessToken: ACCESS_TOKEN,
		group: index % 2 === 0 ? 'default' : 'vip',
		status: index % 2 === 0 ? 1 : 2,
		usedUsd: 1.25,
		remainUsd: 2.5,
		unlimited: index === 0,
	})),
	topups: Array.from({ length: 25 }, (_, index) => ({
		id: index + 1,
		createdAt: 1_797_874_000 + index,
		money: index === 0 ? 0.005 : 10,
		amountQuota: 5000,
		status: '成功',
		tradeNo: TRADE_SECRET,
	})),
	groupRatios: {
		fetchedAt: 1_797_874_000_000,
		source: 'site',
		groups: [
			{
				group: 'vip', ratio: 0.8, note: 'VIP group',
				models: [
					{ name: 'fast', groupRatio: 0.8, inputPrice: 1, outputPrice: 2, perf: { tps: 100, successRate: 99, latencyMs: 100 } },
					{ name: 'slow', groupRatio: 0.8, inputPrice: 5, outputPrice: 10, perf: { tps: 10, successRate: 80, latencyMs: 2000 } },
				],
			},
			{ group: 'default', ratio: 1, note: 'Default', models: [] },
		],
	},
	partial: [{ part: 'API 令牌', message: `failed ${PRIVATE_PATH} ${FULL_KEY}` }],
	rawRows: [{ secret: RAW_SECRET }],
};

function assertNoSecrets(value, label) {
	const json = JSON.stringify(value);
	for (const secret of secrets) assert.equal(json.includes(secret), false, `${label} leaked ${secret}`);
	assert.equal(json.includes('INVITE-MUST-NOT-LEAK'), false, `${label} leaked an invitation code`);
}

function assertDeniedKeys(value, label) {
	const denied = new Set(['key', 'accessToken', 'rawRows', 'tradeNo', 'credentials', 'password', 'secret', 'affCode']);
	const walk = (current) => {
		if (Array.isArray(current)) {
			for (const item of current) walk(item);
			return;
		}
		if (current === null || typeof current !== 'object') return;
		for (const [key, item] of Object.entries(current)) {
			assert.equal(denied.has(key), false, `${label} projected sensitive field ${key}`);
			walk(item);
		}
	};
	walk(value);
}

function componentDepth(view) {
	let maximum = 0;
	const walk = (node, depth) => {
		if (Array.isArray(node)) {
			for (const item of node) walk(item, depth);
			return;
		}
		if (node === null || typeof node !== 'object' || typeof node.type !== 'string') return;
		maximum = Math.max(maximum, depth);
		walk(node.children, depth + 1);
	};
	walk(view, 1);
	return maximum;
}

function actionIds(view) {
	const ids = [];
	const walk = (value) => {
		if (Array.isArray(value)) {
			for (const item of value) walk(item);
			return;
		}
		if (value === null || typeof value !== 'object') return;
		if (typeof value.action === 'string') ids.push(value.action);
		if (typeof value.action?.id === 'string') ids.push(value.action.id);
		if (typeof value.submit === 'string') ids.push(value.submit);
		if (typeof value.submit?.id === 'string') ids.push(value.submit.id);
		if (typeof value.onChange === 'string') ids.push(value.onChange);
		if (typeof value.onChange?.id === 'string') ids.push(value.onChange.id);
		for (const item of Object.values(value)) walk(item);
	};
	walk(view);
	return ids;
}

function componentTypes(view) {
	const types = [];
	const walk = (value) => {
		if (Array.isArray(value)) {
			for (const item of value) walk(item);
			return;
		}
		if (value === null || typeof value !== 'object') return;
		if (typeof value.type === 'string') types.push(value.type);
		for (const item of Object.values(value)) walk(item);
	};
	walk(view);
	return types;
}

// Overview regions and web-compatible display semantics.
const usage = nativePanelData(snapshot, true, 'en');
assert.equal(usage.configured, true);
assert.equal(usage.connection, 'Connected');
assert.equal(usage.remaining, '$12.50');
assert.equal(usage.used, '$3.25');
assert.equal(usage.total, '$15.75');
assert.equal(usage.today, '$1.25');
assert.equal(usage.requests, '42');
assert.ok(usage.requestCaption.includes('100'));
assert.equal(usage.trendCategories.length, NATIVE_DATA_LIMITS.trendPoints);
assert.equal(usage.trendSeries[0].values.length, NATIVE_DATA_LIMITS.trendPoints);
assert.equal(usage.modelRows.length, NATIVE_DATA_LIMITS.usageModels);
assert.equal(usage.accountItems.length, 5);
assert.ok(usage.modelNotice.includes('20'));
assertNoSecrets(usage, 'usage');
assertDeniedKeys(usage, 'usage');

// Pricing keeps group ratios, input/output prices and the web value ordering.
const pricing = nativePricingData(snapshot, true, 'en');
assert.equal(pricing.groupRows.length, 2);
assert.equal(pricing.groupRows[0][0], 'vip');
assert.equal(pricing.groupRows[0][1], '×0.8');
assert.equal(pricing.modelRows.length, 2);
assert.deepEqual(pricing.modelRows[0].slice(0, 6), ['NO.1', 'fast', 'vip', '×0.8', '1 /1M', '2 /1M']);
assert.equal(pricing.modelRows[1][0], 'NO.2');
assert.equal(pricing.modelRows[1][1], 'slow');
assert.equal(pricing.modelRows[0][6], '100');
assert.equal(pricing.modelRows[0][7], '99%');
assertNoSecrets(pricing, 'pricing');
assertDeniedKeys(pricing, 'pricing');

// Ranking uses raw names and the exact web comparator, never group name or truncated display text.
const tiedModel = { name: 'same', inputPrice: 1, outputPrice: 1, perf: { tps: 50, successRate: 99, latencyMs: 100 } };
const tiedSnapshot = {
	...snapshot,
	user: { ...snapshot.user, group: 'missing-custom-group' },
	groupRatios: {
		...snapshot.groupRatios,
		groups: [
			{ group: 'z', ratio: 1, models: [tiedModel] },
			{ group: 'a', ratio: 1, models: [{ ...tiedModel }] },
			{ group: 'default', ratio: 1, models: [] },
		],
	},
};
const tiedPricing = nativePricingData(tiedSnapshot, true, 'en');
assert.equal(tiedPricing.modelRows[0][2], 'z');
assert.equal(tiedPricing.modelRows[1][2], 'a');
const tiedAccount = nativeAccountData(tiedSnapshot, true, 'en');
assert.equal(tiedAccount.accountItems.find((row) => row[0] === 'Group ratio')[1], '—');
const tiedUsage = nativePanelData(tiedSnapshot, true, 'en');
assert.equal(tiedUsage.accountItems.find((row) => row[0] === 'Group ratio')[1], '—');

const longA = `${'x'.repeat(60)}a`;
const longB = `${'x'.repeat(60)}b`;
const longPricing = nativePricingData({
	...snapshot,
	groupRatios: {
		...snapshot.groupRatios,
		groups: [
			{ group: 'z', ratio: 1, models: [{ ...tiedModel, name: longA }] },
			{ group: 'a', ratio: 1, models: [{ ...tiedModel, name: longB }] },
		],
	},
}, true, 'en');
assert.equal(longPricing.modelRows[0][2], 'z', 'raw long-name ordering must match Web');
assert.equal(longPricing.modelRows[1][2], 'a');

// Token key cells are constant, unlimited quota is labelled, and trade numbers never project.
const tokens = nativeTokensData(snapshot, true, 'en');
assert.equal(tokens.tokenRows.length, NATIVE_DATA_LIMITS.tokens);
assert.ok(tokens.tokenRows.every((row) => row[1] === '****'));
assert.equal(tokens.tokenRows[0][5], 'Unlimited');
assert.equal(tokens.tokenRows[1][3], 'Disabled');
assert.equal(tokens.topupRows.length, NATIVE_DATA_LIMITS.topups);
assert.equal(tokens.topupRows[0][1], '¥0.0050');
assert.ok(tokens.tokenNotice.includes('25'));
assert.ok(tokens.topupNotice.includes('25'));
assertNoSecrets(tokens, 'tokens');
assertDeniedKeys(tokens, 'tokens');

// Account diagnostics retain time/scope and a fixed classification, never raw paths/messages.
const account = nativeAccountData(snapshot, true, 'en', [
	`02:03:04.005 [data] GET ${PRIVATE_PATH} failed ${FULL_KEY}`,
	'02:03:05.006 [host] plugin loaded',
	{ time: '03:04:05', scope: 'data', message: `timeout ${PRIVATE_PATH} ${ACCESS_TOKEN}` },
]);
assert.equal(account.accountItems.length, 10);
assert.equal(account.diagnosticItems.length, 3);
assert.equal(account.diagnosticItems[0].title, '02:03:04.005 · data');
assert.equal(account.diagnosticItems[0].subtitle, 'Read or commit failed');
assert.equal(account.diagnosticItems[2].subtitle, 'Request timed out');
assertNoSecrets(account, 'account');
assertDeniedKeys(account, 'account');
const fallbackAccount = nativeAccountData(snapshot, true, 'zh');
assert.equal(fallbackAccount.diagnosticItems[0].title, 'API 令牌');
assertNoSecrets(fallbackAccount, 'fallback account');

// Every region has a useful empty state and remains checker-compatible in both locales.
const projectors = [nativePanelData, nativePricingData, nativeTokensData, nativeAccountData];
const views = [nativePanelView];
const fullData = [nativeDashboardData(snapshot, true, 'en')];
for (const project of projectors) {
	for (const configured of [false, true]) {
		const empty = project(undefined, configured, 'en');
		assert.equal(empty.configured, configured);
		assertNoSecrets(empty, 'empty');
		assertDeniedKeys(empty, 'empty');
	}
}

let checkerRuns = 0;
for (let index = 0; index < views.length; index += 1) {
	for (const locale of ['zh', 'en']) {
		for (const data of [fullData[index], nativeDashboardData(undefined, false, locale)]) {
			const view = views[index]({}, { locale });
			assert.equal(view.v, 2);
			assert.ok(Buffer.byteLength(JSON.stringify(view)) <= 32 * 1024);
			assert.ok(Buffer.byteLength(JSON.stringify(data)) <= 32 * 1024);
			assert.ok(componentDepth(view) <= 8);
			const result = checkView(view, { budget: 'panel', data, lang: locale });
			assert.equal(result.fatal, false, JSON.stringify(result.issues));
			assert.equal(result.issues.some((issue) => issue.kind === 'broken' || issue.kind === 'fatal'), false, JSON.stringify(result.issues));
			assert.ok(result.bytes <= 32 * 1024);
			assert.ok(result.components <= 120);
			assert.equal(result.truncated, 0, JSON.stringify(result.issues));
			checkerRuns += 1;
		}
	}
}

// The native page mirrors the Web layout: account and redeem forms are present,
// but only the pricing groups and diagnostics start folded.
const dashboard = nativePanelView({}, { locale: 'en' });
assert.deepEqual([...new Set(actionIds(dashboard))].sort(), ['connect', 'disconnect', 'pricing-page', 'range', 'redeem', 'refresh']);
for (const type of ['textField', 'form', 'segmented']) assert.equal(componentTypes(dashboard).includes(type), true, `missing native ${type}`);
assert.equal(componentTypes(dashboard).includes('number'), false, 'custom days input must be removed');
for (const type of ['confirm', 'options']) assert.equal(componentTypes(dashboard).includes(type), false);
const folds = dashboard.children.filter((node) => ['accordion', 'collapsible'].includes(node.type));
assert.deepEqual(folds.map((node) => node.type), ['collapsible', 'accordion', 'collapsible', 'collapsible']);
assert.equal(folds[0].expanded.$ , 'data.connectExpanded');
assert.equal(folds[1].expanded, false);
assert.equal(folds[2].expanded.$ , 'data.redeemExpanded');
assert.equal(folds[3].expanded, false);
assert.equal(folds[1].action, undefined);
assert.equal(folds[3].action, undefined);
assert.equal(JSON.stringify(dashboard).includes('open-'), false);
const sections = dashboard.children.filter((node) => node.type === 'text' && node.style?.size === 'subtitle').map((node) => node.text);
assert.deepEqual(sections, ['Usage trend', 'By model', 'Model pricing', 'API key usage (read-only)', 'Top-ups', 'Account information']);

// Hostile/oversized legacy snapshots are clipped before emit/patch, not merely by the renderer.
const huge = {
	...snapshot,
	usage: {
		...snapshot.usage,
		days: Array.from({ length: 100 }, (_, index) => ({ day: `day-${index}-${'x'.repeat(300)}`, usd: index })),
		models: Array.from({ length: 100 }, (_, index) => ({ model: `model-${index}-${'m'.repeat(300)}`, usd: index, quota: index })),
	},
	tokens: Array.from({ length: 100 }, (_, index) => ({ ...snapshot.tokens[0], name: `token-${index}-${'t'.repeat(300)}`, key: FULL_KEY })),
	topups: Array.from({ length: 100 }, (_, index) => ({ ...snapshot.topups[0], tradeNo: TRADE_SECRET, status: 's'.repeat(300) })),
	groupRatios: {
		...snapshot.groupRatios,
		groups: Array.from({ length: 40 }, (_, group) => ({
			group: `group-${group}-${'g'.repeat(200)}`,
			ratio: 1,
			note: 'n'.repeat(500),
			models: Array.from({ length: 20 }, (_, model) => ({
				name: `model-${group}-${model}-${'x'.repeat(300)}`,
				groupRatio: 1,
				inputPrice: 1,
				outputPrice: 2,
				perf: { tps: 100, successRate: 99, latencyMs: 100 },
			})),
		})),
	},
	partial: Array.from({ length: 100 }, () => ({ part: PRIVATE_PATH, message: `${PRIVATE_PATH} ${FULL_KEY}` })),
};
const hugeData = [
	nativePanelData(huge, true, 'en'),
	nativePricingData(huge, true, 'en'),
	nativeTokensData(huge, true, 'en'),
	nativeAccountData(huge, true, 'en', Array.from({ length: 100 }, (_, index) => `02:03:04.005 [data] failed ${index} ${PRIVATE_PATH} ${FULL_KEY}`)),
];
assert.equal(hugeData[0].trendCategories.length, NATIVE_DATA_LIMITS.trendPoints);
assert.equal(hugeData[0].modelRows.length, NATIVE_DATA_LIMITS.usageModels);
assert.equal(hugeData[1].groupRows.length, NATIVE_DATA_LIMITS.pricingGroups);
assert.equal(hugeData[1].modelRows.length, NATIVE_DATA_LIMITS.pricingModels);
assert.equal(hugeData[2].tokenRows.length, NATIVE_DATA_LIMITS.tokens);
assert.equal(hugeData[2].topupRows.length, NATIVE_DATA_LIMITS.topups);
assert.equal(hugeData[3].diagnosticItems.length, NATIVE_DATA_LIMITS.diagnostics);
assert.ok(hugeData[0].trendCaption.includes('30/100'));
assert.ok(hugeData[3].diagnosticNotice.includes('12/100'));
// Every group is reachable, even those absent from the global top model ranking.
const seenGroups = [];
for (let page = 0; page < 10; page += 1) {
 const data = nativeDashboardData(huge, true, 'en', undefined, page);
 seenGroups.push(...data.pricing.groupItems.map((group) => group.label));
 assertNoSecrets(data, 'huge dashboard');
 assertDeniedKeys(data, 'huge dashboard');
 assert.ok(Buffer.byteLength(JSON.stringify(data)) <= 32 * 1024);
 const result = checkView(nativePanelView({}, { locale: 'en' }), { budget: 'panel', data, lang: 'en' });
 assert.equal(result.fatal, false, JSON.stringify(result.issues));
 assert.equal(result.issues.some((issue) => issue.kind === 'broken' || issue.kind === 'fatal'), false, JSON.stringify(result.issues));
 assert.ok(result.components <= 120);
 assert.equal(result.truncated, 0, JSON.stringify(result.issues));
 checkerRuns += 1;
}
assert.equal(seenGroups.length, 40);
assert.equal(new Set(seenGroups).size, 40);
for (const data of hugeData) { assertNoSecrets(data, 'huge'); assertDeniedKeys(data, 'huge'); }

console.log(`NATIVE_DATA_OK: single dashboard, all-group pagination, empty/secret/range projections, ranking, fixed masks, diagnostics and budgets (${checkerRuns} checker runs)`);
