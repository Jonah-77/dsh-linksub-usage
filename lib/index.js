/**
 * dsh-linksub-usage —— 宿主半（host half）。
 *
 * ## 这个插件做什么
 *
 * linksub.fun 是 **New API** 面板（响应头 `x-new-api-version: v1.0.0-rc.46`），
 * 但这一版前端改过鉴权，**不是**老 one-api 那套「登录完直接带 cookie」。
 * 所有流程都用真实账号验证过，下面每一条都是实测结论，不是猜的。
 *
 * ## 鉴权：只用「系统访问令牌」（2026-11-13 起，**没有**密码登录）
 *
 * ```
 * credentials.json  →  {"accessToken": "<系统访问令牌>"}
 * 所有接口：Authorization: Bearer <系统访问令牌>
 *      ✅ 实测 /api/user/self、/api/data/self、/api/token/、/api/user/topup/self 全部 200
 * ```
 *
 * ⚠️ **为什么砍掉密码登录**（2026-11-13 实测）：站点 `/api/status` 出现
 *    `turnstile_check:true` + `bot_protection_provider:"aliyun"`，登录接口（`/api/user/` 下的 `login`）
 *    一律回 `{success:false, message:"Human verification is required"}`，
 *    **连账号密码都不校验**。人机验证是浏览器里跑阿里云 JS 过的，脚本永远过不去 ——
 *    「账号密码 + 自动重登」这条路在服务端就已经死了，代码里留着只会让人以为还有退路。
 *
 * 系统访问令牌（控制台 → 个人设置 → 系统访问令牌）**不会过期**，也不占站点的登录
 * 会话额度（`AUTH_SESSION_LIMIT`）。所以本插件现在一次登录请求都不发：不重登、
 * 不续期、不做并发重登合并、也没有登录节流。
 *
 * ## 数据接口（实测形态）
 *
 * | 接口 | 形态 | 注意 |
 * |---|---|---|
 * | `GET /api/user/self` | `{success, data:{quota, used_quota, request_count, …}}` | 扁平对象 |
 * | `GET /api/data/self?start_timestamp=&end_timestamp=` | `{success, data:[…]}` | **不带时间参数一律返回空数组** |
 * | `GET /api/log/self?p=&page_size=` | `{success, data:{page, page_size, total, items}}` | 分页字段在 `data` 里 |
 * | `GET /api/token/?p=&page_size=` | 同上 | **尾部斜杠不能少**，`/api/token` 会 404 |
 * | `GET /api/user/topup/self?p=&page_size=` | 同上 | 没充过值时 `total:0` |
 * | `GET /api/status` | `{data:{quota_per_unit, price, display_in_currency, …}}` | 无需登录 |
 * | `GET /api/pricing` | `{success, data:[…], group_ratio:{分组名:倍率}, usable_group:{…}}` | **倍率在顶层，不在 `data` 里** |
 *
 * ⚠️ **坑三：`/api/data/self` 不带时间参数返回空数组**（不是全量）。必须给
 *     `start_timestamp` / `end_timestamp`（秒级）。
 *
 * ⚠️ **坑四：`/api/token` 少了尾部斜杠就是 404**，`/api/token/` 才对。
 *
 * ## 金额换算（实测确认，不猜）
 *
 * `/api/status` 明确给出 `quota_per_unit: 500000`、`display_in_currency: true`、
 * `price: 7.3`。所以：
 *   - `quota / quota_per_unit` = 美元
 *   - 面板按 `price` 把美元折成人民币显示（本站 ¥7.3 / $1）
 * 本插件**每次抓取都读一次 `/api/status` 拿真实倍率**，读不到才回落到 500000 / 7.3，
 * 并在数据里带上 `quotaSource` 让界面说明来源。
 *
 * ## 分组计费倍率（2026-11-17 加）
 *
 * 「分组倍率」和上面的「额度换算倍率」是两回事，别混：
 *   - `quota_per_unit` = 500000 quota/$ —— 只是把内部的 quota 整数折成美元；
 *   - `group_ratio` = `{"破甲分组":0.2, …}` —— 该分组调用模型时按官方价乘几。
 *
 * 站点把分组倍率放在 **`GET /api/pricing` 的响应顶层** `group_ratio`（**不在** `data` 里，
 * `data` 是逐模型的价格表），同层还有 `usable_group`（分组备注，如「缓存优化测试」）。
 * 实测该站 14 个分组，`default` 没列在 `group_ratio` 里 —— 按 New API 规则默认组就是 ×1。
 * 这个接口无需登录，但要带系统访问令牌（`requireAuth:false` 的是价格页，接口仍按鉴权走）。
 *
 * 拿不到就**回落上次成功的快照**（`last-good.json` 里一并存了），绝不拿手工常量去猜 ——
 * 站点改价很频繁（公告里 10-27 国模全线涨价、11-15 GPT 福利组 0.07），写死的数字
 * 第二天就会变成错的。界面会标明来源 / 未取到。
 *
 * ## 已知的数据特性（不是 bug，界面要说明）
 *
 * - **令牌 `remain_quota` 可能是负数**：`unlimited_quota: true` 的令牌不扣额度，
 *   站点记的是「已用多少」，所以 remain 会一路变负。界面对无限令牌只显示已用。
 * - **令牌 `status`：1 = 启用，2 = 禁用**（实测 3 个令牌里 2 个是 2）。
 * - **`/api/log/self` 的 `type` 目前只见到 `2`**（消费）。`1 = 充值` 按 New API 惯例保留。
 * - **`quota` 是剩余、`used_quota` 是历史已用**，两者不重叠，所以「总额 = 两者之和」。
 *
 * ## 凭据怎么存
 *
 * `$DSH_HOME/linksub-usage/credentials.json`，权限 0600，只在本机，用于自动重登。
 * 界面有一键清除。**绝不回传密码**：状态接口只回显账号前 2 位。
 *
 * ## 安全：新旧路由鉴权均 fail-closed
 *
 * 路由挂在 `/api/dsh-linksub/...`，先要求引擎 `auth: 'required'`。新版有 peer 时
 * 必须 owner；旧桌面缺 peer 时才回退到 legacy `connection.requestRejection`，
 * connection 缺失或鉴权抛错均 fail-closed。
 * 上游 Bearer 令牌只允许发往固定的 HTTPS 站点 origin。
 *
 * @module dsh-linksub-usage
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { registerNativeLinksub } from './native.js';
import { SnapshotCommitUncertainError } from './snapshot-error.js';

export const name = 'dsh-linksub-usage';

/** Web 与 dshGo 分别通过独立子 fiber 挂载，任一界面缺失都不阻塞另一界面。 */
export const inject = [];

/** 接口前缀。客户端半的 `BASE` 必须与之一致。 */
const ROUTE_PREFIX = '/api/dsh-linksub';

/**
 * 站点候选地址。
 *
 * 只保留固定的 HTTPS origin。不存在 HTTP 回退，也不跟随重定向，避免 Bearer
 * 令牌被送到预期外的主机。
 */
const SITE_CANDIDATES = [
	'https://linksub.fun',
	'https://api.linksub.fun',
];
const EXPECTED_SITE_ORIGINS = new Set(SITE_CANDIDATES);

/** 默认站点（用于 Origin / Referer 头；回退链命中后会换成实际用的那个）。 */
const DEFAULT_SITE = SITE_CANDIDATES[0];

/** `/api/status` 读不到时的兜底倍率（实测本站就是 500000）。 */
const FALLBACK_QUOTA_PER_UNIT = 500000;

/** `/api/status` 读不到时的兜底汇率（实测本站 7.3）。 */
const FALLBACK_PRICE_RATIO = 7.3;

/**
 * 上游超时。实测正常几百毫秒。
 *
 * ⚠️ 2026-10-30 由 15s 放宽到 25s：diag.log 抓到一次上游抽风，15s 硬超时直接让
 *    整个 `/data` 报 500（`请求 登录接口超时（15000ms）`），而紧接着重试的那次
 *    请求本身要 10.8s 才回 —— 15s 太贴边，稍微抖一下就被误判成「上游真挂了」。
 */
const UPSTREAM_TIMEOUT_MS = 25000;

/** 数据缓存时长：避免连点刷新把上游打成限流。 */
const CACHE_TTL_MS = 60 * 1000;

/**
 * **永远按这么多天拉一次**，不按用户当前选的天数拉。
 *
 * ⚠️ 为什么：界面上 1 天 / 7 天 / 30 天三档，`/api/data/self` 的请求是**一样的**
 *    （都只要 start_timestamp 起，1 天和 7 天拿到的数据本身就是 30 天的子集），
 *    差别只在本地聚合粒度。缓存 key 里带天数的话，切一次档就整轮重拉，
 *    白白多打 4 个上游接口。所以固定按 30 天拉一次、缓存不跟天数挂钩：
 *    首屏拉一遍，之后切档全部命中缓存、本地重算。
 */
const FETCH_DAYS = 30;

/** `/api/data/self` 单次查询的最大时间跨度（上游超过 7 天会直接拒绝）。 */
const MAX_QUOTA_RANGE_SECONDS = 7 * 24 * 60 * 60;

/** 调用记录 / 令牌各拉多少条。够看趋势，又不至于把响应撑大。 */
const TOKEN_PAGE_SIZE = 100;

/** 仅供服务端重算时间范围的最小化用量行；不可枚举，不会进入 JSON/快照。 */
const USAGE_ROWS = Symbol('usageRows');

// ─────────────────────────────── 凭据与路径 ───────────────────────────────

/** 凭据文件与缓存文件的落点。`DSH_HOME` 缺失时插件不注册（注册了也存不了）。 */
function paths() {
	// 引擎不保证给插件注入 DSH_HOME（Windows 桌面版实测未注入），缺了就回落到 ~/.dsh。
	const home = process.env.DSH_HOME ?? path.join(homedir(), '.dsh');
	if (!home) return undefined;
	const dir = path.join(home, 'linksub-usage');
	return {
		dir,
		credentials: path.join(dir, 'credentials.json'),
		cache: path.join(dir, 'last-good.json'),
		/** 诊断日志：宿主半 + 前端上报的耗时/失败都写这里（`diag.log`）。 */
		diag: path.join(dir, 'diag.log'),
	};
}

