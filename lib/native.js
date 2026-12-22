/** Read-only dsh-go adaptation of the existing Web dashboard. */
import { SnapshotCommitUncertainError } from './snapshot-error.js';
import { nativeAccountData, nativePanelData, nativePricingData, nativeTokensData } from './native-data.js';
export { nativeAccountData, nativePanelData, nativePricingData, nativeTokensData } from './native-data.js';
export const NATIVE_PANEL_ID = 'linksub-usage';
// Kept as import-compatible constants, not registered as extra surfaces.
export const NATIVE_PRICING_PANEL_ID = 'linksub-pricing';
export const NATIVE_TOKENS_PANEL_ID = 'linksub-tokens';
export const NATIVE_ACCOUNT_PANEL_ID = 'linksub-account';
export const NATIVE_SETTING_ID = 'linksub-usage-settings';
export const NATIVE_PANEL_IDS = Object.freeze([NATIVE_PANEL_ID]);
const text = (zh, en, locale) => String(locale ?? '').startsWith('en') ? en : zh;
const bind = (path) => ({ $: `data.${path}` });
const section = (title) => ({ type: 'text', text: title, style: { size: 'subtitle', weight: 'semibold' } });
const table = (columns, rows) => ({ type: 'table', columns, rows: bind(rows) });
const muted = (path) => ({ type: 'text', text: bind(path), tone: 'muted' });

