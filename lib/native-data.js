/** Bounded, read-only projections for dsh-go. No credentials or raw rows cross this module. */

export const NATIVE_DATA_LIMITS = Object.freeze({
	trendPoints: 30,
	usageModels: 12,
	pricingGroups: 4,
	pricingModels: 8,
	tokens: 20,
	topups: 20,
	diagnostics: 12,
});

const isEnglish = (locale) => String(locale ?? '').startsWith('en');
const text = (zh, en, locale) => (isEnglish(locale) ? en : zh);
const asNumber = (value) => {
	if (value === null || value === undefined || value === '') return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
};

/** Upstream strings are display data, never trusted HTML, paths, or credential material. */
function safeText(value, max = 80, fallback = '—') {
	if (typeof value !== 'string' && typeof value !== 'number') return fallback;
	let output = String(value)
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (output === '') return fallback;
	// Defense in depth for legacy snapshots which may already contain secrets/paths.
	output = output
		.replace(/file:\/\/[^\s,;]+/gi, '…')
		.replace(/\b[A-Za-z]:\\[^\s,;]+/g, '…')
		.replace(/(^|[\s=(,:])((?:\/[^/\s,;]+)+)/g, '$1…')
		.replace(/\bsk-[A-Za-z0-9_-]{3,}/gi, 'sk-****')
		.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+/gi, 'Bearer ****')
		.replace(/((?:access[_ -]?token|api[_ -]?key|password|secret|authorization)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1****');
	return output.length > max ? `${output.slice(0, Math.max(1, max - 1))}…` : output;
}

function integer(value, locale) {
	const number = asNumber(value);
	if (number === null) return '—';
	try {
		return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(number);
	} catch {
		return String(Math.round(number));
	}
}

function decimal(value, locale, digits = 1) {
	const number = asNumber(value);
	if (number === null) return '—';
	try {
		return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(number);
	} catch {
		return String(Number(number.toFixed(digits)));
	}
}

function currencySymbol(snapshot) {
	return String(snapshot?.currency ?? 'USD').toUpperCase() === 'USD' ? '$' : '¥';
}

function money(value, snapshot, locale) {
	const number = asNumber(value);
	if (number === null) return '—';
	const symbol = currencySymbol(snapshot);
	const digits = number !== 0 && Math.abs(number) < 0.01 ? 4 : 2;
	try {
		return `${symbol}${new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(number)}`;
	} catch {
		return `${symbol}${number.toFixed(digits)}`;
	}
}

function displayMoney(value, snapshot, locale) {
	const number = asNumber(value);
	if (number === null) return '—';
	const ratio = asNumber(snapshot?.priceRatio);
	return money(number * (ratio !== null && ratio > 0 ? ratio : 1), snapshot, locale);
}

function paidMoney(value, locale) {
	const number = asNumber(value);
	if (number === null) return '—';
	const digits = number !== 0 && Math.abs(number) < 0.01 ? 4 : 2;
	try {
		return `¥${new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(number)}`;
	} catch {
		return `¥${number.toFixed(digits)}`;
	}
}

function ratioText(value) {
	const number = asNumber(value);
	return number === null || number < 0 ? '—' : `×${Number(number.toFixed(4))}`;
}

function priceText(value) {
	const number = asNumber(value);
	return number === null ? '—' : `${Number(number.toFixed(4))} /1M`;
}

function updatedAt(value, locale) {
	const timestamp = asNumber(value);
	if (timestamp === null || timestamp <= 0) return '—';
	const date = new Date(timestamp);
	if (!Number.isFinite(date.getTime())) return '—';
	try {
		return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
	} catch {
		try { return date.toISOString(); } catch { return '—'; }
	}
}

function stamp(epochSeconds, locale) {
	const seconds = asNumber(epochSeconds);
	if (seconds === null || seconds <= 0) return '—';
	const date = new Date(seconds * 1000);
	if (!Number.isFinite(date.getTime())) return '—';
	try {
		return new Intl.DateTimeFormat(locale, {
			month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
		}).format(date);
	} catch {
		try { return date.toISOString(); } catch { return '—'; }
	}
}

function baseData(snapshot, configured, locale) {
	const hasSnapshot = snapshot !== undefined && snapshot !== null;
	return {
		configured: configured === true,
		connection: configured === true
			? text('已连接', 'Connected', locale)
			: text('未连接', 'Not connected', locale),
		notice: configured !== true
			? text('尚未连接，请先在网页版设置中连接账户', 'Not connected. Connect in Web settings first', locale)
			: hasSnapshot
				? text('已连接 · 当前显示本地快照', 'Connected · showing local snapshot', locale)
				: text('已连接 · 尚未加载用量，请显式刷新', 'Connected · no usage loaded; refresh explicitly', locale),
		tone: configured === true && hasSnapshot ? 'info' : 'warn',
		updated: updatedAt(snapshot?.fetchedAt, locale),
		currencySymbol: currencySymbol(snapshot),
		partialNotice: Array.isArray(snapshot?.partial) && snapshot.partial.length > 0
			? text(`部分数据读取失败（${snapshot.partial.length} 项），详见诊断`, `${snapshot.partial.length} section(s) failed; see diagnostics`, locale)
			: '',
	};
}

function statusText(status, locale) {
	if (asNumber(status) === null) return '—';
	return Number(status) === 1
		? text('正常', 'Normal', locale)
		: text(`异常（${safeText(status, 12)}）`, `Abnormal (${safeText(status, 12)})`, locale);
}

function groupRatio(snapshot, group) {
	const groups = Array.isArray(snapshot?.groupRatios?.groups) ? snapshot.groupRatios.groups : [];
	const wanted = String(group ?? 'default');
	const hit = groups.find((row) => String(row?.group ?? '') === wanted);
	return hit === undefined ? '—' : ratioText(hit.ratio);
}

function rangeDaysOf(snapshot) {
	const days = Number(snapshot?.rangeDays);
	return Number.isFinite(days) && days >= 1 && days <= 365 ? Math.round(days) : 1;
}

function rangeLabel(days, locale) {
	return text(`近 ${days} 天`, `Last ${days} days`, locale);
}

function trendLabel(value, bucket, locale) {
	const raw = safeText(value, 40, '');
	if (raw === '') return '—';
	if (bucket === 'hour') return raw.includes(' ') ? raw.slice(raw.indexOf(' ') + 1) : raw;
	if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.slice(5);
	return raw;
}

/** Project the usage overview, including bounded chart/table rows for direct patching. */
export function nativePanelData(snapshot, configured, locale = 'zh') {
	const user = snapshot?.user ?? {};
	const usage = snapshot?.usage ?? {};
	const days = Array.isArray(usage.days) ? usage.days : [];
	const models = Array.isArray(usage.models) ? usage.models : [];
	const rangeDays = rangeDaysOf(snapshot);
	const ratio = asNumber(snapshot?.priceRatio);
	const displayRatio = ratio !== null && ratio > 0 ? ratio : 1;
	const visibleDays = days.slice(-NATIVE_DATA_LIMITS.trendPoints);
	const remaining = asNumber(user.remainingCny) ?? (asNumber(user.remainingUsd) === null ? null : asNumber(user.remainingUsd) * displayRatio);
	const used = asNumber(user.usedCny) ?? (asNumber(user.usedUsd) === null ? null : asNumber(user.usedUsd) * displayRatio);
	const group = safeText(user.group, 40, 'default');
	const today = usage.today ?? {};
	const totalModels = models.length;

	return {
		...baseData(snapshot, configured, locale),
		rangeDays,
		rangeLabel: rangeLabel(rangeDays, locale),
		remaining: money(remaining, snapshot, locale),
		used: money(used, snapshot, locale),
		total: displayMoney(user.totalUsd, snapshot, locale),
		today: displayMoney(today.usd, snapshot, locale),
		todayCaption: `${integer(today.count, locale)} ${text('次', 'calls', locale)} · ${integer(today.tokens, locale)} tokens`,
		requests: integer(usage.totalCount, locale),
		requestCaption: `${text('累计', 'All-time', locale)} ${integer(user.requestCount, locale)} · ${rangeLabel(rangeDays, locale)}`,
		trendCategories: visibleDays.map((row) => trendLabel(row?.day, usage.bucket, locale)),
		trendSeries: [{
			name: text('消耗', 'Spend', locale),
			values: visibleDays.map((row) => {
				const value = asNumber(row?.usd);
				return value === null ? null : value * displayRatio;
			}),
		}],
		trendCaption: visibleDays.length === 0
			? text('暂无趋势数据', 'No trend data', locale)
			: `${rangeLabel(rangeDays, locale)} · ${displayMoney(usage.totalUsd, snapshot, locale)} · ${integer(usage.totalCount, locale)} ${text('次', 'calls', locale)} · ${integer(usage.totalTokens, locale)} tokens${days.length > NATIVE_DATA_LIMITS.trendPoints ? text(` · 仅显示最近 ${NATIVE_DATA_LIMITS.trendPoints} / 共 ${days.length} 格`, ` · latest ${NATIVE_DATA_LIMITS.trendPoints}/${days.length} buckets`, locale) : ''}`,
		modelRows: models.slice(0, NATIVE_DATA_LIMITS.usageModels).map((row) => [
			safeText(row?.model, 48),
			displayMoney(row?.usd, snapshot, locale),
			integer(row?.quota, locale),
		]),
		modelNotice: totalModels === 0
			? text('暂无模型用量', 'No model usage', locale)
			: totalModels > NATIVE_DATA_LIMITS.usageModels
				? text(`仅显示前 ${NATIVE_DATA_LIMITS.usageModels} / 共 ${totalModels} 个模型`, `Top ${NATIVE_DATA_LIMITS.usageModels} of ${totalModels} models`, locale)
				: text(`共 ${totalModels} 个模型`, `${totalModels} models`, locale),
		accountItems: [
			[text('账户', 'Account', locale), safeText(user.displayName || user.username, 64)],
			[text('分组', 'Group', locale), group],
			[text('组倍率', 'Group ratio', locale), groupRatio(snapshot, user.group || 'default')],
			[text('状态', 'Status', locale), statusText(user.status, locale)],
			[text('数据时间', 'Updated', locale), updatedAt(snapshot?.fetchedAt, locale)],
		],
	};
}

/** Same value formula as the web client: speed^0.8 * uptime / (blended price * latency penalty). */
function valueScore(model) {
	const input = asNumber(model?.inputPrice);
	const output = asNumber(model?.outputPrice);
	const cost = (input ?? 0) * 0.3 + (output ?? 0) * 0.7;
	const tps = asNumber(model?.perf?.tps);
	const success = asNumber(model?.perf?.successRate);
	const latency = asNumber(model?.perf?.latencyMs);
	if (cost <= 0 || tps === null || tps <= 0) return -1;
	const uptime = success !== null && success > 0 ? success / 100 : 0.9;
	const latencyPenalty = 1 + (latency !== null && latency > 0 ? latency / 1000 / 20 : 0);
	return (Math.pow(tps, 0.8) * uptime) / (cost * latencyPenalty);
}

/** Group ratios plus a bounded global value-ranking table. */
export function nativePricingData(snapshot, configured, locale = 'zh', requestedPage = 0) {
	const pricing = snapshot?.groupRatios ?? {};
	const groups = Array.isArray(pricing.groups) ? pricing.groups : [];
	const entries = [];
	for (const [groupIndex, group] of groups.entries()) {
		const models = Array.isArray(group?.models) ? group.models : [];
		for (const model of models) {
			entries.push({
				groupIndex,
				rawName: String(model?.name ?? ''),
				name: safeText(model?.name, 48),
				group: safeText(group?.group, 32),
				ratio: ratioText(model?.groupRatio ?? group?.ratio),
				input: priceText(model?.inputPrice),
				output: priceText(model?.outputPrice),
				tps: decimal(model?.perf?.tps, locale),
				success: asNumber(model?.perf?.successRate) === null ? '—' : `${decimal(model.perf.successRate, locale)}%`,
				score: valueScore(model),
			});
		}
	}
	// Match the web comparator exactly; display truncation must not affect rank order.
	entries.sort((a, b) => b.score - a.score || a.rawName.localeCompare(b.rawName, 'zh'));
	entries.forEach((entry, index) => { entry.rank = index + 1; });
	const pageCount = Math.max(1, Math.ceil(groups.length / NATIVE_DATA_LIMITS.pricingGroups));
	const page = Math.max(0, Math.min(pageCount - 1, Number.isSafeInteger(requestedPage) ? requestedPage : 0));
	const offset = page * NATIVE_DATA_LIMITS.pricingGroups;
	const visibleGroups = groups.slice(offset, offset + NATIVE_DATA_LIMITS.pricingGroups);
	const rowOf = (row) => [`NO.${row.rank}`, row.name, row.group, row.ratio, row.input, row.output, row.tps, row.success];
	const visible = entries.slice(0, NATIVE_DATA_LIMITS.pricingModels);
	const source = String(pricing.source ?? 'unavailable');
	const sourceNotice = source === 'site'
		? text('站点资费快照', 'Site pricing snapshot', locale)
		: source === 'snapshot'
			? text('实时资费读取失败，显示上次成功快照', 'Live pricing failed; showing last good snapshot', locale)
			: text('资费接口未读到数据', 'Pricing endpoint unavailable', locale);
	return {
		...baseData(snapshot, configured, locale),
		pricingUpdated: updatedAt(pricing.fetchedAt || snapshot?.fetchedAt, locale),
		sourceNotice,
		page,
		pageCount,
		groupCount: groups.length,
		groupItems: visibleGroups.map((group, index) => {
			const models = entries.filter((entry) => entry.groupIndex === offset + index);
			return {
				label: `${safeText(group?.group, 32)} · ${ratioText(group?.ratio)}`,
				children: [
					{ type: 'table', columns: [text('模型', 'Model', locale), '#', text('输入 /1M', 'Input /1M', locale), text('输出 /1M', 'Output /1M', locale)], rows: models.slice(0, NATIVE_DATA_LIMITS.pricingModels).map((row) => [row.name, `NO.${row.rank}`, row.input, row.output]) },
					{ type: 'text', tone: 'muted', text: models.length > NATIVE_DATA_LIMITS.pricingModels
						? text(`仅显示本组前 ${NATIVE_DATA_LIMITS.pricingModels} / 共 ${models.length} 项；完整明细见网页版`, `Top ${NATIVE_DATA_LIMITS.pricingModels}/${models.length} in this group; full details on Web`, locale)
						: text(`共 ${models.length} 个模型`, `${models.length} models`, locale) },
				],
			};
		}),
		groupRows: visibleGroups.map((group) => [
			safeText(group?.group, 32),
			ratioText(group?.ratio),
			safeText(group?.note, 60),
			integer(Array.isArray(group?.models) ? group.models.length : 0, locale),
		]),
		modelRows: visible.map(rowOf),
		pricingNotice: groups.length === 0 ? text('暂无分组资费', 'No group pricing', locale)
			: text(`第 ${page + 1}/${pageCount} 页 · 共 ${groups.length} 组；本地翻页查看全部分组`, `Page ${page + 1}/${pageCount} · ${groups.length} groups; local paging shows all groups`, locale),
	};
}

/** Read-only token usage and top-ups. Key cells are always the constant ****. */
export function nativeTokensData(snapshot, configured, locale = 'zh') {
	const tokens = Array.isArray(snapshot?.tokens) ? snapshot.tokens : [];
	const topups = Array.isArray(snapshot?.topups) ? snapshot.topups : [];
	return {
		...baseData(snapshot, configured, locale),
		tokenRows: tokens.slice(0, NATIVE_DATA_LIMITS.tokens).map((token) => [
			safeText(token?.name, 48, text('未命名', 'Unnamed', locale)),
			'****',
			safeText(token?.group, 32, 'default'),
			Number(token?.status) === 1 ? text('已启用', 'Enabled', locale) : text('已禁用', 'Disabled', locale),
			displayMoney(token?.usedUsd, snapshot, locale),
			token?.unlimited === true ? text('无限额度', 'Unlimited', locale) : displayMoney(token?.remainUsd, snapshot, locale),
		]),
		tokenNotice: tokens.length === 0
			? text('没有 API 令牌', 'No API keys', locale)
			: tokens.length > NATIVE_DATA_LIMITS.tokens
				? text(`仅显示前 ${NATIVE_DATA_LIMITS.tokens} / 共 ${tokens.length} 个令牌`, `Top ${NATIVE_DATA_LIMITS.tokens} of ${tokens.length} keys`, locale)
				: text(`共 ${tokens.length} 个 · 仅显示脱敏用量`, `${tokens.length} keys · masked read-only usage`, locale),
		topupRows: topups.slice(0, NATIVE_DATA_LIMITS.topups).map((row) => [
			stamp(row?.createdAt, locale),
			paidMoney(row?.money, locale),
			integer(row?.amountQuota, locale),
			safeText(row?.status, 24),
		]),
		topupNotice: topups.length === 0
			? text('没有充值记录', 'No top-ups', locale)
			: topups.length > NATIVE_DATA_LIMITS.topups
				? text(`仅显示前 ${NATIVE_DATA_LIMITS.topups} / 共 ${topups.length} 条`, `Top ${NATIVE_DATA_LIMITS.topups} of ${topups.length} records`, locale)
				: text(`共 ${topups.length} 条`, `${topups.length} records`, locale),
	};
}

const PART_LABELS = new Map([
	['账户信息', ['账户信息', 'Account']],
	['按天用量', ['按天用量', 'Usage']],
	['API 令牌', ['API 令牌', 'API keys']],
	['充值记录', ['充值记录', 'Top-ups']],
]);

function diagnosticKind(message, locale) {
	const value = String(message ?? '');
	if (/rollback|uncertain|回滚|提交状态未知/i.test(value)) return text('快照提交状态未知，请核对', 'Snapshot commit is uncertain; verify it', locale);
	if (/401|unauthorized|invalid access token|令牌无效|未登录/i.test(value)) return text('连接令牌无效，请在网页版重新连接', 'Connection token invalid; reconnect on Web', locale);
	if (/timeout|timed out|超时/i.test(value)) return text('请求超时', 'Request timed out', locale);
	if (/fail|error|失败|异常/i.test(value)) return text('读取或提交失败', 'Read or commit failed', locale);
	if (/返回|完成|成功|\bok\b/i.test(value)) return text('本机读取已完成', 'Local read completed', locale);
	return text('详细内容请在网页版诊断中查看', 'See Web diagnostics for details', locale);
}

function diagnosticTone(message) {
	return /rollback|uncertain|回滚|401|unauthorized|fail|error|失败|异常|timeout|超时/i.test(String(message ?? '')) ? 'bad' : 'info';
}

function safeScope(value) {
	const scope = String(value ?? '');
	return /^[A-Za-z0-9_-]{1,16}$/.test(scope) ? scope : 'log';
}

/** Only timestamps/scopes and fixed classifications are emitted, never raw diagnostic text. */
function diagnosticItem(entry, index, locale) {
	if (typeof entry === 'string') {
		const match = entry.match(/^(\d{2}:\d{2}:\d{2}(?:\.\d{3})?)\s+\[([A-Za-z0-9_-]{1,16})\]\s*([\s\S]*)$/);
		if (match) {
			return {
				title: `${match[1]} · ${match[2]}`,
				subtitle: diagnosticKind(match[3], locale),
				tone: diagnosticTone(match[3]),
			};
		}
		return {
			title: text(`诊断记录 ${index + 1}`, `Diagnostic ${index + 1}`, locale),
			subtitle: diagnosticKind(entry, locale),
			tone: diagnosticTone(entry),
		};
	}
	const message = entry?.message ?? entry?.text ?? '';
	const rawTime = String(entry?.time ?? entry?.at ?? '');
	const time = /^\d{2}:\d{2}:\d{2}(?:\.\d{3})?$/.test(rawTime) ? rawTime : '';
	const scope = safeScope(entry?.scope ?? entry?.tag);
	return {
		title: [time, scope].filter(Boolean).join(' · ') || text(`诊断记录 ${index + 1}`, `Diagnostic ${index + 1}`, locale),
		subtitle: diagnosticKind(message, locale),
		tone: diagnosticTone(message),
	};
}

function fallbackDiagnostics(snapshot, locale) {
	const partial = Array.isArray(snapshot?.partial) ? snapshot.partial : [];
	return partial.slice(-NATIVE_DATA_LIMITS.diagnostics).map((entry, index) => {
		const labels = PART_LABELS.get(String(entry?.part ?? ''));
		return {
			title: labels ? text(labels[0], labels[1], locale) : text(`数据区域 ${index + 1}`, `Data section ${index + 1}`, locale),
			subtitle: text('该区域在本次快照中读取失败', 'This section failed in the current snapshot', locale),
			tone: 'bad',
		};
	});
}

/** Account key/value summary and privacy-preserving recent diagnostics. */
export function nativeAccountData(snapshot, configured, locale = 'zh', diagnostics) {
	const user = snapshot?.user ?? {};
	const ratio = asNumber(snapshot?.priceRatio);
	const displayRatio = ratio !== null && ratio > 0 ? ratio : 1;
	const aff = asNumber(user.affUsd) ?? 0;
	const affHistory = asNumber(user.affHistoryUsd) ?? 0;
	const email = safeText(user.email, 120, '');
	const items = [
		[text('账户', 'Account', locale), safeText(user.displayName || user.username, 64)],
		[text('分组', 'Group', locale), safeText(user.group, 40, 'default')],
		[text('组倍率', 'Group ratio', locale), groupRatio(snapshot, user.group || 'default')],
		[text('状态', 'Status', locale), statusText(user.status, locale)],
		[text('余额（quota）', 'Balance (quota)', locale), integer(user.remainingQuota, locale)],
		[text('已用（quota）', 'Used (quota)', locale), integer(user.usedQuota, locale)],
	];
	if (aff > 0 || affHistory > 0) {
		items.push([text('邀请奖励', 'Referral credit', locale), `${displayMoney(aff, snapshot, locale)}（${text('累计', 'total', locale)} ${displayMoney(affHistory, snapshot, locale)}）`]);
	}
	if (email !== '') items.push([text('邮箱', 'Email', locale), email]);
	const currency = String(snapshot?.currency ?? 'USD').toUpperCase();
	items.push([
		text('额度换算', 'Quota conversion', locale),
		`${integer(snapshot?.quotaPerUnit, locale)} quota/$ · ${currency} ×${decimal(displayRatio, locale, 4)}${snapshot?.quotaSource === 'fallback' ? text('（默认值）', ' (fallback)', locale) : ''}`,
	]);
	items.push([text('数据时间', 'Updated', locale), updatedAt(snapshot?.fetchedAt, locale)]);

	const supplied = Array.isArray(diagnostics) ? diagnostics : Array.isArray(diagnostics?.lines) ? diagnostics.lines : undefined;
	const diagnosticItems = supplied !== undefined
		? supplied.slice(-NATIVE_DATA_LIMITS.diagnostics).map((entry, index) => diagnosticItem(entry, index, locale))
		: fallbackDiagnostics(snapshot, locale);
	const diagnosticTotal = supplied?.length ?? (Array.isArray(snapshot?.partial) ? snapshot.partial.length : 0);
	const truncationNotice = diagnosticTotal > NATIVE_DATA_LIMITS.diagnostics
		? text(`；仅显示最近 ${NATIVE_DATA_LIMITS.diagnostics} / 共 ${diagnosticTotal} 条`, `; latest ${NATIVE_DATA_LIMITS.diagnostics}/${diagnosticTotal} only`, locale)
		: '';

	return {
		...baseData(snapshot, configured, locale),
		accountItems: items,
		diagnosticItems,
		diagnosticNotice: supplied !== undefined
			? `${text('最近本机诊断；路径与详细原文已隐藏', 'Recent local diagnostics; paths and raw details hidden', locale)}${truncationNotice}`
			: diagnosticItems.length > 0
				? `${text('以下为快照中的区域读取状态', 'Snapshot section status', locale)}${truncationNotice}`
				: text('暂无诊断记录', 'No diagnostics', locale),
	};
}