// ─────────────────────────────── 诊断日志 ───────────────────────────────

/** 内存里保留的最近行数（`GET /diag` 直接读它）。 */
const DIAG_MEM_MAX = 500;
/** 落盘上限：超了整份丢掉重来。这个文件只需要「最后几百行」，历史没有价值。 */
const DIAG_FILE_MAX = 512 * 1024;
const diagLines = [];

/** Optional native diagnostics feed; never exposes the log file path. */
function readDiagnostics(_paths, { limit = 12 } = {}) {
	const count = Math.min(DIAG_MEM_MAX, Math.max(1, Math.trunc(Number(limit)) || 12));
	return diagLines.slice(-count);
}

/** `HH:mm:ss.SSS`（本地时区）。诊断日志的时间戳够分辨先后就行。 */
function diagStamp() {
	const d = new Date();
	const pad = (v, n = 2) => String(v).padStart(n, '0');
	return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/**
 * 记一条诊断日志：进内存环形缓冲，并异步追加到 `diag.log`。
 *
 * ⚠️ **绝不 await、绝不抛出**：这是观测代码，慢或失败都不许影响真实请求。
 * @param scope - 来源标签（`web` / `data` / `error` …）。
 * @param message - 一行内容（**不要把密码/令牌写进来**）。
 */
function diag(scope, message) {
	const line = `${diagStamp()} [${scope}] ${message}`;
	diagLines.push(line);
	if (diagLines.length > DIAG_MEM_MAX) diagLines.splice(0, diagLines.length - DIAG_MEM_MAX);
	const p = paths();
	if (p === undefined) return;
	(async () => {
		try {
			const st = await fsp.stat(p.diag);
			if (st.size > DIAG_FILE_MAX) await fsp.rm(p.diag, { force: true });
		} catch {
			// 文件还不存在：正常，接着写就行。
		}
		await fsp.appendFile(p.diag, `${new Date().toISOString()} ${line}\n`);
	})().catch(() => {});
}

/**
 * 同步读凭据；不存在或坏了都返回 undefined（当成「没登录」）。
 *
 * @param p - {@link paths} 的返回值。**这里要用 `p.credentials`**：
 *   早期版本误把整个对象当路径传给 `readFileSync`，结果是「已登录却提示未配置」。
 * @returns `{accessToken}`，没有则 undefined（**只有令牌模式**）。
 *
 * ⚠️ 账号密码已彻底删掉（2026-11-13，见文件头）：站点给登录接口挂了
 *    人机验证，脚本登录必被拦。老文件里残留的 `username` / `password` **直接忽略**。
 */
function readCredentials(p) {
	try {
		const raw = JSON.parse(fs.readFileSync(p.credentials, 'utf8'));
		const accessToken = typeof raw?.accessToken === 'string' ? raw.accessToken.trim() : '';
		if (accessToken === '') return undefined;
		return { accessToken };
	} catch {
		return undefined;
	}
}

/** 0600 落盘凭据。目录不存在就建。 */
async function writeCredentials(p, credentials) {
	await fsp.mkdir(p.dir, { recursive: true, mode: 0o700 });
	const tmp = `${p.credentials}.tmp`;
	await fsp.writeFile(tmp, JSON.stringify(credentials, null, 2), { mode: 0o600 });
	await fsp.rename(tmp, p.credentials);
	await fsp.chmod(p.credentials, 0o600).catch(() => {});
}

/** 删掉凭据与快照；两项都尝试，失败不能静默忽略。 */
async function deleteCredentials(p) {
	const errors = [];
	for (const file of [p.credentials, p.cache]) {
		try {
			await fsp.rm(file, { force: true });
		} catch (error) {
			errors.push(error);
		}
	}
	if (errors.length === 1) throw errors[0];
	if (errors.length > 1) throw new AggregateError(errors, '无法删除凭据或快照');
}

// ─────────────────────────────── 站点探测 ───────────────────────────────

/**
 * 记住「上次实际通的站点」，下次优先试它 —— 省掉每轮的探测往返。
 * 只是一个提示：探测失败会重新走整条回退链。
 */
let preferredSite = undefined;

function requestSignal(timeoutMs, signal) {
	return signal === undefined
		? AbortSignal.timeout(timeoutMs)
		: AbortSignal.any([AbortSignal.timeout(timeoutMs), signal]);
}

function throwIfAborted(signal) {
	if (signal?.aborted) throw signal.reason ?? new Error('Aborted');
}

/**
 * 探测可用站点：按回退链顺序试 `GET /api/status`（无需登录，最快能判定通不通），
 * 第一个返回 200 且是 JSON 的就用它。
 *
 * @returns 可用站点地址；全都不通时回落到 {@link DEFAULT_SITE}（让上层报明确的网络错误，
 *   而不是一个「找不到站点」的模糊错误）。
 */
async function resolveSite(signal) {
	const order = preferredSite === undefined ? SITE_CANDIDATES : [preferredSite, ...SITE_CANDIDATES.filter((s) => s !== preferredSite)];
	for (const site of order) {
		try {
			const origin = expectedSiteOrigin(site);
			const res = await fetch(origin + '/api/status', {
				method: 'GET',
				headers: { accept: 'application/json' },
				signal: requestSignal(8000, signal),
				redirect: 'manual',
			});
			// 只接受 200 JSON；3xx 不跟随，也不把重定向目标加入白名单。
			if (res.status === 200) {
				const text = await res.text();
				JSON.parse(text);
				preferredSite = origin;
				return origin;
			}
		} catch (error) {
			if (signal?.aborted) throw error;
			// 这个域名不通，试下一个。
		}
	}
	return DEFAULT_SITE;
}

// ─────────────────────────────── 上游会话 ───────────────────────────────

/** 上游错误：带 HTTP 状态与 `kind`，让界面能说清是「令牌无效」还是「站点挂了」。 */
class UpstreamError extends Error {
	constructor(message, status = 0, kind = 'upstream') {
		super(message);
		this.name = 'UpstreamError';
		this.status = status;
		this.kind = kind;
	}
}

/** 只接受编译进代码的 HTTPS origin，拒绝其他协议、主机、端口和路径。 */
function expectedSiteOrigin(site) {
	let url;
	try {
		url = new URL(String(site));
	} catch {
		throw new UpstreamError('上游站点地址不合法', 0, 'upstream');
	}
	if (
		url.protocol !== 'https:' ||
		url.port !== '' ||
		!EXPECTED_SITE_ORIGINS.has(url.origin) ||
		url.pathname !== '/' ||
		url.search !== '' ||
		url.hash !== '' ||
		url.username !== '' ||
		url.password !== ''
	) {
		throw new UpstreamError('上游站点不在 HTTPS 白名单中', 0, 'upstream');
	}
	return url.origin;
}

/**
 * 把「校验系统访问令牌」失败的**上游原文**翻成人话。
 *
 * 校验令牌就是一次普通的 `GET /api/user/self`：401 = 令牌不对或已被重置；
 * 200 但 `success:false` = 站点在闹别的脾气，原文照抄比瞎猜强。
 *
 * @param status - HTTP 状态码。
 * @param json - 上游响应体（可能 undefined）。
 * @returns 给用户看的一句话（不含「连接失败：」前缀，那个由调用方加）。
 */
function describeTokenFailure(status, json) {
	const code = String(json?.code ?? '');
	const raw = String(json?.message ?? json?.message_key ?? '');
	if (status === 401 || code === 'AUTH_UNAUTHORIZED' || /unauthori[sz]ed|invalid access token|未登录/i.test(raw)) {
		return '系统访问令牌无效：请到 linksub.fun「控制台 → 个人设置 → 系统访问令牌」重新生成，注意整串复制、别带多余空格';
	}
	if (/human verification|turnstile|captcha/i.test(raw)) {
		return '站点要求人机验证（校验令牌不该走到这里）。刷新页面重试；若持续出现，说明站点又改了鉴权，需要重新适配插件';
	}
	if (raw !== '') return raw;
	return `HTTP ${status}`;
}

/**
 * 一个上游会话：拿着**系统访问令牌**直接调接口。
 *
 * 没有登录、没有续期、没有并发重登合并、没有 cookie 那一套 —— 令牌模式下
 * 这些东西不存在，就不该留代码。`collectAll` 一次性创建一个实例并发跑 4 个接口。
 */
class Upstream {
	/**
	 * @param accessToken - 站点「系统访问令牌」（控制台 → 个人设置）。
	 * @param site - 实际使用的站点地址（来自回退链探测结果）。
	 */
	constructor(accessToken, site, signal) {
		if (typeof accessToken !== 'string' || accessToken === '') {
			throw new UpstreamError('没有可用的系统访问令牌', 0, 'no-credentials');
		}
		this.accessToken = accessToken;
		this.signal = signal;
		/** 本次会话实际使用的站点地址（来自回退链探测结果，或上次成功记住的）。 */
		this.site = expectedSiteOrigin(site ?? DEFAULT_SITE);
	}

	/**
	 * 带超时的 GET。**`redirect: 'manual'`**：面板若把异常请求 302 到中间页，
	 * 自动跟随会拿到一页 HTML 当 JSON 解析，错误信息就完全失去意义。
	 *
	 * 超时**自动重试一次**：GET 幂等，而超时是上游抽风的典型表现
	 * （实测正常 0.4s、抖动时 >10s），一次抖动不该让整页报 500。
	 *
	 * @param route - 以 `/` 开头的路径（可带查询串）。
	 * @param attempt - 内部用：这是第几次尝试（`1` = 首次）。**调用方不要传**。
	 * @returns `{status, json}`。
	 */
	async request(route, attempt = 1) {
		try {
			const site = expectedSiteOrigin(this.site);
			const res = await fetch(site + route, {
				method: 'GET',
				headers: {
					accept: 'application/json',
					origin: site,
					referer: `${site}/`,
					authorization: `Bearer ${this.accessToken}`,
				},
				signal: requestSignal(UPSTREAM_TIMEOUT_MS, this.signal),
				redirect: 'manual',
			});
			const text = await res.text();
			let json;
			try {
				json = text === '' ? undefined : JSON.parse(text);
			} catch {
				throw new UpstreamError(`上游返回的不是 JSON（HTTP ${res.status}），可能被中间页拦截`, res.status);
			}
			return { status: res.status, json };
		} catch (error) {
			if (error instanceof UpstreamError) throw error;
			if (this.signal?.aborted) throw error;
			if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
				if (attempt < 2) return this.request(route, attempt + 1);
				const timeout = new UpstreamError(`请求 ${route} 超时（${UPSTREAM_TIMEOUT_MS}ms）`, 0);
				timeout.timeout = true;
				throw timeout;
			}
			throw new UpstreamError(`请求 ${route} 失败：${String(error?.message ?? error)}`, 0);
		}
	}

	/**
	 * 带鉴权的 GET，解析出上游的 `data` 字段。
	 *
	 * 令牌不对就直接报一句能行动的话，**不重试**：系统访问令牌被作废只有一种解法
	 * —— 去站点重新生成。多打几次上游毫无意义，也躲不掉人机验证。
	 *
	 * @param route - 形如 `/api/user/self`。
	 * @returns 上游的 `data` 字段。
	 */
	async get(route) {
		const attempt = await this.request(route);
		if (isSessionExpired(attempt)) {
			throw new UpstreamError(
				'系统访问令牌已失效（站点可能重置过）：请到 linksub.fun「控制台 → 个人设置 → 系统访问令牌」重新生成，替换凭据文件里的 accessToken 后重启 App',
				attempt.status,
				'login',
			);
		}
		const json = attempt.json;
		if (json?.success === false) {
			throw new UpstreamError(`${route} 返回失败：${json?.message ?? json?.message_key ?? 'unknown'}`, attempt.status);
		}
		return json?.data;
	}

	/**
	 * 带鉴权的 POST，返回解析后的 JSON（**不取 data**，因为兑换码接口的提示在顶层）。
	 *
	 * 兑换码这类写操作**不重试**（POST 非幂等，重试可能重复兑换或触发风控）。
	 * 会话过期同样直接报「去重新生成令牌」。
	 *
	 * @param route - 形如 `/api/user/topup`。
	 * @param body - JSON 请求体。
	 * @returns 上游 JSON。
	 */
	async post(route, body) {
		const site = expectedSiteOrigin(this.site);
		let res;
		try {
			res = await fetch(site + route, {
				method: 'POST',
				headers: {
					accept: 'application/json',
					'content-type': 'application/json',
					origin: site,
					referer: `${site}/`,
					authorization: `Bearer ${this.accessToken}`,
				},
				body: JSON.stringify(body ?? {}),
				signal: requestSignal(UPSTREAM_TIMEOUT_MS, this.signal),
				redirect: 'manual',
			});
		} catch (error) {
			if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
				throw new UpstreamError(`请求 ${route} 超时（${UPSTREAM_TIMEOUT_MS}ms）`, 0);
			}
			throw new UpstreamError(`请求 ${route} 失败：${String(error?.message ?? error)}`, 0);
		}
		const text = await res.text();
		let json;
		try {
			json = text === '' ? undefined : JSON.parse(text);
		} catch {
			throw new UpstreamError(`上游返回的不是 JSON（HTTP ${res.status}），可能被中间页拦截`, res.status);
		}
		if (isSessionExpired({ status: res.status, json })) {
			throw new UpstreamError(
				'系统访问令牌已失效：请到 linksub.fun「控制台 → 个人设置 → 系统访问令牌」重新生成',
				res.status,
				'login',
			);
		}
		return { status: res.status, json };
	}

	/**
	 * 分页列表接口。
	 *
	 * 实测形态是 `{success:true, data:{page, page_size, total, items:[…]}}`，
	 * 但也见过 `data` 直接是数组的版本，两种都认。
	 *
	 * @param route - 形如 `/api/token/`。
	 * @param options - `{p, pageSize}`。
	 * @returns `{items, total}`。
	 */
	async list(route, { p = 1, pageSize = 100 } = {}) {
		const sep = route.includes('?') ? '&' : '?';
		const data = await this.get(`${route}${sep}p=${p}&page_size=${pageSize}`);
		if (Array.isArray(data)) return { items: data, total: data.length };
		const items = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
		const total = Number.isFinite(data?.total) ? data.total : items.length;
		return { items, total };
	}
}