export function nativePanelView(scope, caps) {
 const l = caps?.locale;
 return { v: 2, type: 'stack', accent: 'teal', title: text('LinkSub 用量', 'LinkSub Usage', l), children: [
  { type: 'callout', text: bind('notice'), tone: bind('tone') },
  { type: 'collapsible', label: text('连接账户（系统访问令牌）', 'Connect account (system access token)', l), expanded: bind('connectExpanded'), children: [
   { type: 'text', text: text('在 linksub.fun 控制台 → 个人设置 → 系统访问令牌 生成；原生输入会明文显示，提交前请确认周围环境。', 'Generate one at linksub.fun → Console → Personal settings → System access token. The native input is visible; check your surroundings before submitting.', l), tone: 'muted' },
   { type: 'form', submit: 'connect', submitLabel: text('保存并验证', 'Save and verify', l), children: [
    { type: 'textField', label: text('系统访问令牌', 'System access token', l), bind: 'data.connectToken', maxLength: 512, required: true, placeholder: text('粘贴令牌后保存', 'Paste token and save', l) },
   ] },
  ] },
  { type: 'segmented', label: text('回看范围', 'Range', l), bind: 'data.rangeDays', options: [
   { label: text('1 天', '1 day', l), value: '1' },
   { label: text('7 天', '7 days', l), value: '7' },
   { label: text('30 天', '30 days', l), value: '30' },
  ], onChange: 'range' },
  { type: 'row', style: { columns: 'equal', gap: 'S' }, children: [
   { type: 'actions', items: [{ label: text('刷新', 'Refresh', l), icon: 'refresh', action: 'refresh' }] },
   { type: 'actions', items: [{ label: text('断开账户', 'Disconnect account', l), icon: 'clear', action: 'disconnect' }] },
  ] },
  { type: 'metric', label: text('余额', 'Balance', l), value: bind('remaining'), caption: bind('balanceCaption') },
  { type: 'row', children: [
   { type: 'metric', label: text('已用', 'Used', l), value: bind('used') },
   { type: 'metric', label: text('总额', 'All-time', l), value: bind('total') },
   { type: 'metric', label: text('今日', 'Today', l), value: bind('today'), caption: bind('todayCaption') },
   { type: 'metric', label: text('范围请求数', 'Range requests', l), value: bind('requests'), caption: bind('requestCaption') },
  ] },
  section(text('用量趋势', 'Usage trend', l)),
  { type: 'chart', kind: 'bar', categories: bind('trendCategories'), series: bind('trendSeries'), unit: bind('currencySymbol'), caption: bind('trendCaption') },
  section(text('按模型', 'By model', l)),
  table([text('模型', 'Model', l), text('消耗', 'Spent', l), 'quota'], 'usage.modelRows'), muted('usage.modelNotice'),
  section(text('模型资费', 'Model pricing', l)), muted('pricing.sourceNotice'),
  { type: 'text', tone: 'muted', text: text('全局排名：速度^0.8×可用率÷(综合价×延迟惩罚)；点击分组查看输入/输出价', 'Global rank: speed^0.8 × uptime ÷ (blended price × latency penalty); expand a group for input/output prices', l) },
  { type: 'accordion', expanded: false, items: bind('pricing.groupItems') }, muted('pricing.pricingNotice'),
  { type: 'actions', items: [
   { label: text('上一页（本地）', 'Previous (local)', l), action: { id: 'pricing-page', args: { delta: -1 } } },
   { label: text('下一页（本地）', 'Next (local)', l), action: { id: 'pricing-page', args: { delta: 1 } } },
  ] },
  section(text('API 令牌用量（只读）', 'API key usage (read-only)', l)),
  table([text('名称', 'Name', l), text('脱敏 Key', 'Masked key', l), text('分组', 'Group', l), text('状态', 'Status', l), text('已用', 'Used', l), text('剩余', 'Remaining', l)], 'tokens.tokenRows'), muted('tokens.tokenNotice'),
  section(text('充值记录', 'Top-ups', l)),
  table([text('时间', 'Time', l), text('实付', 'Paid', l), 'quota', text('状态', 'Status', l)], 'tokens.topupRows'), muted('tokens.topupNotice'),
  { type: 'collapsible', label: text('兑换码 / 礼品码', 'Redeem / gift code', l), expanded: bind('redeemExpanded'), children: [
   { type: 'text', text: text('输入兑换码或礼品码，直接充到当前账户余额。', 'Enter a redemption or gift code to top up the current account.', l), tone: 'muted' },
   { type: 'form', submit: 'redeem', submitLabel: text('兑换', 'Redeem', l), children: [
    { type: 'textField', label: text('兑换码', 'Code', l), bind: 'data.redeemCode', maxLength: 200, required: true },
   ] },
  ] },
  section(text('账户信息', 'Account information', l)), { type: 'keyValue', items: bind('account.accountItems') }, muted('partialNotice'),
  { type: 'collapsible', label: text('诊断', 'Diagnostics', l), expanded: false, children: [
   { type: 'list', items: bind('account.diagnosticItems') }, muted('account.diagnosticNotice'),
  ] },
  { type: 'text', tone: 'muted', text: text('首次打开默认加载近 1 天；刷新、切档、连接、兑换会联网，翻页和折叠仅本地', 'Opening defaults to the last day; Refresh, ranges, connect and redeem use the network; paging and expansion stay local', l) },
 ] };
}
// Legacy view exports remain import-compatible; no extra panels or navigation.
export const nativePricingView = nativePanelView;
export const nativeTokensView = nativePanelView;
export const nativeAccountView = nativePanelView;

/** Namespaced payload prevents the legacy modelRows/accountItems fields overwriting each other. */
export function nativeDashboardData(snapshot, configured, locale, diagnostics, page = 0) {
 const { modelRows, modelNotice, accountItems, ...usage } = nativePanelData(snapshot, configured, locale);
 const { groupRows, modelRows: rankedRows, ...pricing } = nativePricingData(snapshot, configured, locale, page);
 const { tokenRows, tokenNotice, topupRows, topupNotice } = nativeTokensData(snapshot, configured, locale);
 const { accountItems: fullAccount, diagnosticItems, diagnosticNotice } = nativeAccountData(snapshot, configured, locale, diagnostics);
 // Pricing only needs its own bounded fields; omit duplicated base data.
 return { ...usage, usage: { modelRows, modelNotice },
  pricing: { groupItems: pricing.groupItems, page: pricing.page, pageCount: pricing.pageCount, groupCount: pricing.groupCount, pricingNotice: pricing.pricingNotice, sourceNotice: pricing.sourceNotice },
  tokens: { tokenRows, tokenNotice, topupRows, topupNotice },
  account: { accountItems: fullAccount, diagnosticItems, diagnosticNotice },
  connectExpanded: configured !== true,
  redeemExpanded: configured === true,
  balanceCaption: fullAccount.find((row) => row[0] === text('余额（quota）', 'Balance (quota)', locale))?.[1] + ' quota',
 };
}

/** Accept the bound form fields in the shapes the native form can send. */
function formValue(event, keys) {
 const queue = [];
 const seen = new Set();
 const visit = (value, depth) => {
  if (value === null || value === undefined || depth > 5) return;
  if (typeof value === 'string' || typeof value === 'number') {
   const string = String(value).trim();
   if (string !== '') queue.push(string);
   return;
  }
  if (typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
   for (const item of value) visit(item, depth + 1);
   return;
  }
  for (const key of keys) {
   const found = value[key];
   if (typeof found === 'string' || typeof found === 'number') {
    const string = String(found).trim();
    if (string !== '') queue.push(string);
   }
  }
  if (typeof value.name === 'string' && keys.includes(value.name)) {
   const found = value.value;
   if (typeof found === 'string' || typeof found === 'number') {
    const string = String(found).trim();
    if (string !== '') queue.push(string);
   }
  }
  for (const key of ['values', 'data', 'form', 'fields', 'input']) visit(value[key], depth + 1);
 };
 visit(event?.value, 0);
 visit(event?.data, 0);
 return queue[0] ?? '';
}

function redact(value, secret) {
 const text = String(value ?? '');
 return secret === '' ? text : text.split(secret).join('****');
}

export function registerNativeLinksub(ctx, helpers) {
 ctx.inject(['dshGo'], (ctx) => {
  let selectedRange = 1;
  let pricingPage = 0;
  const readDiagnosticsSafe = async (paths) => {
   if (typeof helpers.readDiagnostics !== 'function') return undefined;
   try { return await helpers.readDiagnostics(paths, { limit: 12 }); } catch { return undefined; }
  };
  const readLocal = async (locale, diagnosticsEnabled = true) => {
   const paths = helpers.paths();
   const configured = helpers.readCredentials(paths) !== undefined;
   const snapshot = configured ? await helpers.readSnapshot(paths) : undefined;
   const diagnostics = configured && diagnosticsEnabled ? await readDiagnosticsSafe(paths) : undefined;
   return nativeDashboardData(snapshot, configured, locale, diagnostics, pricingPage);
  };
  const loadFresh = async (locale, rangeDays, signal, force = true) => {
   const paths = helpers.paths();
   const snapshot = await helpers.loadData(paths, { force, rangeDays, signal });
   return nativeDashboardData(snapshot, true, locale, await readDiagnosticsSafe(paths), 0);
  };
  const readInitial = async (locale) => {
   const paths = helpers.paths();
   const configured = helpers.readCredentials(paths) !== undefined;
   if (!configured) return nativeDashboardData(undefined, false, locale);
   let snapshot;
   try { snapshot = await helpers.readSnapshot(paths); } catch { snapshot = undefined; }
   if (typeof helpers.loadData === 'function') {
    try {
     // Web opens on the last day. loadData may reuse its in-memory cache; a
     // missing/expired cache fetches fresh data, then re-aggregates to 1 day.
     const loaded = await helpers.loadData(paths, { force: false, rangeDays: 1 });
     return nativeDashboardData(loaded, true, locale, await readDiagnosticsSafe(paths), 0);
    } catch (error) {
     const data = nativeDashboardData(snapshot, true, locale, await readDiagnosticsSafe(paths), 0);
     data.notice = snapshot
      ? text(`加载近 1 天失败，显示上次快照（近 ${data.rangeDays} 天）`, `Could not load the last day; showing the previous snapshot (${data.rangeDays} days)`, locale)
      : text('加载用量失败，请刷新重试', 'Could not load usage; refresh to retry', locale);
     data.tone = 'warn';
     return data;
    }
   }
   return nativeDashboardData(snapshot, true, locale, await readDiagnosticsSafe(paths), 0);
  };
  const reload = (locale, { force, rangeDays, pendingLabel }) => {
   let paths;
   try {
    paths = helpers.paths();
    if (helpers.readCredentials(paths) === undefined) return { patch: nativeDashboardData(undefined, false, locale) };
   } catch { return { patch: nativeDashboardData(undefined, false, locale) }; }
   return { pending: { label: pendingLabel, timeoutMs: 60_000 }, result: async (signal) => {
    let snapshot;
    try { snapshot = await helpers.loadData(paths, { force, rangeDays, signal }); }
    catch (error) {
     if (error instanceof SnapshotCommitUncertainError) return { patch: { ...await readLocal(locale), notice: text('提交状态未知，请核对快照', 'Commit status is uncertain; please verify the snapshot', locale), tone: 'bad' } };
     if (signal?.aborted) return { toast: text('已取消', 'Cancelled', locale) };
     return { patch: { ...await readLocal(locale), notice: text('刷新失败，请稍后重试', 'Refresh failed. Please try again', locale), tone: 'bad' } };
    }
    // Once committed, a later abort must not rewrite success as cancellation.
    const data = nativeDashboardData(snapshot, true, locale, undefined, pricingPage);
    selectedRange = data.rangeDays;
    return { patch: data };
   } };
  };
  ctx.dshGo.panel(NATIVE_PANEL_ID, {
   view: nativePanelView,
   data: (scope, emit, caps) => {
    let active = true;
    selectedRange = 1;
    pricingPage = 0;
    readInitial(caps?.locale).then((data) => {
     if (!active) return;
     selectedRange = data.rangeDays;
     pricingPage = data.pricing.page;
     emit(data);
    }).catch(() => { if (active) emit(nativeDashboardData(undefined, false, caps?.locale)); });
    return () => { active = false; };
   },
   actions: {
    refresh: (scope, event) => reload(event?.locale, { force: true, rangeDays: selectedRange, pendingLabel: text('正在刷新', 'Refreshing', event?.locale) }),
    range: (scope, event) => {
     const days = Number(formValue(event, ['days', 'value', 'rangeDays']));
     if (![1, 7, 30].includes(days)) return { toast: text('请选择 1、7 或 30 天', 'Choose 1, 7 or 30 days', event?.locale) };
     return reload(event?.locale, { force: false, rangeDays: days, pendingLabel: text('正在切档', 'Switching', event?.locale) });
    },
    connect: (scope, event) => {
     const locale = event?.locale;
     const token = formValue(event, ['connectToken', 'data.connectToken', 'accessToken', 'token']);
     if (token === '') return { toast: text('请输入系统访问令牌', 'Enter the system access token', locale) };
     if (typeof helpers.connectAccount !== 'function') return { toast: text('当前版本不支持原生连接', 'Native connect is unavailable', locale) };
     return {
      pending: { label: text('正在验证账户', 'Verifying account', locale), timeoutMs: 60_000 },
      result: async (signal) => {
       const paths = helpers.paths();
       let outcome;
       try { outcome = await helpers.connectAccount(paths, token, { signal }); }
       catch (error) {
        if (signal?.aborted) return { toast: text('已取消', 'Cancelled', locale) };
        const data = await readLocal(locale);
        return { patch: { ...data, notice: text('连接失败，请检查令牌或网络', 'Connection failed; check the token or network', locale), tone: 'bad' } };
       }
       if (outcome.status !== 200) {
        const data = await readLocal(locale);
        return { patch: { ...data, notice: redact(outcome.body?.message ?? text('连接失败', 'Connection failed', locale), token).slice(0, 300), tone: 'bad' } };
       }
       selectedRange = 1;
       pricingPage = 0;
       let data;
       try { data = await loadFresh(locale, 1, signal, false); }
       catch (error) {
        data = await readLocal(locale);
        data.notice = text('连接成功，但用量加载失败；可点刷新重试', 'Connected, but usage could not load; refresh to retry', locale);
        data.tone = 'warn';
       }
       return { patch: { ...data, notice: text('连接成功', 'Connected', locale), tone: 'good' }, toast: text('连接成功', 'Connected', locale) };
      },
     };
    },
    disconnect: async (scope, event) => {
     const locale = event?.locale;
     if (typeof helpers.disconnectAccount !== 'function') return { toast: text('当前版本不支持原生断开', 'Native disconnect is unavailable', locale) };
     try {
      const outcome = await helpers.disconnectAccount(helpers.paths());
      if (outcome.status !== 200) return { toast: text('断开失败，请稍后重试', 'Disconnect failed; try again', locale) };
      selectedRange = 1;
      pricingPage = 0;
      const data = await readLocal(locale);
      return { patch: { ...data, notice: text('已断开账户', 'Disconnected', locale), tone: 'info' }, toast: text('已断开账户', 'Disconnected', locale) };
     } catch {
      return { toast: text('断开失败，请稍后重试', 'Disconnect failed; try again', locale) };
     }
    },
    redeem: (scope, event) => {
     const locale = event?.locale;
     const code = formValue(event, ['redeemCode', 'data.redeemCode', 'key', 'code']);
     if (code === '') return { toast: text('请输入兑换码', 'Enter a redemption code', locale) };
     if (typeof helpers.redeemAccount !== 'function') return { toast: text('当前版本不支持原生兑换', 'Native redeem is unavailable', locale) };
     return {
      pending: { label: text('正在兑换', 'Redeeming', locale), timeoutMs: 60_000 },
      result: async (signal) => {
       const paths = helpers.paths();
       let outcome;
       try { outcome = await helpers.redeemAccount(paths, code, { signal }); }
       catch (error) {
        if (signal?.aborted) return { toast: text('已取消', 'Cancelled', locale) };
        const data = await readLocal(locale);
        return { patch: { ...data, notice: text('兑换失败，请稍后重试', 'Redemption failed; try again', locale), tone: 'bad' } };
       }
       if (outcome.status !== 200) {
        const data = await readLocal(locale);
        return { patch: { ...data, notice: redact(outcome.body?.message ?? text('兑换失败', 'Redemption failed', locale), code).slice(0, 300), tone: 'bad' } };
       }
       let data;
       try { data = await loadFresh(locale, selectedRange, signal, true); }
       catch (error) {
        data = await readLocal(locale);
        data.notice = text('兑换成功，但余额刷新失败；可点刷新重试', 'Redeemed, but balance refresh failed; refresh to retry', locale);
        data.tone = 'warn';
       }
       const message = redact(outcome.body?.message ?? text('兑换成功', 'Redeemed', locale), code);
       return { patch: { ...data, notice: message, tone: 'good' }, toast: text('兑换成功', 'Redeemed', locale) };
      },
     };
    },
    'pricing-page': async (scope, event) => {
     const delta = event?.value?.delta;
     if (delta !== -1 && delta !== 1) return { toast: text('无效页码', 'Invalid page', event?.locale) };
     pricingPage = Math.max(0, pricingPage + delta);
     const data = await readLocal(event?.locale);
     pricingPage = data.pricing.page;
     return { patch: { pricing: data.pricing } };
    },
   },
  });
  ctx.dshGo.settings((scope, emit, caps) => {
   let active = true;
   readLocal(caps?.locale, false).then((data) => {
    if (active) emit({ [NATIVE_SETTING_ID]: { subtitle: data.configured ? text('已连接', 'Connected', caps?.locale) : text('未连接', 'Not connected', caps?.locale) } });
   }).catch(() => {});
   return () => { active = false; };
  });
 });
}