/**
 * 这个响应是不是「会话过期」？
 *
 * 两种表现都认：
 *  - `401`（实测就是这种，body 为 `{code:"AUTH_UNAUTHORIZED", message:"Unauthorized, invalid access token"}`）
 *  - `200` + `success:false` + 消息里带 Unauthorized / 未登录 / access token
 *
 * @param attempt - `{status, json}`。
 * @returns 需要重登时 true。
 */
function isSessionExpired(attempt) {
	if (attempt.status === 401) return true;
	if (attempt.json?.success !== false) return false;
	const text = String(attempt.json?.message ?? attempt.json?.message_key ?? attempt.json?.code ?? '');
	return /未登录|Unauthorized|access token|invalid token/i.test(text);
}

// ─────────────────────────────── 数据整形 ───────────────────────────────

/**
 * 把若干按天（或按小时）的行**合并成一行**。
 *
 * 「今日消耗」要跨多个小时格相加，1 天粒度下 24 个格子都得算进去，
 * 所以不能像以前那样「按日期的键 find 一行」——那在小时粒度下永远找不到。
 *
 * @param rows - `{day, quota, usd, count, tokens}` 数组。
 * @returns 合并后的单行；空数组时返回全 0 的一行（`day` 为空串）。
 */
function sumRows(rows) {
	const out = { day: rows[0]?.day ?? '', quota: 0, usd: 0, count: 0, tokens: 0 };
	for (const row of rows) {
		out.quota += Number(row?.quota) || 0;
		out.usd += Number(row?.usd) || 0;
		out.count += Number(row?.count) || 0;
		out.tokens += Number(row?.tokens) || 0;
	}
	return out;
}

/** quota 整数 → 美元。倍率由 `/api/status` 实测得到，不写死。 */
function toUsd(quota, quotaPerUnit) {
	const n = Number(quota);
	if (!Number.isFinite(n)) return 0;
	return n / quotaPerUnit;
}

/** 本地时区的 `YYYY-MM-DD`。**不能用 toISOString** —— 那是 UTC，会把凌晨的用量算到前一天。 */
function localDay(epochSeconds) {
	const d = new Date(epochSeconds * 1000);
	const pad = (v) => String(v).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 本地时区的 `HH:00` 桶键，例如 `10-25 09:00`。按小时看时用这个。 */
function localHourKey(epochSeconds) {
	const d = new Date(epochSeconds * 1000);
	const pad = (v) => String(v).padStart(2, '0');
	return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:00`;
}

/**
 * 时间点 → 它所属的「锚点」：整点或 12 小时格（00:00 / 12:00）。
 *
 * 用**时间戳取整**而不是把字符串贴起来，跨天算才不会错。
 *
 * @param epochSeconds - 任意时间点。
 * @param stepHours - 1 = 按整点，12 = 按 12 小时格。
 * @returns 锚点的 epoch 秒（整除，一定落在格子的起点上）。
 */
function anchorEpoch(epochSeconds, stepHours) {
	const step = stepHours * 3600;
	// 12 小时格必须对齐本地 0 点，用本地日期算出当天 0 点再加整格偏移。
	const d = new Date(epochSeconds * 1000);
	d.setHours(0, 0, 0, 0);
	const dayStart = Math.floor(d.getTime() / 1000);
	const offset = Math.max(0, epochSeconds - dayStart);
	return dayStart + Math.floor(offset / step) * step;
}

/** 锚点 → 桶键：`MM-DD HH:00`。 */
function anchorKey(epochSeconds) {
	return localHourKey(epochSeconds);
}

/**
 * 补齐最近 24 个小时桶（含当前这一小时），**没有用量的小时也留 0**。
 *
 * 上游只返回「有用量的小时」，所以 1 天的图以前只有 18 根柱子 —— 空白的那几个小时
 * 直接消失了，看的人会以为图被截断。这里按本地整点生成 24 个桶，缺的补 0。
 *
 * @param rows - 已经按小时聚合好的数组（`{day:'MM-DD HH:00', …}`）。
 * @param nowSeconds - 当前时间（epoch 秒），测试时可注入。
 * @returns 24 项的数组，从「23 小时前」到「当前小时」。
 */
function fillHourBuckets(rows, nowSeconds = Math.floor(Date.now() / 1000)) {
	const byKey = new Map(rows.map((r) => [r.day, r]));
	const base = new Date(nowSeconds * 1000);
	base.setMinutes(0, 0, 0);
	const out = [];
	for (let i = 23; i >= 0; i -= 1) {
		const at = Math.floor(base.getTime() / 1000) - i * 3600;
		const key = localHourKey(at);
		out.push(byKey.get(key) ?? { day: key, quota: 0, usd: 0, count: 0, tokens: 0, models: [] });
	}
	return out;
}

/**
 * 补齐 7 天窗口的 **12 小时格**（当前格 + 往前 13 个 = 14 格）。
 *
 * 7 天 = 168 小时，按小时画就是 168 根柱子，手机上根本数不清；
 * 按天画又只有 7 根，看不出「白天还是半夜在烧钱」。12 小时格两头都兼顾：
 * 14 根柱子，横轴是 `10-19 12:00 / 10-20 00:00 / …`。
 *
 * @param rows - 已经按 12 小时聚合好的数组。
 * @param nowSeconds - 当前时间（epoch 秒）。
 * @returns 14 项数组，按时间正序。
 */
function fillHalfDayBuckets(rows, nowSeconds = Math.floor(Date.now() / 1000)) {
	const byKey = new Map(rows.map((r) => [r.day, r]));
	const current = anchorEpoch(nowSeconds, 12);
	const out = [];
	for (let i = 13; i >= 0; i -= 1) {
		const key = anchorKey(current - i * 12 * 3600);
		out.push(byKey.get(key) ?? { day: key, quota: 0, usd: 0, count: 0, tokens: 0, models: [] });
	}
	return out;
}

/** 最近 N 天的起点（本地 0 点，epoch 秒）。 */
function daysAgoEpoch(days) {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	d.setDate(d.getDate() - (days - 1));
	return Math.floor(d.getTime() / 1000);
}

/**
 * 把 `/api/data/self` 的原始数组整形成：按天曲线 + 按模型聚合 + 总计。
 *
 * 实测每一项：
 * `{id:0, user_id, username, model_name, created_at:秒, use_group, token_id,
 *   token_used, count, quota, cache_read_tokens, cache_creation_tokens}`
 *
 * @param raw - 上游数组。
 * @param quotaPerUnit - 换算倍率。
 * @param bucket - `'hour'` / `'half'`（12 小时格）/ `'day'`：`days` 数组的聚合粒度。
 *   短范围（≤2 天）时按天只有一两根柱子，看不出形态，所以短的按小时。
 * @returns 整形后的对象。
 */
function shapeQuotaData(raw, quotaPerUnit, bucket = 'day') {
	/** 1 = 整点，12 = 12 小时格，0 = 按天。 */
	const stepHours = bucket === 'hour' ? 1 : bucket === 'half' ? 12 : 0;
	const rows = Array.isArray(raw) ? raw : [];
	const byDay = new Map();
	const byModel = new Map();
	let totalQuota = 0;
	let totalCount = 0;
	let totalTokens = 0;

	for (const row of rows) {
		if (row === null || typeof row !== 'object') continue;
		const quota = Number(row.quota) || 0;
		const count = Number(row.count) || 0;
		const tokens = Number(row.token_used) || 0;
		const model = String(row.model_name ?? row.model ?? '未知');
		const created = Number(row.created_at);
		const at = Number.isFinite(created) && created > 0 ? created : Math.floor(Date.now() / 1000);
		const day = stepHours > 0 ? anchorKey(anchorEpoch(at, stepHours)) : localDay(at);

		totalQuota += quota;
		totalCount += count;
		totalTokens += tokens;

		const dayRow = byDay.get(day) ?? { day, quota: 0, count: 0, tokens: 0, models: new Map() };
		dayRow.quota += quota;
		dayRow.count += count;
		dayRow.tokens += tokens;
		dayRow.models.set(model, (dayRow.models.get(model) ?? 0) + quota);
		byDay.set(day, dayRow);

		byModel.set(model, (byModel.get(model) ?? 0) + quota);
	}

	const days = [...byDay.values()]
		.sort((a, b) => (a.day < b.day ? -1 : 1))
		.map((d) => ({
			day: d.day,
			quota: d.quota,
			usd: toUsd(d.quota, quotaPerUnit),
			count: d.count,
			tokens: d.tokens,
			models: [...d.models.entries()]
				.map(([model, quota]) => ({ model, quota, usd: toUsd(quota, quotaPerUnit) }))
				.sort((a, b) => b.quota - a.quota),
		}));

	const models = [...byModel.entries()]
		.map(([model, quota]) => ({ model, quota, usd: toUsd(quota, quotaPerUnit) }))
		.sort((a, b) => b.quota - a.quota);

	return { days, models, totalQuota, totalUsd: toUsd(totalQuota, quotaPerUnit), totalCount, totalTokens };
}

/** 只保留重算用量所需字段，用户名、令牌 ID 和上游扩展字段一律丢弃。 */
function minimizeUsageRows(raw) {
	if (!Array.isArray(raw)) return [];
	return raw
		.filter((row) => row !== null && typeof row === 'object')
		.map((row) => ({
			created_at: Number(row.created_at) || 0,
			quota: Number(row.quota) || 0,
			count: Number(row.count) || 0,
			token_used: Number(row.token_used) || 0,
			model_name: String(row.model_name ?? row.model ?? '未知'),
		}));
}

/**
 * 用户对象 → 界面要的字段。
 *
 * 实测 25 个字段，有用的就这些。`setting` / `sidebar_modules` / `permissions`
 * 是前端 UI 状态，与用量无关，**不回传**（别浪费带宽）。
 *
 * @param user - 上游 `data`。
 * @param quotaPerUnit - 换算倍率。
 * @param priceRatio - 美元面值 → 面板显示单位的乘数（USD 站恒为 1，见 displayMoneyOf）。
 */
function shapeUser(user, quotaPerUnit, priceRatio) {
	if (user === null || typeof user !== 'object') return undefined;
	const remaining = Number(user.quota) || 0;
	const used = Number(user.used_quota) || 0;
	const affQuota = Number(user.aff_quota) || 0;
	const affHistory = Number(user.aff_history_quota) || 0;
	const remainingUsd = toUsd(remaining, quotaPerUnit);
	return {
		id: Number(user.id) || 0,
		displayName: String(user.display_name ?? user.username ?? ''),
		username: String(user.username ?? ''),
		email: String(user.email ?? ''),
		group: String(user.group ?? ''),
		role: Number(user.role) || 0,
		/** 1 = 正常（实测）。其它值按异常显示。 */
		status: Number(user.status) || 0,
		hasPassword: user.has_password === true,
		remainingQuota: remaining,
		remainingUsd,
		/** 面板显示单位的余额（本站 quota_display_type=USD，所以就等于 remainingUsd）。 */
		remainingCny: remainingUsd * priceRatio,
		usedQuota: used,
		usedUsd: toUsd(used, quotaPerUnit),
		usedCny: toUsd(used, quotaPerUnit) * priceRatio,
		/** 余额 + 已用：`quota` 是**剩余**，`used_quota` 是**历史已用**，两者不重叠。 */
		totalQuota: remaining + used,
		totalUsd: toUsd(remaining + used, quotaPerUnit),
		requestCount: Number(user.request_count) || 0,
		affQuota,
		affUsd: toUsd(affQuota, quotaPerUnit),
		affHistoryQuota: affHistory,
		affHistoryUsd: toUsd(affHistory, quotaPerUnit),
		affCount: Number(user.aff_count) || 0,
		affCode: String(user.aff_code ?? ''),
		inviterId: Number(user.inviter_id) || 0,
	};
}

/**
 * 令牌（API key）→ 界面要的字段。**不回传 `key` 明文**：那列一泄露就是别人能用你的额度。
 *
 * 实测：
 *  - `unlimited_quota: true` 时 `remain_quota` 会是**负数**（站点记的是已用量），
 *    所以无限令牌**不显示「剩余」**，只显示「已用」。
 *  - `status`：1 = 启用，2 = 禁用。
 *
 * @param row - 上游一条令牌。
 * @param quotaPerUnit - 换算倍率。
 */
function shapeToken(row, quotaPerUnit) {
	if (row === null || typeof row !== 'object') return undefined;
	const used = Number(row.used_quota) || 0;
	const remain = Number(row.remain_quota) || 0;
	const unlimited = row.unlimited_quota === true;
	return {
		id: Number(row.id) || 0,
		name: String(row.name ?? ''),
		/** 不信任上游是否已脱敏，统一在本地再次打码。 */
		maskedKey: maskApiKey(row.key),
		unlimited,
		/** 无限令牌的 remain 是负数、没有意义，置 0 让界面别显示。 */
		remainQuota: unlimited ? 0 : remain,
		remainUsd: unlimited ? 0 : toUsd(remain, quotaPerUnit),
		usedQuota: used,
		usedUsd: toUsd(used, quotaPerUnit),
		/** -1 表示永不过期（实测）。 */
		expiredAt: Number(row.expired_time) > 0 ? Number(row.expired_time) : -1,
		createdAt: Number(row.created_time) || 0,
		accessedAt: Number(row.accessed_time) || 0,
		/** 1 = 启用，2 = 禁用。 */
		status: Number(row.status) || 0,
		group: String(row.group ?? ''),
	};
}

/** 不信任上游是否已脱敏；API Key 不进入客户端的任何明文或片段。 */
function maskApiKey(key) {
	return String(key ?? '') === '' ? '' : '****';
}

/**
 * 充值记录 → 界面要的字段。
 *
 * @param row - 上游一条充值。
 * @param quotaPerUnit - 换算倍率。
 */
function shapeTopup(row, quotaPerUnit) {
	if (row === null || typeof row !== 'object') return undefined;
	const amount = Number(row.amount) || 0;
	return {
		id: Number(row.id) || 0,
		/** `amount` 是充进去的额度（quota），`money` 是实付金额。 */
		amountQuota: amount,
		amountUsd: toUsd(amount, quotaPerUnit),
		money: Number(row.money) || 0,
		tradeNo: String(row.trade_no ?? ''),
		createdAt: Number(row.create_time) || 0,
		status: String(row.status ?? ''),
	};
}

// ─────────────────────────────── 抓一次全量 ───────────────────────────────

/**
 * 读站点的额度倍率与汇率。
 *
 * `/api/status` 无需登录，返回里有 `quota_per_unit` / `price`，实测 500000 / 7.3。
 * 读不到就回落到默认值，**不抛错** —— 倍率读不到不该让整个看板挂掉，
 * 但金额可能差一点，所以返回值里带 `source` 让界面能说明来源。
 *
 * @param upstream - 上游会话（这个接口不需要 token）。
 * @returns `{quotaPerUnit, priceRatio, currency, displayType, source}`。
 */
async function readQuotaConfig(upstream) {
	try {
		const { status, json } = await upstream.request('/api/status');
		const d = json?.data;
		if (status !== 200 || d === undefined) throw new Error(`HTTP ${status}`);
		const unit = Number(d.quota_per_unit);
		const money = displayMoneyOf(d);
		return {
			quotaPerUnit: Number.isFinite(unit) && unit > 0 ? unit : FALLBACK_QUOTA_PER_UNIT,
			priceRatio: money.ratio,
			currency: money.currency,
			displayType: money.displayType,
			source: 'site',
		};
	} catch (error) {
		if (upstream.signal?.aborted) throw error;
		return {
			quotaPerUnit: FALLBACK_QUOTA_PER_UNIT,
			priceRatio: 1,
			currency: 'USD',
			displayType: '',
			source: 'fallback',
		};
	}
}

/**
 * 面板「余额 / 消耗」到底用什么单位显示 —— 这里只做一件事：和面板对齐。
 *
 * new-api 前端的取法（web/src/lib/currency.ts 的 getDisplayMeta）：
 *   `quota_display_type` 是 USD → 汇率 1，符号 `$`；
 *   CNY → 汇率 `usd_exchange_rate`，符号 `¥`；
 *   CUSTOM → `custom_currency_exchange_rate` + 自定义符号。
 * ⚠️ `price`（=7.3）是「充值 1 美元要付多少钱」，**不是**显示汇率。
 *    旧实现拿 price 当汇率，于是官网显示 $6.62，这里却显示 ¥48.31，差额正好是 7.3 倍。
 *
 * @returns `{ratio, currency, displayType}` —— ratio 是「美元面值 → 显示单位」的乘数。
 */
function displayMoneyOf(d) {
	const rate = Number(d.usd_exchange_rate);
	const type = String(d.quota_display_type ?? '').toUpperCase();
	if (type === 'CNY') return { ratio: Number.isFinite(rate) && rate > 0 ? rate : 1, currency: 'CNY', displayType: type };
	if (type === 'CUSTOM') {
		const custom = Number(d.custom_currency_exchange_rate);
		return { ratio: Number.isFinite(custom) && custom > 0 ? custom : 1, currency: 'CUSTOM', displayType: type };
	}
	// USD（以及未知 / TOKENS）：面板按美元面值显示，倍率恒为 1。
	return { ratio: 1, currency: 'USD', displayType: type };
}

/**
 * 读**分组计费倍率**：`GET /api/pricing` 顶层的 `group_ratio`。
 *
 * ⚠️ 别去 `data` 里找 —— 那是逐模型价格表；`group_ratio` / `usable_group` 都在最外层。
 *
 * 返回：
 * ```
 * { groups: [ {group, ratio, note, models, source} … ], fetchedAt, source }
 * ```
 * `models` 是**该分组可用的模型名数组**：从同一次 `/api/pricing` 响应的 `data[]`
 * 反查得到 —— 每条模型带的 `enable_group` / `enable_groups` 就是它能用的分组列表，
 * 这里按分组名反向聚合成「一个组包含哪些模型」。取不到就是空数组（不猜、不硬编码）。
 * `source`：`'site'`（实时）/ `'snapshot'`（本次没取到，用上次成功快照）/ `'unavailable'`。
 * 分组按倍率升序，`default` 若站点没给就补一条 ×1（New API 默认组就是这个值）。
 *
 * 失败**不抛错**：分组倍率只是看板的一块，拿不到不该让余额和用量一起挂掉。
 *
 * @param upstream - 上游会话。
 * @param fallback - 上次成功的快照（可为 undefined）。
 */
/**
 * 解析 `billing_expr` 里的 token 系数，例如
 * `tier("base", p * 1 + c * 4 + cr * 0.02)` → `{input:1, output:4, cache:0.02}`。
 *
 * 本站大量模型用 `billing_mode=tiered_expr`，`model_ratio` 被统一设成上限值，
 * **真实价格权重在 expr 的 p（输入）/ c（输出）/ cr（缓存读取）系数里**。
 * 这些系数是相对权重（不是最终金额），横向比较即可判断贵贱；最终金额以面板为准。
 *
 * @returns {input, output, cache, expr} —— 取不到的系数为 null，`expr` 是原文。
 */
function parseBillingExpr(expr) {
	const text = String(expr ?? '');
	const pick = (letter) => {
		// 匹配 `p * 1.5` / `c*4` / `cr * 0.02`，注意 cr 要先于 c 判断，这里用独立正则。
		const re = new RegExp(`(?:^|[^a-z])${letter}\\s*\\*\\s*([0-9.]+)`);
		const m = text.match(re);
		if (!m) return null;
		const n = Number(m[1]);
		return Number.isFinite(n) ? n : null;
	};
	// 注：部分模型 billing_expr 带 `(hour(...) ? 0.5 : 1)` 表示谷时半价。
	// 按用户要求只按峰时（全价）显示与排序，故不解析这个时段系数。
	return {
		input: pick('p'),
		output: pick('c'),
		cache: pick('cr'),
		expr: text || null,
	};
}

/**
 * 从 `/api/pricing` 的 `data[]` 反查「每个分组包含哪些模型」，并算出**该组下每个模型的输入/输出价**。
 *
 * 每条模型的 `enable_group` / `enable_groups` 就是它能用的分组列表，按分组名反向聚合。
 * 价格公式（已用面板 /pricing 页 5 个模型实测反推验证）：
 *   输入价/1M = billing_expr 的 p系数 × 分组倍率
 *   输出价/1M = billing_expr 的 c系数 × 分组倍率
 * 标准计费模型（无 expr）回退：输入 = model_ratio × 2 × 分组倍率，输出 × completion_ratio。
 * 分组倍率取 `/api/pricing` 顶层 `group_ratio`；该组倍率缺失时价格给 null（不编造）。
 *
 * @param data - `/api/pricing` 的 `data` 字段（逐模型价格表）。
 * @param perf - 模型名 → 性能数据 的 Map。
 * @param groupRatioMap - 顶层 `group_ratio`（分组名 → 倍率）。
 * @returns Map<string, 模型数组>；每个模型带 {name, group, groupRatio, inputPrice, outputPrice, perf, …}。
 */
function modelsByGroupFromPricing(data, perf, groupRatioMap) {
	const byGroup = new Map();
	const perfMap = perf instanceof Map ? perf : new Map();
	const ratios = groupRatioMap && typeof groupRatioMap === 'object' ? groupRatioMap : {};
	if (!Array.isArray(data)) return byGroup;
	for (const row of data) {
		const name = String(row?.model_name ?? row?.model ?? '').trim();
		if (name === '') continue;
		const raw = row?.enable_group ?? row?.enable_groups ?? row?.groups;
		const groups = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
		if (groups.length === 0) continue;
		const numOrNull = (v) => {
			const n = Number(v);
			return Number.isFinite(n) ? n : null;
		};
		const bill = parseBillingExpr(row?.billing_expr);
		const perfRow = perfMap.get(name);
		const perfInfo = perfRow
			? {
					latencyMs: numOrNull(perfRow.avg_latency_ms),
					successRate: numOrNull(perfRow.success_rate),
					tps: numOrNull(perfRow.avg_tps),
				}
			: null;
		for (const g of groups) {
			const key = String(g ?? '').trim();
			if (key === '') continue;
			if (!byGroup.has(key)) byGroup.set(key, []);
			const gr = Number(ratios[key]);
			const grValid = Number.isFinite(gr) && gr >= 0;
			// 该组下的输入/输出价：expr 系数 × 分组倍率；无 expr 则用标准公式。
			let inputPrice = null;
			let outputPrice = null;
			if (grValid) {
				if (bill.input !== null) {
					inputPrice = bill.input * gr;
					outputPrice = bill.output !== null ? bill.output * gr : null;
				} else {
					const mr = numOrNull(row?.model_ratio);
					if (mr !== null) {
						inputPrice = mr * 2 * gr;
						outputPrice = inputPrice * (numOrNull(row?.completion_ratio) ?? 1);
					}
				}
			}
			const baseInfo = {
				group: key,
				groupRatio: grValid ? gr : null,
				ratio: numOrNull(row?.model_ratio),
				completionRatio: numOrNull(row?.completion_ratio),
				price: numOrNull(row?.model_price),
				quotaType: numOrNull(row?.quota_type) ?? 0,
				billingMode: String(row?.billing_mode ?? 'ratio'),
				bill,
				perf: perfInfo,
			};
			// 时段计价模型（如 deepseek-v4.1-flash-hs）：峰时全价、谷时 ×factor。
			// 统一按峰时（全价）记录；不区分谷时半价。
			const info = {
				...baseInfo,
				name,
				period: null,
				inputPrice: inputPrice !== null && Number.isFinite(inputPrice) ? inputPrice : null,
				outputPrice: outputPrice !== null && Number.isFinite(outputPrice) ? outputPrice : null,
			};
			byGroup.get(key).push(info);
		}
	}
	for (const list of byGroup.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
	return byGroup;
}

/**
 * 读 `/api/perf-metrics/summary` 的性能数据（延迟 / 可用率 / 吞吐）。
 * 失败不抛错：性能只是性价比参考，拿不到不该影响其它数据。
 * @returns Map<模型名, {avg_latency_ms, success_rate, avg_tps}>。
 */
async function readPerfMetrics(upstream) {
	try {
		// upstream.get() 直接返回上游的 data 字段（见 Upstream.get），不是 {status,json}。
		const data = await upstream.get('/api/perf-metrics/summary?hours=24');
		const models = data?.models;
		if (!Array.isArray(models)) return new Map();
		const map = new Map();
		for (const m of models) {
			const name = String(m?.model_name ?? '').trim();
			if (name === '') continue;
			map.set(name, m);
		}
		return map;
	} catch (error) {
		if (upstream.signal?.aborted) throw error;
		return new Map();
	}
}

async function readGroupRatios(upstream, fallback) {
	const fallbackGroups = Array.isArray(fallback?.groupRatios?.groups)
		? fallback.groupRatios.groups.map((g) => ({ ...g, source: 'snapshot' }))
		: [];
	const snapshot = () => ({
		groups: fallbackGroups,
		fetchedAt: Number(fallback?.groupRatios?.fetchedAt) || 0,
		source: fallbackGroups.length > 0 ? 'snapshot' : 'unavailable',
	});
	try {
		const { status, json } = await upstream.request('/api/pricing');
		const raw = json?.group_ratio;
		if (status !== 200 || raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
			throw new Error(`HTTP ${status} / 缺少 group_ratio`);
		}
		const notes = json?.usable_group && typeof json.usable_group === 'object' ? json.usable_group : {};
		const perf = await readPerfMetrics(upstream);
		const byGroup = modelsByGroupFromPricing(json?.data, perf, raw);
		const groups = [];
		for (const [name, value] of Object.entries(raw)) {
			const ratio = Number(value);
			if (!Number.isFinite(ratio) || ratio < 0) continue;
			groups.push({
				group: String(name),
				ratio,
				note: String(notes[name] ?? ''),
				models: byGroup.get(String(name)) ?? [],
				source: 'site',
			});
		}
		// `default` 是账号默认组，站点通常不列。补上，让「账户分组」那行也有倍率可显示。
		if (groups.length > 0 && !groups.some((g) => g.group === 'default')) {
			groups.push({
				group: 'default',
				ratio: 1,
				note: String(notes.default ?? '') || 'User group',
				models: byGroup.get('default') ?? [],
				source: 'default',
			});
		}
		if (groups.length === 0) throw new Error('group_ratio 里没有有效分组');
		groups.sort((a, b) => a.ratio - b.ratio || a.group.localeCompare(b.group, 'zh'));
		return { groups, fetchedAt: Date.now(), source: 'site' };
	} catch (error) {
		if (upstream.signal?.aborted) throw error;
		diag('data', `分组倍率读取失败，回落快照：${String(error?.message ?? error)}`);
		return snapshot();
	}
}

/**
 * 抓一次全量数据。**单项失败不整体失败**：余额拿到了就显示余额，
 * 某个接口抽风只让对应那块报错，别让整页变成一片红。
 *
 * @param upstream - 已登录的上游会话。
 * @param options - `{rangeDays, quotaPerUnit, priceRatio, groupRatios}`。
 * @returns 数据对象 + `partial`（哪些块失败了）。
 */
async function collectAll(upstream, { rangeDays = 30, quotaPerUnit, priceRatio, currency, displayType, groupRatios }) {
	const startTimestamp = daysAgoEpoch(rangeDays);
	const endTimestamp = Math.floor(Date.now() / 1000);
	const errors = [];
	/** 单个请求失败就记一条并返回 undefined。 */
	const soft = async (label, fn) => {
		try {
			return await fn();
		} catch (error) {
			if (upstream.signal?.aborted) throw error;
			errors.push({ part: label, message: String(error?.message ?? error) });
			return undefined;
		}
	};

	// ⚠️ `/api/data/self` **必须**带时间参数，否则返回空数组。
	// ⚠️ 不再拉 `/api/log/self`：界面上「最近调用」整栏已删除。
	//    少打一次上游、少传 100 条记录，既能省请求也让页面快一点。
	const [self, quotaRaw, tokens, topups] = await Promise.all([
		soft('账户信息', () => upstream.get('/api/user/self')),
		soft('按天用量', () => fetchQuotaRows(upstream, startTimestamp, endTimestamp)),
		// ⚠️ 尾部斜杠不能少：`/api/token` 会 404，`/api/token/` 才对。
		soft('API 令牌', () => upstream.list('/api/token/', { p: 1, pageSize: TOKEN_PAGE_SIZE })),
		soft('充值记录', () => upstream.list('/api/user/topup/self', { p: 1, pageSize: 20 })),
	]);
	throwIfAborted(upstream.signal);

	// 账户信息都没有 ⇒ 这次抓取没有意义，抛出去让上层报错（而不是显示一堆空块）。
	if (self === undefined) {
		const first = errors.find((e) => e.part === '账户信息');
		throw new UpstreamError(first?.message ?? '无法读取账户信息', 0, 'data');
	}

	// 曲线粒度跟着范围走，并且**一律补齐空格子**（上游只回有用量的时段，
	// 不补的话图会缺几根，看着像被截断）：
	//   1 天  → 24 个整点格
	//   7 天  → 14 个 12 小时格（168 根小时柱手机上看不了，7 根天柱又太粗）
	//   其它  → 按天
	// ⚠️ `usage.days` 最终只装**补零后的时间格子**（键形如 `MM-DD HH:00`），
	//    所以「今日」「范围内合计」都必须从**原始按天聚合**里取，不能去 days 里 find。
	const bucket = rangeDays <= 1 ? 'hour' : rangeDays <= 7 ? 'half' : 'day';
	const usage = shapeQuotaData(quotaRaw, quotaPerUnit, bucket);
	/** 原始按天聚合：键是纯日期，「今日」只认它。 */
	const byDayRows = shapeQuotaData(quotaRaw, quotaPerUnit, 'day').days;
	if (bucket === 'hour') usage.days = fillHourBuckets(usage.days);
	if (bucket === 'half') usage.days = fillHalfDayBuckets(usage.days);
	usage.bucket = bucket;
	/** 今天的日期键。 */
	const todayKey = localDay(Math.floor(Date.now() / 1000));
	usage.today = sumRows(byDayRows.filter((d) => d.day === todayKey));

	const data = {
		fetchedAt: Date.now(),
		rangeDays,
		quotaPerUnit,
		priceRatio,
		/** 显示单位：`USD` / `CNY` / `CUSTOM`，跟面板保持一致。 */
		currency,
		displayType,
		user: shapeUser(self, quotaPerUnit, priceRatio),
		usage: {
			...usage,
		},
		tokens: (tokens?.items ?? []).map((r) => shapeToken(r, quotaPerUnit)).filter(Boolean),
		topups: (topups?.items ?? []).map((r) => shapeTopup(r, quotaPerUnit)).filter(Boolean),
		/** 分组计费倍率（与 quota/$ 换算倍率无关），拿不到时是空数组 + source:'unavailable'。 */
		groupRatios: groupRatios ?? { groups: [], fetchedAt: 0, source: 'unavailable' },
		partial: errors,
	};
	// 非枚举 Symbol 只留在服务端内存中；对象展开、JSON 响应和落盘都不会带出它。
	Object.defineProperty(data, USAGE_ROWS, { value: minimizeUsageRows(quotaRaw) });
	return data;
}

/** 按上游的 7 天限制分段拉取用量，再合并成一份连续的原始明细。 */
async function fetchQuotaRows(upstream, startTimestamp, endTimestamp) {
	const rows = [];
	for (let start = startTimestamp; start <= endTimestamp;) {
		const end = Math.min(start + MAX_QUOTA_RANGE_SECONDS - 1, endTimestamp);
		const chunk = await upstream.get(`/api/data/self?start_timestamp=${start}&end_timestamp=${end}`);
		if (Array.isArray(chunk)) rows.push(...chunk);
		start = end + 1;
	}
	return rows;
}

/** 天数 → 曲线粒度：1 天=24 整点格，≤7 天=14 个半天格，再往上按天。 */
function bucketForDays(rangeDays) {
	return rangeDays <= 1 ? 'hour' : rangeDays <= 7 ? 'half' : 'day';
}

/**
 * 从「已拉满 {@link FETCH_DAYS} 天」的数据里，**只取用户要的那一段**重新聚合。
 *
 * ⚠️ 这是省钱/省登录的关键：界面切档不走网络，纯本地计算。
 *    `/api/data/self` 一次拉回来的就是 30 天明细，1 天和 7 天本来就是它的子集，
 *    所以这里裁剪不会丢数据，也不会让「今日消耗」之类的统计失真。
 *
 * @param data - {@link collectAll} 的产物（含服务端私有的最小化用量行）。
 * @param rangeDays - 用户要的回看天数（1..365）。
 * @param extra - 要合并进结果的额外字段（`cached` / `ageMs`）。
 * @returns 新对象，`usage` 已按 `rangeDays` 重算。
 */
function withRange(data, rangeDays, extra) {
	const rows = Array.isArray(data[USAGE_ROWS]) ? data[USAGE_ROWS] : [];
	// started 之后才算数。留一点余量（-1 小时）避免整点边界抖动。
	const sinceEpoch = daysAgoEpoch(rangeDays) - 3600;
	const scoped = rows.filter((row) => {
		const at = Number(row?.created_at);
		return Number.isFinite(at) === false || at >= sinceEpoch;
	});

	const bucket = bucketForDays(rangeDays);
	const usage = shapeQuotaData(scoped, data.quotaPerUnit, bucket);
	const byDayRows = shapeQuotaData(scoped, data.quotaPerUnit, 'day').days;
	if (bucket === 'hour') usage.days = fillHourBuckets(usage.days);
	if (bucket === 'half') usage.days = fillHalfDayBuckets(usage.days);
	usage.bucket = bucket;
	const todayKey = localDay(Math.floor(Date.now() / 1000));
	usage.today = sumRows(byDayRows.filter((d) => d.day === todayKey));

	return { ...data, ...extra, rangeDays, usage };
}

// ─────────────────────────────── 取数据（缓存层） ───────────────────────────────

/**
 * 进程内缓存：凭据指纹 → `{data, at}`。改密码会换指纹，自然失效。
 *
 * ⚠️ key 里**故意不含天数**：一份 30 天数据服务所有档位，切档纯本地重算。
 *    带天数的话切一次档就整轮重拉 + 重登一次，会撞站点的会话上限。
 */
const cache = new Map();
const snapshotLocks = new Map();

/** 只清理当前快照路径的内存缓存，不同 DSH_HOME 互不影响。 */
function clearCache(p) {
	const prefix = `${p.cache}\u0000`;
	for (const key of cache.keys()) {
		if (key.startsWith(prefix)) cache.delete(key);
	}
}

function temporarySnapshotPath(cachePath, label) {
	return `${cachePath}.${process.pid}.${randomUUID()}.${label}.tmp`;
}

/** 保留原始字节，取消时可以精确恢复，而不是用脱敏后的对象重写旧快照。 */
async function readPreviousSnapshot(cachePath) {
	try {
		return { exists: true, content: await fsp.readFile(cachePath) };
	} catch (error) {
		if (error?.code === 'ENOENT') return { exists: false, content: undefined };
		throw error;
	}
}

/** 回滚也使用同目录 rename；旧文件不存在时删除新提交。 */
async function restorePreviousSnapshot(p, previous) {
	if (!previous.exists) {
		await fsp.rm(p.cache, { force: true });
		return;
	}
	const rollback = temporarySnapshotPath(p.cache, 'rollback');
	try {
		await fsp.writeFile(rollback, previous.content, { mode: 0o600, flag: 'wx' });
		await fsp.rename(rollback, p.cache);
	} finally {
		await fsp.rm(rollback, { force: true }).catch(() => {});
	}
}

/**
 * 快照与内存形成一个提交事务。最后一次取消检查和 commitMemory 之间没有 await，
 * 内存提交同步完成后，之后的 abort 不会把已成功操作改写成取消。
 */
async function commitSnapshot(p, data, signal, commitMemory) {
	let previous;
	let temporary;
	let renameAttempted = false;
	try {
		throwIfAborted(signal);
		previous = await readPreviousSnapshot(p.cache);
		throwIfAborted(signal);
		await fsp.mkdir(p.dir, { recursive: true, mode: 0o700 });
		temporary = temporarySnapshotPath(p.cache, 'new');
		await fsp.writeFile(temporary, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
		throwIfAborted(signal);
		renameAttempted = true;
		await fsp.rename(temporary, p.cache);
		throwIfAborted(signal);
		commitMemory();
	} catch (error) {
		const cancelled = signal?.aborted === true || error?.name === 'AbortError';
		let rollbackError;
		if (renameAttempted && previous !== undefined) {
			try {
				await restorePreviousSnapshot(p, previous);
			} catch (error) {
				rollbackError = error;
				diag('data', `快照回滚失败：${String(error?.message ?? error)}`);
			}
		}
		if (temporary !== undefined) await fsp.rm(temporary, { force: true }).catch(() => {});
		if (rollbackError) throw new SnapshotCommitUncertainError(error, rollbackError);
		if (cancelled) throw signal?.aborted ? (signal.reason ?? error) : error;
		throw error;
	}
}

/**
 * 拿一份数据：**先用缓存，缓存过期或没有才打上游**。
 *
 * @param p - 路径集合。
 * @param options - `{force, rangeDays}`。
 * @returns 数据对象（带 `cached` / `ageMs`）。
 */
async function loadDataExclusive(p, { force = false, rangeDays = 30, signal } = {}) {
	throwIfAborted(signal);
	const credentials = readCredentials(p);
	if (credentials === undefined) {
		throw new UpstreamError('还没有配置系统访问令牌', 0, 'no-credentials');
	}
	// ⚠️ 缓存 key **不带天数**：一次拉满 {@link FETCH_DAYS} 天，三档共用这一份。
	//    见 FETCH_DAYS 的说明 —— 带上天数就会让切档变成「重新拉一次」。
	const fingerprint = `${p.cache}\u0000token\u0000${credentials.accessToken}`;
	const cached = cache.get(fingerprint);
	const now = Date.now();
	if (!force && cached !== undefined && now - cached.at < CACHE_TTL_MS) {
		throwIfAborted(signal);
		return withRange(cached.data, rangeDays, { cached: true, ageMs: now - cached.at });
	}

	// 先挑一个能连上的站点（官方给的那几个域名的线路优化不一样）。
	const site = await resolveSite(signal);
	throwIfAborted(signal);
	const upstream = new Upstream(credentials.accessToken, site, signal);
	// 倍率（quota/$）与分组计费倍率都先读，拿到再整形数据。
	// 分组倍率失败时会回落「上次成功快照」，所以快照要在 data 之前读好。
	const fallback = await readSnapshot(p);
	throwIfAborted(signal);
	const config = await readQuotaConfig(upstream);
	throwIfAborted(signal);
	const groupRatios = await readGroupRatios(upstream, fallback);
	throwIfAborted(signal);
	const data = await collectAll(upstream, {
		rangeDays: FETCH_DAYS,
		quotaPerUnit: config.quotaPerUnit,
		priceRatio: config.priceRatio,
		currency: config.currency,
		displayType: config.displayType,
		groupRatios,
	});
	throwIfAborted(signal);
	data.quotaSource = config.source;
	data.site = upstream.site;
	const commitMemory = () => {
		clearCache(p);
		cache.set(fingerprint, { data, at: Date.now() });
	};
	try {
		await commitSnapshot(p, data, signal, commitMemory);
	} catch (error) {
		if (error instanceof SnapshotCommitUncertainError || signal?.aborted || error?.name === 'AbortError') throw error;
		diag('data', `快照写入失败，仅保留本次内存数据：${String(error?.message ?? error)}`);
		commitMemory();
	}

	return withRange(data, rangeDays, { cached: false, ageMs: 0 });
}

/** 凭据读取/失效与快照提交共用同一 per-path 队列。 */
async function withSnapshotLock(cachePath, operation) {
	const previous = snapshotLocks.get(cachePath) ?? Promise.resolve();
	const run = previous.then(() => operation());
	const tail = run.then(() => undefined, () => undefined);
	snapshotLocks.set(cachePath, tail);
	try {
		return await run;
	} finally {
		if (snapshotLocks.get(cachePath) === tail) snapshotLocks.delete(cachePath);
	}
}

/** 同一 p.cache 的完整读取/提交串行执行；不同快照路径使用独立队列。 */
export async function loadData(p, options) {
	return withSnapshotLock(p.cache, () => loadDataExclusive(p, options));
}

/**
 * Shared account actions for both the Web route and the native dsh-go panel.
 * They return the same { status, body } shape so the route can preserve its
 * existing HTTP responses and the native panel can report the same outcome.
 */
async function connectAccount(p, rawToken, { signal } = {}) {
	const accessToken = typeof rawToken === 'string' ? rawToken.trim() : '';
	if (accessToken === '') {
		return { status: 400, body: { ok: false, error: 'empty', message: '系统访问令牌不能为空' } };
	}
	return withSnapshotLock(p.cache, async () => {
		const site = await resolveSite(signal);
		const probe = new Upstream(accessToken, site, signal);
		let status = 0;
		let json;
		try {
			({ status, json } = await probe.request('/api/user/self'));
		} catch (error) {
			return {
				status: 502,
				body: { ok: false, error: error?.kind ?? 'upstream', message: String(error?.message ?? error) },
			};
		}
		if (status === 401 || json?.success !== true) {
			return {
				status: 401,
				body: { ok: false, error: 'login', message: describeTokenFailure(status, json) },
			};
		}
		try {
			await deleteCredentials(p);
			await writeCredentials(p, { accessToken });
		} finally {
			clearCache(p);
		}
		return { status: 200, body: { ok: true, tokenHint: maskToken(accessToken) } };
	});
}

async function redeemAccount(p, rawKey, { signal } = {}) {
	return withSnapshotLock(p.cache, async () => {
		const credentials = readCredentials(p);
		if (credentials === undefined) {
			return { status: 401, body: { ok: false, error: 'no-credentials', message: '请先连接账户' } };
		}
		const key = typeof rawKey === 'string' ? rawKey.trim() : '';
		if (key === '') {
			return { status: 400, body: { ok: false, error: 'empty', message: '兑换码不能为空' } };
		}
		const site = await resolveSite(signal);
		const upstream = new Upstream(credentials.accessToken, site, signal);
		let status = 0;
		let json;
		try {
			({ status, json } = await upstream.post('/api/user/topup', { key }));
		} catch (error) {
			return {
				status: error?.status === 401 ? 401 : 502,
				body: { ok: false, error: error?.kind ?? 'upstream', message: String(error?.message ?? error) },
			};
		}
		const message = String(json?.message ?? json?.message_key ?? '').trim();
		const success = status === 200 && json?.success !== false && message === '';
		if (!success) {
			return {
				status: 400,
				body: { ok: false, error: 'redeem-failed', message: message || `兑换失败（HTTP ${status}）` },
			};
		}
		clearCache(p);
		diag('redeem', '兑换码使用成功，已清缓存');
		return { status: 200, body: { ok: true, message: message || '兑换成功' } };
	});
}

async function disconnectAccount(p) {
	return withSnapshotLock(p.cache, async () => {
		try {
			await deleteCredentials(p);
		} finally {
			clearCache(p);
		}
		return { status: 200, body: { ok: true } };
	});
}

/** 读「上次成功」快照。没有就 undefined。 */
async function readSnapshot(p) {
	try {
		const snapshot = JSON.parse(await fsp.readFile(p.cache, 'utf8'));
		if (snapshot === null || typeof snapshot !== 'object') return undefined;
		// 兼容旧快照：旧版本可能已把 rawRows 或未打码 key 写进磁盘。
		delete snapshot.rawRows;
		if (Array.isArray(snapshot.tokens)) {
			snapshot.tokens = snapshot.tokens.map((token) => {
				if (token === null || typeof token !== 'object') return token;
				const safe = { ...token, maskedKey: maskApiKey(token.maskedKey ?? token.key) };
				delete safe.key;
				return safe;
			});
		}
		return snapshot;
	} catch {
		return undefined;
	}
}

// ─────────────────────────────── HTTP 响应与工具 ───────────────────────────────

/**
 * 新旧 DSH 共用的请求鉴权。返回 undefined 表示放行，否则返回 HTTP 拒绝状态。
 * 有 peer 但非 owner 时绝不回退 legacy，避免旧桌面兼容重新打开越权入口。
 */
function authorizeRequest(ctx, req, peer) {
	if (peer?.principal?.kind === 'owner') return undefined;
	if (peer !== undefined && peer !== null) return 403;

	let connection;
	try {
		connection = ctx.get?.('connection');
	} catch (error) {
		ctx.logger?.warn?.(`[dsh-linksub-usage] 读取 connection 失败，接口 503：${String(error?.message ?? error)}`);
		return 503;
	}
	if (connection === undefined || connection === null) return 503;
	if (typeof connection.requestRejection !== 'function') return 403;

	try {
		const rejected = connection.requestRejection(req);
		if (rejected === undefined) return undefined;
		if (Number.isInteger(rejected) && rejected >= 400 && rejected <= 599) return rejected;
		ctx.logger?.warn?.('[dsh-linksub-usage] legacy requestRejection 返回非法状态，接口 503');
		return 503;
	} catch (error) {
		ctx.logger?.warn?.(`[dsh-linksub-usage] requestRejection 抛错，接口 503：${String(error?.message ?? error)}`);
		return 503;
	}
}

/** 统一的 JSON 响应。`no-store`：余额是实时事实，不能让浏览器缓存。 */
function sendJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
		'content-length': Buffer.byteLength(body),
	});
	res.end(body);
}

/** 读完整个请求体（上限 8 KB；这里只接收登录令牌、兑换码和诊断文本）。 */
function readBody(req, limit = 8 * 1024) {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks = [];
		req.on('data', (chunk) => {
			size += chunk.length;
			if (size > limit) {
				reject(new Error('请求体过大'));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		req.on('error', reject);
	});
}

/**
 * 令牌脱敏：只露前 4 后 4，够确认「连的是哪一串」，又不至于泄露整串。
 *
 * @param token - 系统访问令牌。
 * @returns 形如 `nap_…Mw2f` 的短串（太短就整串打码）。
 */
function maskToken(token) {
	const s = String(token);
	if (s.length <= 8) return '****';
	return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

/** `days` 查询参数 → 1..365，非法或缺失时 30。 */
function clampDays(raw) {
	const n = Number(raw);
	if (Number.isFinite(n) === false) return 30;
	return Math.min(365, Math.max(1, Math.round(n)));
}

/**
 * 挂载 `/api/dsh-linksub` 下的全部子路由。
 *
 * 子路由：
 * - `GET  /status` —— 有没有配凭据 + 上次成功的快照（不联网，秒回）
 * - `GET  /data`   —— 全量数据（`?force=1` 跳过缓存，`?days=N` 回看天数）
 * - `GET  /diag`   —— 最近若干行诊断日志（前端「诊断」按钮读它）
 * - `POST /diag`   —— 前端把「点了什么 / 耗时 / 失败原因」上报进来（同一份日志）
 * - `POST /token`      —— `{accessToken}` 保存系统访问令牌并立即验证一次
 * - `POST /disconnect` —— 清除令牌与快照
 * - `POST /redeem`     —— 使用兑换码
 *
 * 新版有 peer 时全部要求 owner；旧桌面缺 peer 时使用 legacy 拒绝检查。
 * 完整 API Key 管理路由不再注册。
 *
 * @param ctx - Cordis 上下文。
 */
export function apply(ctx) {
	const p = paths();
	if (p === undefined) {
		ctx.logger?.warn?.('[dsh-linksub-usage] DSH_HOME 未设置，插件不注册');
		return;
	}

	// 每次启动落一行：下次排查时先看「引擎是不是重启过、几点重启的」。
	diag('host', `插件已加载 ${ROUTE_PREFIX}（pid=${process.pid}，node=${process.version}）`);

	const mountHttp = (ctx) => {
		ctx.effect(
		() =>
			ctx.webServer.register({
				kind: 'prefix',
				path: ROUTE_PREFIX,
				// 新版 DSH 的门：webServer 在分发前按 required 策略鉴权（要求有活跃 Peer）。
				auth: 'required',
				handler: async (req, res, peer) => {
					// 所有路由共有的第一道检查；auth required 不替代此处的新旧鉴权。
					const rejected = authorizeRequest(ctx, req, peer);
					if (rejected !== undefined) {
						sendJson(res, rejected, {
							ok: false,
							error: rejected === 403 ? 'forbidden' : 'rejected',
							status: rejected,
							message: rejected === 403 ? 'owner access required' : 'request rejected',
						});
						return;
					}

					const url = new URL(String(req.url ?? '/'), 'http://localhost');
					const sub = url.pathname.slice(ROUTE_PREFIX.length) || '/';
					const method = String(req.method ?? 'GET').toUpperCase();

					try {
						if (sub === '/status') {
							if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' });
							const credentials = readCredentials(p);
							const snapshot = credentials === undefined ? undefined : await readSnapshot(p);
							return sendJson(res, 200, {
								ok: true,
								configured: credentials !== undefined,
								/**
								 * 只露令牌前 4 后 4：够确认连的是哪一串，又不泄露整串。
								 */
								tokenHint: credentials === undefined ? '' : maskToken(credentials.accessToken),
								/**
								 * 现在只有一种鉴权方式（系统访问令牌）。
								 * 留着这个字段是为了认得出「没配」和「配了」，前端与旧快照都不受影响。
								 */
								authMode: credentials === undefined ? 'none' : 'token',
								site: preferredSite ?? DEFAULT_SITE,
								snapshot,
							});
						}

						if (sub === '/data') {
							if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' });
							const force = url.searchParams.get('force') === '1';
							const rangeDays = clampDays(url.searchParams.get('days'));
							// ⚠️ 这两个时间点是这套诊断的全部意义所在：
							//    `host` = 宿主半从进来到返回（含上游往返），`total` = 前端看到的墙钟。
							//    两者都记，才能分清「是上游慢」还是「引擎/前端慢」。
							const startedAt = Date.now();
							diag('data', `请求 days=${rangeDays} force=${force ? 1 : 0}`);
							const data = await loadData(p, { force, rangeDays });
							const ms = Date.now() - startedAt;
							diag(
								'data',
								`返回 ${ms}ms days=${rangeDays} cached=${data.cached ? 1 : 0} bucket=${data.usage?.bucket} 格=${data.usage?.days?.length} 数据时间=${new Date(data.fetchedAt).toISOString()}`,
							);
							return sendJson(res, 200, { ok: true, data });
						}

						// ── 诊断日志 ──
						// GET：取最近若干行（界面的「诊断」按钮读它）。
						// POST：前端把「点了什么 / 请求花了多久 / 失败原因」上报进来，
						//       和宿主半的行写进同一个文件 —— 页面一刷新前端内存就没了，
						//       只有落到宿主这边才留得住。
						if (sub === '/diag') {
							if (method === 'GET' || method === 'HEAD') {
								const want = Math.min(DIAG_MEM_MAX, Math.max(1, Number(url.searchParams.get('lines')) || 120));
								return sendJson(res, 200, {
									ok: true,
									file: p.diag,
									lines: diagLines.slice(-want),
								});
							}
							if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method' });
							let body;
							try {
								body = JSON.parse((await readBody(req, 16 * 1024)) || '{}');
							} catch {
								return sendJson(res, 400, { ok: false, error: 'bad-json' });
							}
							const tag = String(body?.tag ?? 'web').slice(0, 16);
							const text = String(body?.text ?? '').slice(0, 400);
							if (text !== '') diag(tag, text);
							return sendJson(res, 200, { ok: true });
						}

						if (sub === '/token') {
							if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method' });
							const raw = await readBody(req);
							let body;
							try {
								body = JSON.parse(raw === '' ? '{}' : raw);
							} catch {
								return sendJson(res, 400, { ok: false, error: 'bad-json' });
							}
							const accessToken = typeof body?.accessToken === 'string' ? body.accessToken.trim() : '';
							const result = await connectAccount(p, accessToken);
							if (result.status === 200) {
								ctx.logger?.info?.('[dsh-linksub-usage] 已保存系统访问令牌并验证通过');
							}
							sendJson(res, result.status, result.body);
							return;
						}

						if (sub === '/redeem') {
							if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method' });
							const raw = await readBody(req);
							let body;
							try {
								body = JSON.parse(raw === '' ? '{}' : raw);
							} catch {
								return sendJson(res, 400, { ok: false, error: 'bad-json' });
							}
							const result = await redeemAccount(p, body?.key);
							sendJson(res, result.status, result.body);
							return;
						}

						if (sub === '/disconnect') {
							if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method' });
							const result = await disconnectAccount(p);
							sendJson(res, result.status, result.body);
							return;
						}

						return sendJson(res, 404, { ok: false, error: 'not-found' });
					} catch (error) {
						const status = error instanceof UpstreamError && error.status >= 400 ? 502 : 500;
						diag('error', `${sub} 失败(${error?.kind ?? 'internal'}/${status})：${String(error?.message ?? error)}`);
						ctx.logger?.warn?.(`[dsh-linksub-usage] ${sub} 失败：${String(error?.message ?? error)}`);
						return sendJson(res, status, {
							ok: false,
							error: error?.kind ?? 'internal',
							message: String(error?.message ?? error),
						});
					}
				},
			}),
		`dsh-linksub-usage: 挂载 ${ROUTE_PREFIX}`,
		);
	};

	if (typeof ctx.inject === 'function') {
		// 两个界面相互独立；没有对应服务时只有该子 fiber 等待。
		registerNativeLinksub(ctx, {
			paths, readCredentials, readSnapshot, loadData, readDiagnostics,
			connectAccount, redeemAccount, disconnectAccount,
		});
		ctx.inject(['webServer'], mountHttp);
	} else {
		// 兼容旧测试宿主；真实 Cordis 环境走上面的独立子 fiber。
		mountHttp(ctx);
	}
}
