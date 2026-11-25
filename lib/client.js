window.__ModuleLoader__.load({
	id: "dsh-linksub-usage",
	factory: (require) => {
		"use strict";
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		/**
		 * dsh-linksub-usage —— 客户端半（浏览器侧）。
		 *
		 * 在设置页注册一个「linksub 用量」分节：余额、已用、请求数、今日消耗、
		 * 近 1 / 3 / 7 / 30 天（或自定义天数）的曲线、按模型统计、API 令牌、调用记录、
		 * 充值记录、账户信息。
		 *
		 * ## 数据从哪来
		 *
		 * 一律走宿主半的 `/api/dsh-linksub/*`（同源 fetch，天然带会话 cookie）。
		 * **浏览器不直连 linksub.fun**：CSP 与同源策略都不允许跨域，而且系统访问令牌
		 * 必须留在 Node 侧 —— 放进浏览器等于把令牌交给前端代码。
		 *
		 * ## ⚠️ 不渲染任何未经转义的上游文本
		 *
		 * 模型名、令牌名、调用记录里的 `content` 都是**上游可控字符串**，经 React
		 * 渲染天然转义；本文件绝不拼 HTML 字符串（不用 `dangerouslySetInnerHTML`）。
		 *
		 * ## ⚠️ 取服务必须用 `scope` 上的，不能用外层 `ctx`
		 *
		 * Cordis 的 `ctx.xxx` 要求当前 fiber 声明过该依赖。本插件 `exports.inject`
		 * 是空数组，外层 `ctx` 上取不到；`ctx.inject([...])` 的子 fiber 才是能取的那个。
		 * （同 `dsh-android-market` 与移动端 UI 插件的注释。）
		 */

		/** 宿主半的路由前缀。与 `lib/index.js` 的 `ROUTE_PREFIX` 必须一致。 */
		const BASE = "/api/dsh-linksub";

		/** locale 命名空间。 */
		const NS = "dsh-linksub-usage";

		/** 分节在设置页的排序位：官方 plugins=15、本 App 的「特权权限」=25、市场=26。 */
		const ORDER = 27;

		const ZH = {
			nav: "linksub 用量",
			intro: "你的 linksub.fun 账户：余额、消耗、调用记录。数据由本机直连面板接口取得。",
			loginTitle: "连接账户",
			loginHint:
				"填一次「系统访问令牌」就行：linksub.fun 控制台 → 个人设置 → 系统访问令牌 → 生成，整串复制粘到这里。令牌只存在本机，随时可在此清除。站点从 2026-11-13 起给密码登录加了人机验证，所以这里不再收账号密码。",
			username: "账号",
			accessToken: "系统访问令牌",
			save: "保存并验证",
			saving: "验证中…",
			saved: "已连接",
			clear: "清除令牌",
			clearing: "清除中…",
			cleared: "已清除",
			refresh: "刷新",
			refreshing: "刷新中…",
			remaining: "剩余余额",
			used: "已用额度",
			total: "历史总额",
			today: "今日消耗",
			requests: "调用次数",
			group: "分组",
			groupRatio: "分组倍率",
			groupRatioCard: "分组计费倍率",
			groupRatioHint: "站点实时价（/api/pricing），按倍率升序 · 低者更便宜",
			groupRatioSnapshot: "实时价读取失败，显示上次成功快照",
			groupRatioUnavailable: "倍率接口未读到（/api/pricing），此次不显示",
			groupRatioDefault: "默认组 ×1",
			groupRatioUsed: "在用",
			groupRatioNote: "站点说明",
			groupModels: "包含模型",
			groupExpand: "展开",
			groupCollapse: "收起",
			groupNoModels: "站点未返回该分组的模型清单",
			modelCount: "个模型",
			modelFee: "资费",
			modelRatioIn: "输入倍率",
			modelRatioOut: "输出倍率",
			modelPrice: "价格($/百万)",
			modelQuotaType: "按倍率计费",
			modelQuotaTypePrice: "按价格计费",
			modelNoFee: "站点未返回资费",
			modelDynamicFee: "动态计费",
			modelInputWeight: "输入权重",
			modelOutputWeight: "输出权重",
			modelCacheWeight: "缓存读取",
			modelExpr: "计费公式",
			modelPerf: "性能（近24h）",
			modelLatency: "平均延迟",
			modelSuccess: "可用率",
			modelTps: "吞吐",
			modelNoPerf: "暂无性能数据",
			modelPerfHint: "权重越低越便宜；延迟越低、可用率与吞吐越高越好。实际价格以面板为准。",
			modelFees: "模型资费",
			modelFeesHint: "按分组查看输入输出价，NO.1 起按性价比排序（速度^0.8×可用率÷价格，越快越便宜越靠前）",
			inputPrice: "输入价",
			outputPrice: "输出价",
			groupRatioShort: "组倍率",
			perMillion: "/1M",
			noPrice: "—",
			sortCheapest: "按便宜优先",
			sortFastest: "按延迟",
			sortSuccess: "按可用率",
			tokenManage: "密钥管理",
			tokenCreate: "新建密钥",
			tokenCreated: "已创建 ✓",
			tokenCreateHint: "名称必填；额度 0 表示不限。分组可留空（用账户默认组）。",
			tokenName: "名称",
			tokenQuota: "额度(quota)",
			tokenUnlimited: "不限额度",
			tokenGroups: "分组",
			tokenGroupModels: "该分组可用模型",
			tokenGroupWarn: "注意：只有模型支持这个分组时，用此密钥调用才会成功；不在列表里的模型会连不上。",
			tokenShowKey: "完整密钥",
			tokenHideKey: "隐藏密钥",
			tokenEnable: "启用",
			tokenDisable: "禁用",
			tokenDelete: "删除",
			tokenConfirmDelete: "确定删除这个密钥？删除后立即失效，不可恢复。",
			tokenConfirmDeleteShort: "再点一次确认删除",
			tokenFullKey: "完整 Key",
			tokenCopy: "复制",
			redeem: "兑换码 / 礼品码",
			redeemHint: "输入兑换码或礼品码，直接充到当前账户余额。",
			redeemCode: "兑换码",
			redeemSubmit: "兑换",
			redeeming: "兑换中…",
			redeemOk: "兑换成功，余额已更新",
			redeemFail: "兑换失败",
			invite: "邀请奖励",
			trend: "用量趋势",
			byModel: "按模型",
			tokens: "API 令牌",
			topups: "充值记录",
			account: "账户信息",
			noData: "暂无数据",
			partial: "部分数据读取失败",
			cachedFrom: "缓存于",
			days: "天",
			model: "模型",
			quota: "额度",
			count: "次数",
			time: "时间",
			status: "状态",
			amount: "金额",
			noTokens: "没有 API 令牌",
			noTopups: "没有充值记录",
			unlimited: "无限额度",
			notConfigured: "尚未连接账户",
			errorLogin: "连接失败",
			errorData: "读取失败",
			needLoginFirst: "请先在上面填写系统访问令牌",
			spentToday: "今日",
			name: "名称",
			token: "令牌",
			tokens: "tokens",
			spent: "消耗",
			remain: "剩余",
		};

		const EN = {
			nav: "linksub usage",
			intro: "Your linksub.fun account: balance, spend and request log, read directly from the panel API on this device.",
			loginTitle: "Connect account",
			loginHint:
				"Paste your linksub.fun system access token once (console → Personal settings → System access token). It is stored on this device only; you can clear it here at any time. Password login is no longer supported: the site added a human verification to it on 2026-11-13.",
			username: "Username",
			accessToken: "System access token",
			save: "Save & verify",
			saving: "Verifying…",
			saved: "Connected",
			clear: "Clear token",
			clearing: "Clearing…",
			cleared: "Cleared",
			refresh: "Refresh",
			refreshing: "Refreshing…",
			remaining: "Remaining",
			used: "Used",
			total: "All-time",
			today: "Today",
			requests: "Requests",
			group: "Group",
			groupRatio: "Ratio",
			groupRatioCard: "Group billing ratios",
			groupRatioHint: "Live from /api/pricing · ascending (cheaper first)",
			groupRatioSnapshot: "Live read failed; showing last good snapshot",
			groupRatioUnavailable: "Ratio endpoint unavailable (/api/pricing)",
			groupRatioDefault: "default ×1",
			groupRatioUsed: "used",
			groupRatioNote: "Site note",
			groupModels: "Models",
			groupExpand: "Show",
			groupCollapse: "Hide",
			groupNoModels: "Site did not return a model list for this group",
			modelCount: "models",
			modelFee: "Pricing",
			modelRatioIn: "Input ratio",
			modelRatioOut: "Output ratio",
			modelPrice: "Price ($/M)",
			modelQuotaType: "Ratio-based",
			modelQuotaTypePrice: "Price-based",
			modelNoFee: "Site did not return pricing",
			modelDynamicFee: "Dynamic billing",
			modelInputWeight: "Input weight",
			modelOutputWeight: "Output weight",
			modelCacheWeight: "Cache read",
			modelExpr: "Billing formula",
			modelPerf: "Performance (24h)",
			modelLatency: "Avg latency",
			modelSuccess: "Success rate",
			modelTps: "Throughput",
			modelNoPerf: "No performance data",
			modelPerfHint: "Lower weight = cheaper; lower latency and higher success/throughput = better. Actual price: see panel.",
			modelFees: "Model pricing",
			modelFeesHint: "Input/output price by group. NO.1+ = value ranking (speed^0.8 × uptime ÷ price; faster & cheaper ranks higher)",
			inputPrice: "Input",
			outputPrice: "Output",
			groupRatioShort: "Group ratio",
			perMillion: "/1M",
			noPrice: "—",
			sortCheapest: "Cheapest first",
			sortFastest: "By latency",
			sortSuccess: "By success rate",
			tokenManage: "Key management",
			tokenCreate: "New key",
			tokenCreated: "Created ✓",
			tokenCreateHint: "Name required; quota 0 = unlimited. Groups optional (uses account default).",
			tokenName: "Name",
			tokenQuota: "Quota",
			tokenUnlimited: "Unlimited",
			tokenGroups: "Groups",
			tokenGroupModels: "Models available in this group",
			tokenGroupWarn: "Note: a call succeeds only if the model supports this group; models not listed here will fail to connect.",
			tokenShowKey: "Full key",
			tokenHideKey: "Hide key",
			tokenEnable: "Enable",
			tokenDisable: "Disable",
			tokenDelete: "Delete",
			tokenConfirmDelete: "Delete this key? It stops working immediately and cannot be restored.",
			tokenConfirmDeleteShort: "Tap again to confirm delete",
			tokenFullKey: "Full key",
			tokenCopy: "Copy",
			redeem: "Redeem / gift code",
			redeemHint: "Enter a redemption or gift code to top up the current account.",
			redeemCode: "Code",
			redeemSubmit: "Redeem",
			redeeming: "Redeeming…",
			redeemOk: "Redeemed, balance updated",
			redeemFail: "Redemption failed",
			invite: "Referral credit",
			trend: "Usage trend",
			byModel: "By model",
			tokens: "API keys",
			topups: "Top-ups",
			account: "Account",
			noData: "No data",
			partial: "Some sections failed",
			cachedFrom: "cached",
			days: "days",
			model: "Model",
			quota: "Quota",
			count: "Calls",
			time: "Time",
			status: "Status",
			amount: "Amount",
			noTokens: "No API keys",
			noTopups: "No top-ups",
			unlimited: "Unlimited",
			notConfigured: "Not connected",
			errorLogin: "Connect failed",
			errorData: "Read failed",
			needLoginFirst: "Paste your system access token above first",
			spentToday: "today",
			name: "Name",
			token: "Key",
			tokens: "tokens",
			spent: "Spent",
			remain: "Left",
		};

		// ─────────────────────────── 样式 ───────────────────────────

		/**
		 * 全部样式内联成对象。**只用主题 token**（`--dsw-*`），这样深色模式和
		 * 别人换的主题都能自动跟着变；写死颜色会在深色下变成一片看不清。
		 */
		const css = {
			section: { display: "flex", flexDirection: "column", gap: 14, padding: "2px 0 20px" },
			intro: { margin: 0, fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-tertiary)" },
			card: {
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: "var(--dsw-radius-md)",
				background: "var(--dsw-alias-bg-layer-1)",
				padding: "12px 14px",
			},
			cardTitle: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 8,
				margin: "0 0 10px",
				fontSize: 12,
				fontWeight: 600,
				color: "var(--dsw-alias-label-secondary)",
			},
			hero: {
				display: "flex",
				flexDirection: "column",
				gap: 10,
				borderRadius: "var(--dsw-radius-md)",
				border: "0.5px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-fill-l1)",
				padding: "14px 16px",
			},
			heroLabel: { fontSize: 11, letterSpacing: ".04em", color: "var(--dsw-alias-label-tertiary)" },
			heroValue: {
				fontSize: 32,
				lineHeight: "38px",
				fontWeight: 600,
				fontVariantNumeric: "tabular-nums",
				color: "var(--dsw-alias-label-primary)",
			},
			heroRaw: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)", fontVariantNumeric: "tabular-nums" },
			grid: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 },
			stat: {
				display: "flex",
				flexDirection: "column",
				gap: 2,
				borderRadius: "var(--dsw-radius-sm)",
				background: "var(--dsw-alias-fill-l1)",
				padding: "9px 11px",
			},
			statLabel: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" },
			statValue: {
				fontSize: 17,
				fontWeight: 600,
				fontVariantNumeric: "tabular-nums",
				color: "var(--dsw-alias-label-primary)",
			},
			statSub: { fontSize: 10, color: "var(--dsw-alias-label-tertiary)", fontVariantNumeric: "tabular-nums" },
			row: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, padding: "4px 0", fontSize: 12 },
			rowLabel: { color: "var(--dsw-alias-label-tertiary)" },
			rowValue: {
				color: "var(--dsw-alias-label-primary)",
				textAlign: "right",
				wordBreak: "break-all",
				fontVariantNumeric: "tabular-nums",
			},
			mono: { fontFamily: "var(--dsw-font-mono)", fontSize: 11 },
			input: {
				boxSizing: "border-box",
				width: "100%",
				height: 34,
				padding: "0 10px",
				fontSize: 13,
				color: "var(--dsw-alias-label-primary)",
				background: "var(--dsw-alias-bg-layer-2)",
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: "var(--dsw-radius-sm)",
				outline: "none",
			},
			field: { display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 },
			fieldLabel: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" },
			actions: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" },
			button: {
				height: 32,
				padding: "0 14px",
				fontSize: 12,
				fontWeight: 500,
				borderRadius: "var(--dsw-radius-sm)",
				border: "0.5px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-button-elevated-fill)",
				color: "var(--dsw-alias-label-primary)",
				cursor: "pointer",
			},
			primary: {
				color: "var(--dsw-alias-label-primary-inverted)",
				background: "var(--dsw-alias-button-primary-fill)",
				border: "0.5px solid var(--dsw-alias-button-primary-fill)",
			},
			okButton: {
				color: "var(--dsw-alias-label-primary-inverted)",
				background: "var(--dsw-alias-state-success-primary)",
				border: "0.5px solid var(--dsw-alias-state-success-primary)",
			},
			danger: {
				color: "var(--dsw-alias-state-error-primary)",
				border: "0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent)",
			},
			message: { fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" },
			error: { fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-state-error-primary)" },
			warn: { fontSize: 11, lineHeight: "17px", color: "var(--dsw-alias-state-warn-primary)" },
			empty: { margin: 0, fontSize: 12, color: "var(--dsw-alias-label-tertiary)" },
			list: { display: "flex", flexDirection: "column", gap: 1 },
			barRow: { display: "flex", alignItems: "center", gap: 8, fontSize: 11, padding: "3px 0" },
			barLabel: {
				flex: "0 0 34%",
				minWidth: 0,
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap",
				color: "var(--dsw-alias-label-secondary)",
			},
			barTrack: { flex: 1, height: 6, borderRadius: 3, background: "var(--dsw-alias-fill-l2)", overflow: "hidden" },
			barFill: { height: "100%", borderRadius: 3, background: "var(--dsw-alias-brand-primary)" },
			barValue: {
				flex: "0 0 auto",
				minWidth: 62,
				textAlign: "right",
				fontVariantNumeric: "tabular-nums",
				color: "var(--dsw-alias-label-primary)",
			},
			// ⚠️ 必须 alignItems:"stretch"（默认值）。
			//    以前写 flex-end，而每列是「柱 + 横轴标签」的 flex column：有标签的列整体
			//    被顶高，柱子跟着往上窜，于是「有字的地方柱子高」—— 那是布局假象，不是数据。
			//    现在每条 chartCol 撑满整高（justifyContent:flex-end 让柱子贴底），
			//    标签用固定高度的 chartAxis 区，所有柱子从同一条基线起量。
			chart: { display: "flex", alignItems: "stretch", gap: 2, height: 76, overflowX: "auto" },
			segmented: { display: "inline-flex", gap: 2, padding: 2, borderRadius: 8, background: "var(--dsw-alias-fill-l2)" },
			segment: {
				padding: "4px 8px",
				fontSize: 11,
				border: "none",
				borderRadius: 6,
				background: "transparent",
				color: "var(--dsw-alias-label-secondary)",
				cursor: "pointer",
			},
			// ⚠️ 选中态字色必须跟着主题反转，不能写死 #fff：
			//    --dsw-alias-brand-primary 浅色主题是近黑(#0f1115)、深色主题是近白(#f9fafb)，
			//    写死白字在深色模式下就是「白底白字」，1 天 / 7 天 / 30 天 整块看不见。
			//    label-primary-inverted 与上面 primary 按钮用的是同一对前景色（浅色 #fff、深色 #353638）。
			segmentOn: { background: "var(--dsw-alias-brand-primary)", color: "var(--dsw-alias-label-primary-inverted)" },
			chartWrap: { display: "flex", alignItems: "flex-start", gap: 6 },
			chartYAxis: { display: "flex", flexDirection: "column", justifyContent: "space-between", height: 76, flex: "0 0 auto" },
			chartYTick: {
				fontSize: 9,
				lineHeight: "12px",
				color: "var(--dsw-alias-label-tertiary)",
				fontVariantNumeric: "tabular-nums",
				textAlign: "right",
				minWidth: 30,
			},
			chartMain: { flex: 1, minWidth: 0 },
			chartXLabel: {
				// 固定高度：有没有文字都占这一格，保证同一行所有柱子基线一致。
				// 交给对象自身的 height 会随内容变化，所以这里写死 lineHeight 且不设 height，
				// 由 .chartAxis 统一占位。
				fontSize: 8,
				lineHeight: "12px",
				color: "var(--dsw-alias-label-tertiary)",
				whiteSpace: "nowrap",
				fontVariantNumeric: "tabular-nums",
			},
			chartCol: {
				display: "flex",
				flexDirection: "column",
				justifyContent: "flex-end",
				alignItems: "center",
				gap: 3,
				flex: "0 0 auto",
				minWidth: 5,
				height: "100%",
			},
			chartBar: { width: 7, borderRadius: 2, background: "var(--dsw-alias-brand-primary)", minHeight: 2 },
			chartBarZero: { width: 7, borderRadius: 2, background: "var(--dsw-alias-fill-l2)", height: 2 },
			table: { width: "100%", borderCollapse: "collapse", fontSize: 11 },
			th: {
				textAlign: "left",
				fontWeight: 500,
				color: "var(--dsw-alias-label-tertiary)",
				padding: "4px 6px 4px 0",
				borderBottom: "0.5px solid var(--dsw-alias-border-l1)",
			},
			td: {
				padding: "5px 6px 5px 0",
				borderBottom: "0.5px solid var(--dsw-alias-border-l1)",
				color: "var(--dsw-alias-label-primary)",
				verticalAlign: "top",
			},
			tdNum: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
			scroll: { maxHeight: 260, overflowY: "auto" },
			pill: {
				display: "inline-flex",
				alignItems: "center",
				gap: 4,
				fontSize: 10,
				lineHeight: "16px",
				padding: "0 6px",
				borderRadius: 8,
				background: "var(--dsw-alias-fill-l2)",
				color: "var(--dsw-alias-label-secondary)",
			},
			ok: { color: "var(--dsw-alias-state-success-primary)", fontSize: 11 },
			off: { color: "var(--dsw-alias-label-tertiary)", fontSize: 11 },
			// 分组行里的「展开/收起」小按钮：比整行可点更明确，也不和行内其它列抢点击。
			linkButton: {
				padding: "0 6px",
				fontSize: 11,
				lineHeight: "18px",
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: 6,
				background: "var(--dsw-alias-fill-l2)",
				color: "var(--dsw-alias-label-secondary)",
				cursor: "pointer",
				whiteSpace: "nowrap",
			},
			modelPanel: {
				padding: "6px 8px 8px",
				background: "var(--dsw-alias-fill-l1)",
				borderRadius: "var(--dsw-radius-sm)",
			},
			modelRow: {
				display: "flex",
				flexDirection: "column",
				gap: 3,
				padding: "5px 0",
				borderBottom: "0.5px solid var(--dsw-alias-border-l1)",
			},
			modelTitle: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 8,
				fontSize: 11,
				color: "var(--dsw-alias-label-primary)",
				cursor: "pointer",
			},
			modelName: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
			modelFeeLine: { fontSize: 10, color: "var(--dsw-alias-label-tertiary)", fontVariantNumeric: "tabular-nums" },
			clickableTitle: { cursor: "pointer", userSelect: "none" },
			inputWrap: { position: "relative" },
			groupPicker: { position: "relative", flex: "1 1 100px", minWidth: 90 },
			groupPickerBtn: {
				boxSizing: "border-box",
				width: "100%",
				height: 34,
				padding: "0 10px",
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				fontSize: 13,
				color: "var(--dsw-alias-label-primary)",
				background: "var(--dsw-alias-bg-layer-2)",
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: "var(--dsw-radius-sm)",
				cursor: "pointer",
			},
			groupPickerList: {
				position: "absolute",
				left: 0,
				right: 0,
				top: "100%",
				marginTop: 2,
				maxHeight: 220,
				overflowY: "auto",
				zIndex: 20,
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: "var(--dsw-radius-sm)",
				background: "var(--dsw-alias-bg-layer-2)",
				padding: 2,
			},
			groupPickerItem: {
				padding: "6px 8px",
				fontSize: 12,
				borderRadius: 4,
				cursor: "pointer",
				color: "var(--dsw-alias-label-primary)",
			},
			groupPickerItemOn: { background: "var(--dsw-alias-fill-l2)" },
			inputHintOk: { color: "var(--dsw-alias-state-success-primary)" },
			inputHintBad: { color: "var(--dsw-alias-state-error-primary)" },
			redeemResult: {
				fontSize: 11,
				lineHeight: "16px",
				maxWidth: "70%",
				wordBreak: "break-all",
				fontWeight: 500,
			},
			modelBrief: { flex: 1, minWidth: 0, fontSize: 10, color: "var(--dsw-alias-label-tertiary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
			modelDetail: {
				marginTop: 6,
				padding: "6px 8px",
				borderRadius: 6,
				background: "var(--dsw-alias-bg-layer-2)",
			},
			modelExpr: {
				fontSize: 10,
				lineHeight: "15px",
				color: "var(--dsw-alias-label-tertiary)",
				fontFamily: "var(--dsw-font-mono)",
				wordBreak: "break-all",
				paddingTop: 4,
			},
			modelPerfTitle: {
				marginTop: 6,
				paddingTop: 6,
				borderTop: "0.5px solid var(--dsw-alias-border-l1)",
				fontSize: 10,
				fontWeight: 600,
				color: "var(--dsw-alias-label-secondary)",
			},
			keyMono: {
				fontFamily: "var(--dsw-font-mono)",
				fontSize: 11,
				wordBreak: "break-all",
				color: "var(--dsw-alias-state-success-primary)",
			},
			rankGold: { color: "#C9A227", fontWeight: 700, whiteSpace: "nowrap" },
			rankSilver: { color: "#9AA0A6", fontWeight: 700, whiteSpace: "nowrap" },
			rankBronze: { color: "#C77B3C", fontWeight: 700, whiteSpace: "nowrap" },
			rankPlain: { color: "var(--dsw-alias-label-tertiary)", whiteSpace: "nowrap" },
			rankPeriod: { fontSize: 10, color: "var(--dsw-alias-label-tertiary)", fontVariantNumeric: "tabular-nums" },
			tokenRow: { padding: "7px 0", borderBottom: "0.5px solid var(--dsw-alias-border-l1)" },
			tokenRowHead: { display: "flex", alignItems: "center", gap: 6, fontSize: 12, flexWrap: "wrap" },
			tokenBtns: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 },
			groupRow: { padding: "5px 0", borderBottom: "0.5px solid var(--dsw-alias-border-l1)" },
			groupHead: { display: "flex", alignItems: "center", gap: 8, fontSize: 11 },
			groupName: {
				flex: 1,
				minWidth: 0,
				display: "flex",
				alignItems: "center",
				gap: 6,
				color: "var(--dsw-alias-label-primary)",
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap",
			},
			groupNote: {
				flex: "0 1 30%",
				minWidth: 0,
				textAlign: "right",
				color: "var(--dsw-alias-label-tertiary)",
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap",
			},
			skeleton: {
				height: 12,
				borderRadius: 6,
				background: "var(--dsw-alias-fill-l2)",
				margin: "6px 0",
			},
			skeletonCard: {
				border: "0.5px solid var(--dsw-alias-border-l2)",
				borderRadius: "var(--dsw-radius-md)",
				background: "var(--dsw-alias-bg-layer-1)",
				padding: "14px",
				display: "flex",
				flexDirection: "column",
				gap: 10,
			},
			skeletonBar: { height: 10, borderRadius: 5, background: "var(--dsw-alias-fill-l2)" },
			skeletonPulse: { animation: "dsh-linksub-pulse 1.2s ease-in-out infinite" },
			skeletonKeyframes: "@keyframes dsh-linksub-pulse{0%,100%{opacity:.45}50%{opacity:1}}",
		};

		// ─────────────────────────── 小工具 ───────────────────────────

		/**
		 * 回看范围的快选项。
		 *
		 * ⚠️ 面板（new-api）的日志接口是**按天**查询的，`/api/data/self` 也天粒度，
		 * 所以「几小时内」这种范围上游给不了 —— 能精确到 1 天，再细就是 0 根柱子。
		 * 想看小时级看哪：选 1 天，趋势图会自动切成**按小时**的 24 根柱子
		 * （宿主半 `shapeQuotaData` 的 bucket='hour'）。
		 */
		const RANGE_PRESETS = [
			{ days: 1, label: "1 天" },
			{ days: 7, label: "7 天" },
			{ days: 30, label: "30 天" },
		];

		/** 默认回看天数：1 天（和「今天用了多少」这个日常问题对齐）。 */
		const DEFAULT_DAYS = 1;

		/** `1` → `近 1 天`；`1.5` 只可能在小时粒度下被算出，所以整点天数更直观。 */
		function rangeLabel(days) {
			const n = Number(days) || DEFAULT_DAYS;
			return `近 ${n} 天`;
		}

		/**
		 * 面板显示单位的符号。
		 *
		 * ⚠️ 站点 `quota_display_type=USD` 时，面板显示的是**人民币符号 + 美元面值**
		 * （官网余额写 ¥6.62），所以这里按「显示哪种货币」挑符号，而不是按「这个数是
		 * 美元还是人民币」挑 —— `usd` 这个函数名是历史包袱，数值其实一直是**显示面值**。
		 * 旧版一律写 `$`，于是同一个 ¥6.62 在不同卡片上时而 ¥ 时而 $。
		 */
		function unitSymbol(currency) {
			const unit = String(currency ?? "").toUpperCase();
			if (unit === "USD") return "$";
			return "¥"; // CNY / CUSTOM
		}

		/** 两位小数；余额常小到 0.003，所以小额时给 4 位。符号跟着显示单位走。 */
		function usd(value, currency) {
			const sign = unitSymbol(currency);
			const n = Number(value) || 0;
			if (n === 0) return `${sign}0.00`;
			if (Math.abs(n) < 0.01) return `${sign}${n.toFixed(4)}`;
			return `${sign}${n.toFixed(2)}`;
		}

		/** 人民币两位小数。**只用于实付金额**（充值记录里的 money 本身就是人民币）。 */
		function cny(value) {
			const n = Number(value) || 0;
			if (n === 0) return "¥0.00";
			if (Math.abs(n) < 0.01) return `¥${n.toFixed(4)}`;
			return `¥${n.toFixed(2)}`;
		}

		/**
		 * 按**面板自己的显示单位**格式化金额。
		 *
		 * 站点的 `quota_display_type` 决定面板显示什么：本站是 `USD`，
		 * 官网写「余额 $6.62」，这里就必须也写 $6.62（旧版一律折成 ¥，多乘了 7.3，
		 * 显示成 ¥48.31，看起来像是钱不见了）。`data.priceRatio` 由宿主半按
		 * new-api 的规则算好（USD → 1，CNY → usd_exchange_rate），这里只挑符号。
		 */
		function money(value, currency) {
			return usd(value, currency);
		}

		/** 千分位整数。 */
		function int(value) {
			return (Number(value) || 0).toLocaleString("zh-CN");
		}

		/**
		 * 分组计费倍率 → `×0.2` 这样的短串；没匹配到就 `—`。
		 *
		 * ⚠️ 这个倍率和「quota/$ 换算倍率」（500000）完全无关，别复用那个字段名。
		 * 分组名按站点返回的原样精确匹配（中文、括号、全角都要一致）。
		 */
		function ratioText(rows, group) {
			const hit = rows.find((r) => r.group === group);
			return hit === undefined || !Number.isFinite(Number(hit.ratio)) ? "—" : `×${Number(hit.ratio)}`;
		}

		/** 价格单元格：单一价格。 */
		function priceCell(React, m, which, t) {
			return React.createElement(
				"td",
				{ style: { ...css.td, ...css.tdNum, textAlign: "right" } },
				fmtPrice(which === 'in' ? m.inputPrice : m.outputPrice, t),
			);
		}

		/** 价格格式化：去掉浮点尾数，最多 4 位小数（0.08 而非 0.0800000000001）。 */
		function fmtPrice(v, t) {
			if (v === null || v === undefined || !Number.isFinite(Number(v))) return t("noPrice");
			const n = Number(v);
			return `${Number(n.toFixed(4))} ${t("perMillion")}`;
		}

		/**
		 * 性价比评分（借鉴业界「速度^0.8 / 价格」，适配本站数据）。
		 * 本站无模型能力分（不做编造），只用真实可得的价格与性能：
		 *   分数 = 速度^0.8 × 可用率 / (综合成本 × 延迟惩罚)
		 *   综合成本 = 输入价×0.3 + 输出价×0.7（输出贵且用量大）
		 *   延迟惩罚 = 1 + 延迟秒/20（慢的模型轻微降分）
		 * 分数越高越划算。缺价格/性能的模型得 -1 排最后。
		 */
		function valueScore(m) {
			const inP = Number(m?.inputPrice);
			const outP = Number(m?.outputPrice);
			const cost = (Number.isFinite(inP) ? inP : 0) * 0.3 + (Number.isFinite(outP) ? outP : 0) * 0.7;
			const perf = m?.perf ?? {};
			const tps = Number(perf.tps);
			const sr = Number(perf.successRate);
			const lat = Number(perf.latencyMs);
			if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(tps) || tps <= 0) return -1;
			const goodSr = Number.isFinite(sr) && sr > 0 ? sr / 100 : 0.9;
			const latPenalty = 1 + (Number.isFinite(lat) && lat > 0 ? lat / 1000 / 20 : 0);
			return (Math.pow(tps, 0.8) * goodSr) / (cost * latPenalty);
		}

		/**
		 * 全局性价比排名：把**所有分组的所有模型**摊平成一个大榜（跨组统一排名）。
		 * 一个模型出现在 N 个分组 → 占 N 个名额。按峰时价格计算，不区分谷时。
		 * 返回 Map<"模型名|组名", {rank, score}>。
		 */
		function buildGlobalRanks(groupRows, t) {
			const entries = [];
			for (const g of groupRows) {
				const groupName = g.group;
				for (const m of (Array.isArray(g.models) ? g.models : [])) {
					entries.push({ key: `${m.name}|${groupName}`, m });
				}
			}
			entries.forEach((e) => { e.score = valueScore(e.m); });
			entries.sort((a, b) => b.score - a.score || a.m.name.localeCompare(b.m.name, "zh"));
			const map = new Map();
			entries.forEach((e, i) => map.set(e.key, { rank: i, score: e.score, total: entries.length }));
			return map;
		}

		/** 全局排名徽标：从 rankMap 取该模型在该组的名次（单一 NO.x）。 */
		function rankBadge(React, m, groupName, rankMap) {
			const hit = rankMap.get(`${m.name}|${groupName}`);
			if (!hit) return React.createElement("span", { style: css.rankPlain }, "—");
			const rank = hit.rank;
			const style = rank === 0 ? css.rankGold : rank === 1 ? css.rankSilver : rank === 2 ? css.rankBronze : css.rankPlain;
			return React.createElement("span", { style }, `NO.${rank + 1}`);
		}

		/** 某分组的可用模型名（简写）数组。 */
		function groupModels(groupRows, groupName) {
			const g = (Array.isArray(groupRows) ? groupRows : []).find((x) => x.group === groupName);
			return Array.isArray(g?.models) ? g.models.map((m) => shortModel(m.name)) : [];
		}

		/** 模型名简写：去掉常见厂商/版本噪声后缀，让展开后的列表排得下。
		 * 只在显示层缩短，title 上仍保留全名；匹配不到就原样返回。
		 * 例：`deepseek-v4.1-flash` → `ds-v4.1-flash`，`gpt-5` 保持不动。
		 */
		function shortModel(name) {
			let s = String(name ?? "");
			const rules = [
				[/^deepseek[-_]/i, "ds-"],
				[/^claude[-_]/i, "cl-"],
				[/^gemini[-_]/i, "gm-"],
				[/^gpt[-_]?/i, "gpt-"],
			];
			for (const [re, to] of rules) s = s.replace(re, to);
			return s.length > 28 ? s.slice(0, 27) + "…" : s;
		}

		/** epoch 秒 → `MM-DD HH:mm`。**用本地时区**，不用 UTC。 */
		function stamp(epochSeconds) {
			const n = Number(epochSeconds) || 0;
			if (n <= 0) return "—";
			const d = new Date(n * 1000);
			const pad = (v) => String(v).padStart(2, "0");
			return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		}

		/** 相对时间：`3 分钟前`。让「数据多旧」一眼看出来。 */
		function ago(ms) {
			const delta = Date.now() - Number(ms || 0);
			if (!Number.isFinite(delta) || delta < 0) return "";
			const min = Math.floor(delta / 60000);
			if (min < 1) return "刚刚";
			if (min < 60) return `${min} 分钟前`;
			const hour = Math.floor(min / 60);
			if (hour < 24) return `${hour} 小时前`;
			return `${Math.floor(hour / 24)} 天前`;
		}

		/**
		 * 单次请求的**硬超时**。
		 *
		 * ⚠️ 没有它的时候，只要这一跳（页面 → 引擎）不回话，`busy` 就一直不落地，
		 *    界面所有按钮都停在 `disabled` 上 —— 表现就是「点什么都没反应、卡住」，
		 *    而且永远等不到错误提示。有超时至少能报错、能把按钮放回来。
		 *    30s 是留给「引擎刚起、上游在重试」的余量：正常一次只要几百毫秒。
		 */
		const REQUEST_TIMEOUT_MS = 30000;

		/**
		 * 把一行诊断写进宿主半的 `diag.log`。
		 *
		 * ⚠️ 用**裸 fetch**，不走 {@link call}：否则 call 里的上报又触发上报，自己咬自己。
		 * ⚠️ 一律吞掉异常：诊断坏了不许影响界面。
		 */
		function diag(tag, text) {
			try {
				window
					.fetch(BASE + "/diag", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ tag, text }),
						cache: "no-store",
					})
					.catch(() => {});
			} catch {
				// 忽略：诊断通道不可用（旧版宿主还没有 /diag）时保持静音。
			}
		}

		/** 统一的 GET/POST。失败时抛出**上游给的人话**，而不是 `HTTP 500`。 */
		async function call(method, path, body) {
			const init = { method, cache: "no-store", headers: {} };
			if (body !== undefined) {
				init.headers["content-type"] = "application/json";
				init.body = JSON.stringify(body);
			}
			const startedAt = Date.now();
			const canAbort = typeof AbortController === "function";
			const controller = canAbort ? new AbortController() : null;
			if (controller) init.signal = controller.signal;
			const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
			try {
				const res = await window.fetch(BASE + path, init);
				let json;
				try {
					json = await res.json();
				} catch {
					throw new Error(`HTTP ${res.status}`);
				}
				if (json?.ok !== true) {
					throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
				}
				diag("web", `${method} ${path} ok ${Date.now() - startedAt}ms`);
				return json;
			} catch (e) {
				const ms = Date.now() - startedAt;
				if (e && e.name === "AbortError") {
					diag("web", `${method} ${path} 超时 ${ms}ms（>${REQUEST_TIMEOUT_MS}ms）`);
					throw new Error(`请求超时：${Math.round(ms / 1000)} 秒没有回应（引擎或上游卡住了）`);
				}
				diag("web", `${method} ${path} 失败 ${ms}ms：${String((e && e.message) || e)}`);
				throw e;
			} finally {
				if (timer) clearTimeout(timer);
			}
		}

		// ─────────────────────────── 组件片段 ───────────────────────────

		/** 一个统计格子：标签 / 大数字 / 副行。 */
		function Stat(React, key, label, value, sub) {
			return React.createElement(
				"div",
				{ key, style: css.stat },
				React.createElement("span", { style: css.statLabel }, label),
				React.createElement("span", { style: css.statValue }, value),
				sub === undefined ? null : React.createElement("span", { style: css.statSub }, sub),
			);
		}

		/** 一行「标签 —— 值」。 */
		function Field(React, key, label, value, mono) {
			return React.createElement(
				"div",
				{ key, style: css.row },
				React.createElement("span", { style: css.rowLabel }, label),
				React.createElement("span", { style: mono ? { ...css.rowValue, ...css.mono } : css.rowValue }, value),
			);
		}

		/**
		 * 卡片外壳。`extra` 是标题右侧那枚小胶囊的文字（传 `undefined` 就不显示）；
		 * 卡片内容一律走 `...children`，`null` 会被滤掉，方便条件渲染。
		 */
		function Card(React, key, title, extra, ...children) {
			const children2 = children.filter(Boolean);
			return React.createElement(
				"div",
				{ key, style: css.card },
				React.createElement(
					"div",
					{ style: css.cardTitle },
					React.createElement("span", null, title),
					typeof extra === "string" && extra !== "" ? React.createElement("span", { style: css.pill }, extra) : null,
				),
				...children2,
			);
		}

		/** 横向占比条列表：模型用量、令牌用量都用它。 */
		function BarList(React, key, items, emptyText) {
			if (items.length === 0) {
				return React.createElement("p", { key, style: css.empty }, emptyText);
			}
			const max = Math.max(...items.map((i) => i.value), 1);
			return React.createElement(
				"div",
				{ key, style: css.list },
				...items.map((item, index) =>
					React.createElement(
						"div",
						{ key: `${item.label}-${index}`, style: css.barRow },
						React.createElement("span", { style: css.barLabel, title: item.label }, item.label),
						React.createElement(
							"span",
							{ style: css.barTrack },
							React.createElement("span", {
								style: { ...css.barFill, width: `${Math.max(1, (item.value / max) * 100)}%` },
							}),
						),
						React.createElement("span", { style: css.barValue }, item.text),
					),
				),
			);
		}

		/**
		 * 用量柱状图 —— **带横轴时间标签和纵轴刻度**。
		 *
		 * 之前只有柱子没有任何坐标，看的人无法判断一根柱子对应哪段时间、多高算多少钱，
		 * 等于白画。现在三件东西一起给：
		 *   ① 纵轴：左侧显示 0 / 中值 / 最大值三档刻度（用显示单位，跟别处一致）；
		 *   ② 横轴：柱子下面按宽度自动抽稀时间标签（`MM-DD` 或 `HH:00`）；
		 *   ③ 每根柱子仍然带 `title`，长按/悬停能看精确值。
		 *
		 * @param days - `usage.days`，每项 `{day, usd, count}`。
		 * @param currency - 显示单位（`USD` / `CNY` / `CUSTOM`），决定金额符号。
		 * @param bucket - `hour` 标 `HH:00`；`half`（12 小时格）标 `MM-DD HH:00`；`day` 标 `MM-DD`。
		 */
		function Chart(React, key, days, currency, bucket) {
			if (days.length === 0) return React.createElement("p", { key, style: css.empty }, "—");
			const max = Math.max(...days.map((d) => d.usd), 0.000001);
			const barWidth = days.length > 60 ? 4 : days.length > 31 ? 6 : 7;
			// 标签抽稀：1 天（24 格）标整点、7 天（14 格）标到 `MM-DD HH:00`、
			// 30 天以上只标 `MM-DD`。格子少的时候全标，多了才隔几个标一个。
			const every = days.length <= 8 ? 1 : days.length <= 16 ? 2 : Math.ceil(days.length / 8);
			// 桶键只有两种形状：`YYYY-MM-DD` 或 `MM-DD HH:00`，都取「月-日」+ 可选「时:分」。
			const tick = (d) => {
				const text = String(d.day); // `YYYY-MM-DD` 或 `MM-DD HH:00`
				const cut = text.indexOf(" ");
				const date = cut >= 0 ? text.slice(0, cut) : text;
				const time = cut >= 0 ? text.slice(cut + 1) : "";
				if (bucket === "hour") return time; // 24 根：只标 00:00
				if (bucket === "half") return `${date.slice(-5)} ${time}`; // 14 根：10-20 00:00
				return date.slice(-5); // 按天：10-22
			};

			return React.createElement(
				"div",
				{ key, style: css.chartWrap },
				// ── 纵轴刻度 ──
				React.createElement(
					"div",
					{ style: css.chartYAxis },
					...[max, max / 2, 0].map((v, i) =>
						React.createElement("span", { key: `y${i}`, style: css.chartYTick }, compactMoney(v, currency)),
					),
				),
				// ── 柱形区 + 横轴 ──
				React.createElement(
					"div",
					{ style: css.chartMain },
					React.createElement(
						"div",
						{
							style: css.chart,
							// 初始停在**最右侧**：天/格数一多，柱子就横向溢出，
							// 而真正要看的永远是「最近这几格」——默认停最左，等于每次进来
							// 都得往右划一下。见 pinChartToEnd()。
							ref: pinChartToEnd(days),
						},
						...days.map((d, i) =>
							React.createElement(
								"div",
								{
									key: d.day,
									style: { ...css.chartCol, flex: "0 0 auto" },
									title: `${d.day}  ${money(d.usd, currency)}  ${int(d.count)} 次`,
								},
								React.createElement("div", {
									style:
										d.usd > 0
											? { ...css.chartBar, width: barWidth, height: `${Math.max(3, (d.usd / max) * 66)}px` }
											: { ...css.chartBarZero, width: barWidth },
								}),
								// 横轴标签：每 every 根标一个，其余留一个同高度的空格子占位。
								// ⚠️ 空格子必须照样渲染（不能用 null 跳过），否则那一列少了一行、
								//    柱子会比邻居矮一截 —— 就是上一版「有字的地方柱子高」的成因。
								React.createElement(
									"span",
									{ style: css.chartXLabel },
									i % every === 0 ? tick(d) : "\u00a0",
								),
							),
						),
					),
				),
			);
		}

		/**
		 * 返回一个 ref 回调，把柱形图的滚动容器**滚到最右端**（初始位置 = 最新数据）。
		 *
		 * ⚠️ 这里**不用** `useEffect`：`Chart()` 是普通函数而不是组件（被直接当作
		 *    表达式调用，`Chart(React, ...)`），在它内部调 hook 会插进**调用方**的
		 *    hook 序列里；而图表是在 `data !== undefined` 时才被调用的，等于条件
		 *    调用 hook —— 顺序一变 React 直接抛错。所以走 ref 回调。
		 *
		 * ⚠️ 但 ref 回调每次渲染都是新的箭头函数，React 会「先 null、后 el」重挂一次，
		 *    于是**每次重渲染都会触发**。纯滚动（用户手指往左划）不会引发渲染，所以
		 *    平时没事；可一旦有别的状态变了（快选天数、刷新），就会把用户手动划到的
		 *    位置拽回右边。因此在 DOM 节点上记一个「数据签名」，签名没变就不动位置。
		 *
		 * 首次挂载那一帧布局可能还没算完，`scrollWidth` 偶尔偏小，所以再补一次
		 * `requestAnimationFrame` 兜底（两帧都执行也只会停在同一个位置，幂等）。
		 */
		function pinChartToEnd(days) {
			return (el) => {
				if (!el) return;
				const first = days.length > 0 ? days[0].day : "";
				const last = days.length > 0 ? days[days.length - 1].day : "";
				const sig = `${days.length}|${first}|${last}`;
				if (el.getAttribute("data-pin") === sig) return;
				el.setAttribute("data-pin", sig);
				const pin = () => {
					el.scrollLeft = el.scrollWidth;
				};
				pin();
				if (typeof requestAnimationFrame === "function") requestAnimationFrame(pin);
			};
		}

		/**
		 * 纵轴刻度用的紧凑金额：`$0.25` / `¥1.2`。刻度位置窄，不再补两位小数。
		 */
		function compactMoney(value, currency) {
			const n = Number(value) || 0;
			if (n === 0) return `${unitSymbol(currency)}0`;
			const abs = Math.abs(n);
			const text = abs >= 10 ? n.toFixed(0) : abs >= 1 ? n.toFixed(1) : n.toFixed(2);
			return `${unitSymbol(currency)}${text}`;
		}

		/** 通用表格。`columns` 是 `[{title, get, num}]`。 */
		function Table(React, key, columns, rows) {
			return React.createElement(
				"div",
				{ key, style: css.scroll },
				React.createElement(
					"table",
					{ style: css.table },
					React.createElement(
						"thead",
						null,
						React.createElement(
							"tr",
							null,
							...columns.map((c) =>
								React.createElement(
									"th",
									{ key: c.title, style: c.num ? { ...css.th, textAlign: "right" } : css.th },
									c.title,
								),
							),
						),
					),
					React.createElement(
						"tbody",
						null,
						...rows.map((row, index) =>
							React.createElement(
								"tr",
								{ key: row.key ?? index },
								...columns.map((c) =>
									React.createElement(
										"td",
										{
											key: c.title,
											style: c.num ? { ...css.td, ...css.tdNum, textAlign: "right" } : css.td,
											title: typeof c.get(row) === "string" ? c.get(row) : undefined,
										},
										c.get(row),
									),
								),
							),
						),
					),
				),
			);
		}

		// ─────────────────────────── 主体 ───────────────────────────

		/**
		 * 分节主体。用 hook 管理「连接状态 / 数据 / 忙碌 / 错误」四件事。
		 *
		 * @param props - 分节给的属性（含 `t`）。
		 * @param scope - 声明过依赖的子 fiber。
		 * @returns React 元素。
		 */
		function usageSection(props, scope) {
			const React = scopeReact;
			const t = typeof props.t === "function" ? props.t : (key) => ZH[key] ?? key;

			const [status, setStatus] = React.useState({ phase: "loading" });
			const [data, setData] = React.useState(undefined);
			const [busy, setBusy] = React.useState("");
			const [error, setError] = React.useState("");
			const [notice, setNotice] = React.useState("");
			const [form, setForm] = React.useState({ token: "" });
			/** 兑换码输入框草稿。 */
			const [redeemCode, setRedeemCode] = React.useState("");
			/** 兑换结果提示：{ok, text}，作为输入框内的只读水印；用户重新输入时清除。 */
			const [redeemResult, setRedeemResult] = React.useState(null);
			/** 新建密钥成功后，按钮临时显示「已创建 ✓」。 */
			const [tokenCreated, setTokenCreated] = React.useState(false);
			/** 自定义分组下拉是否展开（代替原生 select，避免弹系统框）。 */
			const [groupPickerOpen, setGroupPickerOpen] = React.useState(false);
			/** 新建面板里展开看价格的分组（Set<组名>）。 */
			const [feesGroups, setFeesGroups] = React.useState(() => new Set());
			/** 展开完整 key 的令牌 ID 集合 + 各 ID 的 key 文本。 */
			const [shownKeys, setShownKeys] = React.useState(() => ({}));
			/** 新建令牌表单 + 分组倍率参考，默认折叠。 */
			const [tokenCreateOpen, setTokenCreateOpen] = React.useState(false);
			/** 新建令牌表单。 */
			const [tokenForm, setTokenForm] = React.useState({ name: "", quota: "0", groups: "" });
			/** 删除密钥的二次确认：记下待删的 id（字符串）；第一次点只标记，第二次点才真删。 */
			const [pendingDelete, setPendingDelete] = React.useState("");
			/** 二次确认的超时定时器：几秒不确认自动取消，避免误留删除态。 */
			const pendingDeleteTimer = React.useRef(null);
			React.useEffect(() => () => {
				if (pendingDeleteTimer.current) clearTimeout(pendingDeleteTimer.current);
			}, []);
			// 回看范围：默认 1 天；快选 1 / 3 / 7 / 30 天，另有自定义天数输入框。
			const [days, setDays] = React.useState(DEFAULT_DAYS);
			/** 自定义天数的输入框草稿，回车或失焦才生效，避免每敲一个字就拉一次上游。 */
			const [customDays, setCustomDays] = React.useState("");
			/** 诊断面板：展开状态 + 拉回来的日志文本（出问题时老板自己点开就能看）。 */
			const [diagOpen, setDiagOpen] = React.useState(false);
			const [diagText, setDiagText] = React.useState("");
			/**
			 * 金额的「显示单位」。
			 *
			 * 数据里自带 `currency`（宿主半按面板的 quota_display_type 算），
			 * 这里**只认数据**。⚠️ 不要再从 snapshot 兜底：React 的 setState 若被更新函数
			 * 返回，会被当成 updater 调用传入旧值，兜底会把单位钉死成初始值。
			 */
			const unitOf = (d) => d?.currency;

			/** 读连接状态（不联网，秒回）。 */
			const loadStatus = React.useCallback(() => {
				call("GET", "/status")
					.then((res) => setStatus({ phase: "ready", ...res }))
					.catch((e) => setStatus({ phase: "error", message: String(e?.message ?? e) }));
			}, []);

			React.useEffect(() => {
				loadStatus();
			}, [loadStatus]);

			// 每次进入分节记一行：配合宿主半的「插件已挂载」行，能看出「页面重挂了几次、
			// 是不是冷启动第一次进来就这样」。
			React.useEffect(() => {
				const where = typeof window !== "undefined" && window.location ? window.location.host : "?";
				diag("ui", `进入分节（${where}）`);
			}, []);

			/**
			 * 把快照放进 ref：`loadData` 需要它来做「失败兜底」，
			 * 但**不能**把整个 `status` 写进依赖 —— 那会让 loadData 每次 setStatus
			 * 都换身份，连带把启动 effect 再触发一次，白白多打一遍上游。
			 */
			const snapshotRef = React.useRef(undefined);
			snapshotRef.current = status.snapshot;
			/** 当前选中的回看天数，也走 ref —— `loadData` 的身份必须稳定。 */
			const daysRef = React.useRef(days);
			daysRef.current = days;

			/** 读数据。`force` 传 true 时让宿主半跳过它自己的 60 秒缓存。 */
			const loadData = React.useCallback((force, rangeDays) => {
				const want = rangeDays ?? daysRef.current;
				diag("ui", `拉取数据 days=${want} force=${force ? 1 : 0}`);
				setBusy("data");
				setError("");
				call("GET", `/data?force=${force ? 1 : 0}&days=${rangeDays ?? daysRef.current}`)
					.then((res) => {
						setData(res.data);
						setNotice("");
					})
					.catch((e) => {
						setError(String(e?.message ?? e));
						// 失败时退回「上次成功」：说清这些数字是什么时候的，比一片空白有用。
						const snapshot = snapshotRef.current;
						if (snapshot) {
							setData(snapshot);
							setNotice(`显示的是上次成功获取的数据（${ago(snapshot.fetchedAt)}）`);
						}
					})
					.finally(() => setBusy(""));
			}, []);

			// 连接成功后：① 先把上次快照塞进界面，让真实布局立刻撑起来；② 再拉最新覆盖。
			// 只依赖 configured + phase：不把 data/busy 放进依赖，避免重渲染触发循环。
			const bootedRef = React.useRef(false);
			React.useEffect(() => {
				if (status.phase !== "ready" || !status.configured) return;
				if (bootedRef.current) return;
				bootedRef.current = true;
				// /status 自带上次成功快照：先显示它，用户马上有东西看（不再额外提示，连接区有加载态）。
				// 用函数式 setState 保证只在没有数据时塞入，避免闭包依赖 data。
				if (status.snapshot) {
					setData((cur) => (cur === undefined ? status.snapshot : cur));
				}
				loadData(false);
			}, [status, loadData]);

			// 改天数时立刻按新范围重拉（宿主半的缓存按天数做 key，不会读到旧范围）。
			// 判据是「上次实际用的值」，所以要用一个独立的 ref 记账，不能复用 daysRef。
			const lastDaysRef = React.useRef(days);
			React.useEffect(() => {
				if (lastDaysRef.current === days) return;
				lastDaysRef.current = days;
				if (status.phase === "ready" && status.configured) loadData(false, days);
			}, [days, status, loadData]);

			/** 保存令牌：**先验证后落盘**由宿主半保证（它拿令牌打一次 /api/user/self），
			 *  这里只负责把错误显示出来。 */
			const onSaveToken = React.useCallback(() => {
				if (form.token.trim() === "") {
					setError(t("needLoginFirst"));
					return;
				}
				setBusy("login");
				setError("");
				setNotice("");
				call("POST", "/token", { accessToken: form.token.trim() })
					.then((res) => {
						setNotice(`${t("saved")}：${res.tokenHint}`);
						setForm({ token: "" });
						setData(undefined);
						loadStatus();
					})
					.catch((e) => setError(`${t("errorLogin")}：${String(e?.message ?? e)}`))
					.finally(() => setBusy(""));
			}, [form, loadStatus, t]);

			const onClear = React.useCallback(() => {
				setBusy("clear");
				call("POST", "/disconnect")
					.then(() => {
						setData(undefined);
						setNotice(t("cleared"));
						loadStatus();
					})
					.catch((e) => setError(String(e?.message ?? e)))
					.finally(() => setBusy(""));
			}, [loadStatus, t]);

			/** 使用兑换码 / 礼品码：成功后清缓存重拉，余额立刻刷新。 */
			const onRedeem = React.useCallback(() => {
				const code = redeemCode.trim();
				if (code === "") {
					setRedeemResult({ ok: false, text: t("redeemCode") + "不能为空" });
					return;
				}
				setBusy("redeem");
				setRedeemResult(null);
				call("POST", "/redeem", { key: code })
					.then((res) => {
						setRedeemCode("");
						setRedeemResult({ ok: true, text: res.message || t("redeemOk") });
						loadData(true);
					})
					.catch((e) => {
						setRedeemResult({ ok: false, text: `${t("redeemFail")}：${String(e?.message ?? e)}` });
					})
					.finally(() => setBusy(""));
			}, [redeemCode, loadData, t]);

			/** 查看/隐藏某个令牌的完整 key。key 只在本机内存，不进快照、不落盘。 */
			// 面板展示的完整 key 统一是 `sk-` 开头；上游接口有时返回裸串，这里补齐前缀。
			const withSkPrefix = (k) => {
				const s = String(k ?? "");
				if (!s || s === "—" || s === "…") return s;
				return s.startsWith("sk-") ? s : `sk-${s}`;
			};
			const toggleKey = React.useCallback((id) => {
				const key = String(id);
				if (shownKeys[key]) {
					// 已展开 → 收起（纯本地）
					setShownKeys((prev) => { const n = { ...prev }; delete n[key]; return n; });
					return;
				}
				// 先放一个「读取中」占位，再单独发请求；副作用不进 setState updater。
				setShownKeys((prev) => ({ ...prev, [key]: "…" }));
				call("POST", "/token-key", { id })
					.then((res) => setShownKeys((prev) => ({ ...prev, [key]: withSkPrefix(res.key) || "—" })))
					.catch((e) => {
						setShownKeys((prev) => { const n = { ...prev }; delete n[key]; return n; });
						setError(`${t("tokenFullKey")}：${String(e?.message ?? e)}`);
					});
			}, [shownKeys, t]);

			/** 复制完整 key 到剪贴板：现代 Clipboard API + 旧 execCommand 兜底（WebView 兼容）。 */
			const copyKey = React.useCallback((text) => {
				const value = String(text ?? "");
				if (!value || value === "…" || value === "—") return;
				const done = () => setNotice(t("tokenCopy") + " ✓");
				if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
					navigator.clipboard.writeText(value).then(done).catch(() => fallbackCopy(value, done));
				} else {
					fallbackCopy(value, done);
				}
			}, [t]);

			const refreshAfterToken = React.useCallback(() => {
				setError("");
				// loadData 自己管理 busy/错误/快照回落；loadStatus 刷新连接态。
				// 两者都不返回 promise，所以各自独立触发即可，不串 .then。
				loadData(true);
				loadStatus();
			}, [loadData, loadStatus]);

			const onToggleToken = React.useCallback((id, currentStatus) => {
				diag("ui", `密钥启禁点击 id=${id} from=${currentStatus}`);
				setBusy("token");
				call("POST", "/token-update", { id, status: currentStatus === 1 ? 2 : 1 })
					.then(() => {
						setNotice(currentStatus === 1 ? t("tokenDisable") + " ✓" : t("tokenEnable") + " ✓");
						refreshAfterToken();
					})
					.catch((e) => setError(String(e?.message ?? e)))
					.finally(() => setBusy(""));
			}, [refreshAfterToken, t]);

			const onDeleteToken = React.useCallback((id, name) => {
				diag("ui", `密钥删除点击 id=${id}（${String(pendingDelete) === String(id) ? "二次确认" : "第一次"}）`);
				// ⚠️ 不用 window.confirm：DSH 的 WebView 不弹系统确认框，
				//    confirm 直接返回 false（或被吞掉），函数在这里就 return 了 ——
				//    请求根本发不出去，表现就是「点删除一点反应都没有」。
				//    改成插件自己的二次确认：第一次点把待删项记下来，按钮变「确认删除？」，
				//    再点一次才真的删；几秒内不点自动取消。
				const label = `${id}`;
				if (pendingDelete !== label) {
					setPendingDelete(label);
					setNotice(`${t("tokenConfirmDelete")}（${name || `#${id}`}）`);
					if (pendingDeleteTimer.current) clearTimeout(pendingDeleteTimer.current);
					pendingDeleteTimer.current = setTimeout(() => {
						pendingDeleteTimer.current = null;
						setPendingDelete((cur) => (cur === label ? "" : cur));
					}, 5000);
					return;
				}
				if (pendingDeleteTimer.current) { clearTimeout(pendingDeleteTimer.current); pendingDeleteTimer.current = null; }
				setPendingDelete("");
				setBusy("token");
				call("POST", "/token-delete", { id })
					.then(() => {
						setNotice(t("tokenDelete") + " ✓");
						setShownKeys((prev) => { const n = { ...prev }; delete n[String(id)]; return n; });
						refreshAfterToken();
					})
					.catch((e) => setError(String(e?.message ?? e)))
					.finally(() => setBusy(""));
			}, [pendingDelete, refreshAfterToken, t]);

			const onCreateToken = React.useCallback(() => {
				if (tokenForm.name.trim() === "") {
					setError(t("tokenName") + "不能为空");
					return;
				}
				setBusy("token");
				const quota = Math.max(0, Number(tokenForm.quota) || 0); // 0 = 不限额度
				call("POST", "/token-create", {
					name: tokenForm.name.trim(),
					quota,
					unlimited: quota === 0,
					groups: tokenForm.groups ? [tokenForm.groups] : [],
				})
					.then((res) => {
						setNotice(t("tokenCreate") + " ✓" + (res.message ? `（${res.message}）` : ""));
						setTokenCreated(true);
						setTimeout(() => setTokenCreated(false), 2500);
						setTokenForm({ name: "", quota: "0", groups: "" });
						refreshAfterToken();
					})
					.catch((e) => setError(String(e?.message ?? e)))
					.finally(() => setBusy(""));
			}, [tokenForm, refreshAfterToken, t]);

			const ui = data?.user;
			const nodes = [];

			// 分组倍率相关派生值：兑换/密钥卡片与主看板都要用，提前算好（data 未到时给空值）。
			const groupRows = Array.isArray(data?.groupRatios?.groups) ? data.groupRatios.groups : [];
			// 全局性价比排名（跨所有分组统一算），供分组价格表显示 NO.x。
			const globalRankMap = buildGlobalRanks(groupRows, t);
			const usedGroups = new Set((Array.isArray(data?.tokens) ? data.tokens : []).map((tk) => tk.group).filter(Boolean));
			if (ui) usedGroups.add(ui.group || "default");
			const grSource = String(data?.groupRatios?.source ?? "unavailable");
			const grExtra =
				grSource === "site"
					? `${groupRows.length} 组 · ${stamp(Math.floor((Number(data.groupRatios.fetchedAt) || 0) / 1000))}`
					: grSource === "snapshot"
						? t("groupRatioSnapshot")
						: t("groupRatioUnavailable");

			nodes.push(React.createElement("p", { key: "intro", style: css.intro }, t("intro")));
			if (notice !== "") nodes.push(React.createElement("p", { key: "notice", style: css.message }, notice));

			// ── 连接区 ──
			if (status.phase === "ready" && !status.configured) {
				nodes.push(
					Card(
						React,
						"login",
						t("loginTitle"),
						status.site,
						React.createElement("p", { key: "hint", style: css.intro }, t("loginHint")),
						React.createElement(
							"div",
							{ key: "t", style: { ...css.field, marginTop: 10 } },
							React.createElement("label", { style: css.fieldLabel }, t("accessToken")),
							React.createElement("input", {
								style: css.input,
								// 令牌是机密：用 password 型，别在屏幕上明文晾着。
								type: "password",
								autoComplete: "off",
								spellCheck: false,
								value: form.token,
								onChange: (e) => setForm({ token: e.target.value }),
								onKeyDown: (e) => {
									if (e.key === "Enter") onSaveToken();
								},
							}),
						),
						React.createElement(
							"div",
							{ key: "a", style: css.actions },
							React.createElement(
								"button",
								{ style: { ...css.button, ...css.primary }, disabled: busy !== "", onClick: onSaveToken },
								busy === "login" ? t("saving") : t("save"),
							),
						),
					),
				);
			}

			if (status.phase === "ready" && status.configured) {
				nodes.push(
					Card(
						React,
						"topbar",
						t("loginTitle"),
						text(`${t("saved")} ${status.tokenHint}`),
						React.createElement(
							"div",
							{ style: css.actions },
							// ⚠️ 文案**固定**「刷新」，不再与「刷新中…」来回切。
							//    两个文案字数不同，切换时这排按钮会整体重排；而实际刷新
							//    常常只有几十毫秒，看到的效果就是「闪一下」，比不给反馈更难看。
							//    刷新的结果由右侧那颗「缓存于 …」pill 说明，这里只需保持宽度稳定。
							//    minWidth 按 3 个字预留（14px·2 padding + 3 字），以后真要换回
							//    三字文案也不会再把后面的按钮挤动。
							React.createElement(
								"button",
								{
									style: { ...css.button, ...css.primary, minWidth: 62, textAlign: "center" },
									disabled: busy !== "",
									onClick: () => loadData(true),
								},
								t("refresh"),
							),
							// 天数快选：一排小按钮，当前选中的高亮（比下拉少一次点击，也不用展开菜单）。
							React.createElement(
								"div",
								{ style: css.segmented },
								...RANGE_PRESETS.map((r) =>
									React.createElement(
										"button",
										{
											key: r.days,
											style: { ...css.segment, ...(days === r.days ? css.segmentOn : null) },
											disabled: busy !== "",
											onClick: () => setDays(r.days),
										},
										r.label,
									),
								),
							),
							React.createElement("input", {
								style: { ...css.input, width: 62 },
								type: "number",
								inputMode: "numeric",
								min: 1,
								max: 365,
								placeholder: "天数",
								value: customDays,
								onChange: (e) => setCustomDays(e.target.value),
								onBlur: () => {
									const n = Math.min(365, Math.max(1, Math.round(Number(customDays))));
									if (Number.isFinite(n) && n > 0) setDays(n);
								},
								onKeyDown: (e) => {
									if (e.key !== "Enter") return;
									const n = Math.min(365, Math.max(1, Math.round(Number(customDays))));
									if (Number.isFinite(n) && n > 0) setDays(n);
								},
							}),
							React.createElement(
								"button",
								{ style: { ...css.button, ...css.danger }, disabled: busy !== "", onClick: onClear },
								busy === "clear" ? t("clearing") : t("clear"),
							),
							// 诊断：把宿主半记的 `diag.log` 摊开在界面上 —— 出问题时不用连电脑、
							// 不用翻 App 日志，点一下就能看到「每次请求花了多久、错在哪一步」。
							React.createElement(
								"button",
								{
									style: css.button,
									onClick: () => {
										const next = !diagOpen;
										setDiagOpen(next);
										diag("ui", next ? "打开诊断日志" : "关闭诊断日志");
										if (!next) return;
										setDiagText("读取中…");
										call("GET", "/diag?lines=120")
											.then((res) => {
												const lines = Array.isArray(res.lines) ? res.lines : [];
												setDiagText(lines.length === 0 ? "（还没有日志）" : lines.join("\n"));
											})
											.catch((e) => {
												const msg = String((e && e.message) || e);
												// 宿主半还是旧版本（没有 /diag 路由）时给一句明确的话，
												// 否则「not-found」看着像 bug。
												setDiagText(
													/not-found|404/i.test(msg)
														? "宿主半还是旧版本，重启 App 后诊断日志才会工作。"
														: `读取诊断日志失败：${msg}`,
												);
											});
									},
								},
								diagOpen ? "收起诊断" : "诊断",
							),
							// 忙碌时给一句可见的反馈：否则界面看着和平时一样，点按钮却没反应，
							// 只能说成「卡住」。配合 call() 里的 30 秒硬超时，它不会一直挂着。
							busy === "data" ? React.createElement("span", { style: css.pill }, "加载中…") : null,
							data
								? React.createElement(
										"span",
										{ style: css.pill },
										`${t("cachedFrom")} ${ago(data.fetchedAt)}${data.cached ? " · 缓存" : ""}`,
									)
								: null,
						),
					),
				);
			}

			// 诊断日志面板：等宽小字 + 可滚动。放在连接卡片下面，不打断主看板布局。
			if (diagOpen) {
				nodes.push(
					React.createElement(
						"pre",
						{
							key: "diag",
							style: {
								margin: "0 0 12px",
								padding: 10,
								maxHeight: 260,
								overflow: "auto",
								whiteSpace: "pre-wrap",
								wordBreak: "break-all",
								fontSize: 11,
								lineHeight: 1.5,
								color: "var(--dsw-alias-label-secondary, #888)",
								background: "var(--dsw-alias-bg-secondary, rgba(127,127,127,0.08))",
								borderRadius: 8,
							},
						},
						diagText,
					),
				);
			}

			if (status.phase === "error") {
				nodes.push(React.createElement("p", { key: "serr", style: css.error }, `${t("errorData")}：${status.message}`));
			}

			// 加载中（首次无数据）：放一组骨架卡片占位，避免下面空一大片像卡死。
			if (busy === "data" && data === undefined) {
				const skBar = (w) => React.createElement("div", { style: { ...css.skeletonBar, ...css.skeletonPulse, width: w } });
				nodes.push(
					React.createElement("style", { key: "sk-kf" }, css.skeletonKeyframes),
					React.createElement(
						"div",
						{ key: "sk-hero", style: { ...css.skeletonCard, ...css.skeletonPulse } },
						skBar("30%"),
						React.createElement("div", { style: { ...css.skeletonBar, height: 30, width: "55%" } }),
						skBar("70%"),
					),
					React.createElement(
						"div",
						{ key: "sk-stats", style: css.grid },
						...[0, 1, 2, 3].map((i) =>
							React.createElement(
								"div",
								{ key: i, style: { ...css.skeletonCard, ...css.skeletonPulse } },
								skBar("50%"),
								skBar("80%"),
							),
						),
					),
					React.createElement(
						"div",
						{ key: "sk-card", style: { ...css.skeletonCard, ...css.skeletonPulse } },
						skBar("40%"),
						skBar("100%"),
						skBar("90%"),
						skBar("75%"),
					),
					React.createElement("p", { key: "sk-tip", style: css.intro }, "正在获取账户数据，网络较慢时可能需要十几秒…"),
				);
			}

			if (data !== undefined && ui !== undefined) {
				/** 美元面值 → 显示单位的乘数（宿主半已按面板规则算好，USD 站为 1）。 */
				const ratio = Number(data.priceRatio) > 0 ? Number(data.priceRatio) : 1;
				// ── 余额英雄区：按面板单位主显示，另给原始 quota 作副行 ──
				nodes.push(
					React.createElement(
						"div",
						{ key: "hero", style: css.hero },
						React.createElement("span", { style: css.heroLabel }, t("remaining")),
						React.createElement("span", { style: css.heroValue }, money(ui.remainingCny, unitOf(data))),
						React.createElement(
							"span",
							{ style: css.heroRaw },
							`${int(ui.remainingQuota)} quota（${data.quotaPerUnit.toLocaleString("en-US")} / $1）· 显示单位 ${
								unitOf(data) === "CNY" ? "人民币" : unitOf(data) === "CUSTOM" ? "自定义货币" : "美元"
							}`,
						),
					),
				);

				// ── 关键数字 ──
				nodes.push(
					React.createElement(
						"div",
						{ key: "stats", style: css.grid },
						// 金额一律走 money(...)，符号跟着面板显示单位走 —— 不能直接调 usd()，
						// 那样会漏传单位、又变回 `$`（这就是上一版同一个数时而 ¥ 时而 $ 的原因）。
						Stat(React, "used", t("used"), money(ui.usedUsd * ratio, unitOf(data)), `${int(ui.usedQuota)} quota`),
						Stat(React, "total", t("total"), money(ui.totalUsd * ratio, unitOf(data)), `${int(ui.totalQuota)} quota`),
						Stat(
							React,
							"today",
							t("today"),
							money(data.usage.today.usd * ratio, unitOf(data)),
							`${int(data.usage.today.count)} 次 · ${int(data.usage.today.tokens)} tokens`,
						),
						// 主数字 = **当前范围内**的调用次数（跟着范围变）；
						// `ui.requestCount` 是账户历史总次数，跟选几天无关，只放在小字里。
						Stat(
							React,
							"requests",
							t("requests"),
							int(data.usage.totalCount),
							`累计 ${int(ui.requestCount)} 次 · ${rangeLabel(data.rangeDays)}`,
						),
					),
				);

				// ── 趋势 ──
				nodes.push(
					Card(
						React,
						"trend",
						`${t("trend")} · ${rangeLabel(data.rangeDays)}`,
						money(data.usage.totalUsd * ratio, unitOf(data)),
						Chart(React, "chart", data.usage.days, unitOf(data), data.usage.bucket),
						React.createElement(
							"div",
							{ key: "legend", style: { ...css.heroRaw, marginTop: 6 } },
							`${data.usage.days[0]?.day ?? "—"} → ${
								data.usage.days[data.usage.days.length - 1]?.day ?? "—"
							}${
								data.usage.bucket === "hour" ? "（按小时）" : data.usage.bucket === "half" ? "（按 12 小时）" : "（按天）"
							}，共 ${int(
								data.usage.totalCount,
							)} 次调用 · ${int(data.usage.totalTokens)} tokens`,
						),
					),
				);

				// ── 按模型 ──
				nodes.push(
					Card(
						React,
						"models",
						t("byModel"),
						`${data.usage.models.length} 个`,
						BarList(
							React,
							"barmodels",
							data.usage.models
								.slice(0, 16)
								.map((m) => ({ label: m.model, value: m.usd, text: money(m.usd * ratio, unitOf(data)) })),
							t("noData"),
						),
					),
				);

			// ── 密钥管理：完整 key / 新建 / 启禁 / 删除 ──
			if (status.phase === "ready" && status.configured && data !== undefined) {
				const tkRows = Array.isArray(data.tokens) ? data.tokens : [];
				const tkRatio = Number(data.priceRatio) > 0 ? Number(data.priceRatio) : 1;
				nodes.push(
					Card(
						React,
						"token-manage",
						t("tokenManage"),
						`${tkRows.length} 个`,
						// 新建入口：默认收起，点开才显示表单与分组倍率参考
						React.createElement(
							"button",
							{
								key: "tnew-btn",
								style: { ...css.button, marginBottom: tokenCreateOpen ? 8 : 0 },
								onClick: () => setTokenCreateOpen(!tokenCreateOpen),
							},
							`${tokenCreateOpen ? "▾" : "▸"} ${t("tokenCreate")}`,
						),
						!tokenCreateOpen
							? null
							: React.createElement(
									"div",
									{ key: "tnew", style: css.modelDetail },
									React.createElement("p", { key: "nh", style: css.intro }, t("tokenCreateHint")),
									React.createElement(
										"div",
										{ key: "nf", style: { ...css.actions, marginTop: 6 } },
										React.createElement("input", {
											style: { ...css.input, flex: "1 1 120px", width: "auto" },
											placeholder: t("tokenName"),
											value: tokenForm.name,
											onChange: (e) => setTokenForm({ ...tokenForm, name: e.target.value }),
										}),
										React.createElement("input", {
											style: { ...css.input, width: 90 },
											type: "number",
											min: 0,
											placeholder: t("tokenQuota"),
											value: tokenForm.quota,
											onChange: (e) => setTokenForm({ ...tokenForm, quota: e.target.value }),
										}),
										React.createElement(
											"div",
											{ style: css.groupPicker },
											React.createElement(
												"button",
												{ style: css.groupPickerBtn, onClick: () => setGroupPickerOpen(!groupPickerOpen) },
												React.createElement("span", null,
													tokenForm.groups
														? `${tokenForm.groups} ${ratioText(groupRows, tokenForm.groups)}`
														: `${t("tokenGroups")}（默认）`,
												),
												React.createElement("span", { style: css.heroRaw }, groupPickerOpen ? "▴" : "▾"),
											),
											groupPickerOpen
												? React.createElement(
														"div",
														{ style: css.groupPickerList },
														React.createElement(
															"div",
															{
																style: { ...css.groupPickerItem, ...(tokenForm.groups === "" ? css.groupPickerItemOn : null) },
																onClick: () => { setTokenForm({ ...tokenForm, groups: "" }); setGroupPickerOpen(false); },
															},
															`${t("tokenGroups")}（默认）`,
														),
														...groupRows.map((r) =>
															React.createElement(
																"div",
																{
																	key: r.group,
																	style: { ...css.groupPickerItem, ...(tokenForm.groups === r.group ? css.groupPickerItemOn : null) },
																	title: r.group,
																	onClick: () => { setTokenForm({ ...tokenForm, groups: r.group }); setGroupPickerOpen(false); },
																},
																`${r.group} ${ratioText(groupRows, r.group)}`,
															),
														),
													)
												: null,
										),
									),
									// 选中分组后提示该组能用哪些模型——避免建了 key 却发现模型连不上。
									tokenForm.groups
										? React.createElement(
												"div",
												{ key: "gwarn", style: { marginTop: 8, padding: "6px 8px", background: "var(--dsw-alias-fill-l1)", borderRadius: 6 } },
												React.createElement("div", { style: css.fieldLabel }, t("tokenGroupWarn")),
												React.createElement(
													"div",
													{ style: css.modelFeeLine },
													`${t("tokenGroupModels")}（${groupModels(groupRows, tokenForm.groups).length}）：${
														groupModels(groupRows, tokenForm.groups).join("，") || t("groupNoModels")
													}`,
												),
											)
										: null,
									React.createElement(
										"div",
										{ key: "na", style: { ...css.actions, marginTop: 8 } },
										React.createElement("span", { style: css.fieldLabel }, `${t("tokenQuota")} 0 = ${t("tokenUnlimited")}`),
										React.createElement(
											"button",
											{
												style: { ...css.button, ...(tokenCreated ? css.okButton : css.primary) },
												disabled: busy !== "",
												onClick: onCreateToken,
											},
											tokenCreated ? t("tokenCreated") : t("tokenCreate"),
										),
									),
									// 分组 → 模型（逗号分隔）+ 展开看输入/输出价，合并在新建面板里。
									React.createElement(
										"div",
										{ key: "gr-ref", style: { marginTop: 10, paddingTop: 8, borderTop: "0.5px solid var(--dsw-alias-border-l1)" } },
										React.createElement(
											"div",
											{ style: css.cardTitle },
											React.createElement("span", null, t("modelFees") + "（" + t("group") + "）"),
											React.createElement("span", { style: css.pill }, grExtra),
										),
										React.createElement("p", { key: "fh", style: css.intro }, t("modelFeesHint")),
										groupRows.length === 0
											? React.createElement("p", { key: "ge", style: css.empty }, t("groupRatioUnavailable"))
											: React.createElement(
													"div",
													{ style: css.list },
													...groupRows.map((r) => {
														const models = Array.isArray(r.models) ? r.models : [];
														const open = feesGroups.has(r.group);
														return React.createElement(
															"div",
															{ key: `gr2-${r.group}`, style: css.groupRow },
															React.createElement(
																"div",
																{ style: css.groupHead },
																React.createElement("span", { style: css.groupName, title: r.group }, r.group),
																React.createElement("span", { style: css.pill }, t("groupRatioShort") + " " + ratioText(groupRows, r.group)),
																React.createElement(
																	"button",
																	{ style: css.linkButton, onClick: () => setFeesGroups((prev) => {
																		const n = new Set(prev);
																		if (n.has(r.group)) n.delete(r.group); else n.add(r.group);
																		return n;
																	}) },
																	open ? t("groupCollapse") : t("inputPrice") + "/" + t("outputPrice"),
																),
															),
															open
																? models.length === 0
																	? React.createElement("p", { key: "gne", style: css.empty }, t("groupNoModels"))
																	: React.createElement(
																			"div",
																			{ style: css.scroll },
																			React.createElement("table", { style: css.table },
																				React.createElement("thead", null, React.createElement("tr", null,
																					React.createElement("th", { style: css.th }, t("model")),
																					React.createElement("th", { style: css.th }, "#"),
																					React.createElement("th", { style: { ...css.th, textAlign: "right" } }, t("inputPrice")),
																					React.createElement("th", { style: { ...css.th, textAlign: "right" } }, t("outputPrice")),
																				)),
																				React.createElement("tbody", null, ...[...models]
																					.sort((a, b) => {
																						const ka = globalRankMap.get(`${a.name}|${r.group}`);
																						const kb = globalRankMap.get(`${b.name}|${r.group}`);
																						return (ka ? ka.rank : 1e9) - (kb ? kb.rank : 1e9);
																					})
																					.map((m, mi) =>
																					React.createElement("tr", { key: `gf-${mi}` },
																						React.createElement("td", { style: css.td, title: m.name }, shortModel(m.name)),
																						React.createElement("td", { style: css.td }, rankBadge(React, m, r.group, globalRankMap)),
																						priceCell(React, m, 'in', t),
																						priceCell(React, m, 'out', t),
																					),
																				)),
																			),
																		)
																: null,
														);
													}),
												),
									),
								),
						// 现有令牌列表
						tkRows.length === 0
							? React.createElement("p", { key: "te", style: css.empty }, t("noTokens"))
							: React.createElement(
									"div",
									{ key: "tlist", style: css.list },
									...tkRows.map((tk) => {
										const keyText = shownKeys[String(tk.id)];
										return React.createElement(
											"div",
											{ key: `tm-${tk.id}`, style: css.tokenRow },
											React.createElement(
												"div",
												{ style: css.tokenRowHead },
												React.createElement("span", null, tk.name || `#${tk.id}`),
												React.createElement("span", { style: css.pill }, tk.group || "default"),
												React.createElement("span", { style: css.pill }, ratioText(groupRows, tk.group)),
												React.createElement(
													"span",
													{ style: tk.status === 1 ? css.ok : css.off },
													tk.status === 1 ? t("tokenEnable") : t("tokenDisable"),
												),
											),
											React.createElement(
												"div",
												{ style: css.modelFeeLine, marginTop: 2 },
												`${t("used")} ${money(tk.usedUsd * tkRatio, unitOf(data))} · ${t("remain")} ${
													tk.unlimited ? t("unlimited") : money(tk.remainUsd * tkRatio, unitOf(data))
												}`,
											),
											keyText
												? React.createElement(
														"div",
														{ key: "k", style: { marginTop: 4 } },
														React.createElement(
															"div",
															{ style: css.keyMono, title: t("tokenFullKey") },
															keyText === "…" ? "读取中…" : keyText,
														),
													)
												: null,
											React.createElement(
												"div",
												{ style: css.tokenBtns },
												// 复制按钮：只在完整 key 已显示时出现在「完整密钥/隐藏密钥」按钮左边。
												keyText && keyText !== "…" && keyText !== "—"
													? React.createElement(
															"button",
															{ style: css.linkButton, onClick: () => copyKey(keyText) },
															t("tokenCopy"),
														)
													: null,
												React.createElement(
													"button",
													{ style: css.linkButton, disabled: busy !== "", onClick: () => toggleKey(tk.id) },
													keyText ? t("tokenHideKey") : t("tokenShowKey"),
												),
												React.createElement(
													"button",
													{ style: css.linkButton, disabled: busy !== "", onClick: () => onToggleToken(tk.id, tk.status) },
													tk.status === 1 ? t("tokenDisable") : t("tokenEnable"),
												),
												React.createElement(
													"button",
													{ style: { ...css.linkButton, ...(String(pendingDelete) === String(tk.id) ? css.danger : null), color: "var(--dsw-alias-state-error-primary)" }, disabled: busy !== "", onClick: () => onDeleteToken(tk.id, tk.name) },
													String(pendingDelete) === String(tk.id) ? t("tokenConfirmDeleteShort") : t("tokenDelete"),
												),
											),
										);
									}),
								),
					),
				);
			}

				// ── 令牌表格已合并进上面的「密钥管理」卡片（同一份 data.tokens），不再重复 ──

				// ── 充值记录 ──
				if (data.topups.length > 0) {
					nodes.push(
						Card(
							React,
							"topups",
							t("topups"),
							`${data.topups.length} 条`,
							Table(
								React,
								"tbl-topups",
								[
									{ title: t("time"), get: (r) => stamp(r.createdAt) },
									{ title: t("amount"), num: true, get: (r) => cny(r.money) },
									{ title: "quota", num: true, get: (r) => int(r.amountQuota) },
								],
								data.topups.map((tp, index) => ({ ...tp, key: `tp-${tp.id}-${index}` })),
							),
						),
					);
				}

			// ── 兑换码 / 礼品码：直接展开 ──
			if (status.phase === "ready" && status.configured) {
				nodes.push(
					Card(
						React,
						"redeem",
						t("redeem"),
						undefined,
						React.createElement("p", { key: "rh", style: css.intro }, t("redeemHint")),
						React.createElement(
							"div",
							{ key: "rf", style: { ...css.field, marginTop: 4, marginBottom: 0 } },
							React.createElement("label", { style: css.fieldLabel }, t("redeemCode")),
							React.createElement(
								"div",
								{ style: css.inputWrap },
								React.createElement("input", {
									style: css.input,
									type: "text",
									autoComplete: "off",
									spellCheck: false,
									placeholder: "",
									value: redeemCode,
									onChange: (e) => {
										setRedeemCode(e.target.value);
										if (redeemResult) setRedeemResult(null);
									},
									onKeyDown: (e) => {
										if (e.key === "Enter") onRedeem();
									},
								}),
							),
						),
						React.createElement(
							"div",
							{ key: "ra", style: { ...css.actions, marginTop: 8 } },
							React.createElement(
								"button",
								{ style: { ...css.button, ...css.primary }, disabled: busy !== "", onClick: onRedeem },
								busy === "redeem" ? t("redeeming") : t("redeemSubmit"),
							),
							// 兑换中 / 兑换结果都显示在按钮右侧，结果不消失直到用户再次输入或兑换。
							busy === "redeem"
								? React.createElement("span", { style: css.pill }, t("redeeming"))
								: redeemResult
									? React.createElement(
											"span",
											{
												style: {
													...css.redeemResult,
													...(redeemResult.ok ? css.inputHintOk : css.inputHintBad),
												},
												title: redeemResult.text,
											},
											redeemResult.text,
										)
									: null,
						),
					),
				);
			}

				// ── 账户信息 ──
				nodes.push(
					Card(
						React,
						"account",
						t("account"),
						undefined,
						Field(React, "a1", t("username"), ui.displayName || ui.username || "—"),
						Field(React, "a2", t("group"), ui.group || "—"),
						Field(React, "a2b", t("groupRatio"), ratioText(groupRows, ui.group || "default"), true),
						Field(React, "a3", "余额（quota）", int(ui.remainingQuota), true),
						Field(React, "a4", "已用（quota）", int(ui.usedQuota), true),
						ui.affQuota > 0 || ui.affHistoryUsd > 0
							? Field(React, "a5", t("invite"), `${money(ui.affUsd * ratio, unitOf(data))}（累计 ${money(ui.affHistoryUsd * ratio, unitOf(data))}）`)
							: null,
						ui.affCode ? Field(React, "a5b", "邀请码", ui.affCode, true) : null,
						ui.email ? Field(React, "a6", "邮箱", ui.email) : null,
						Field(React, "a7", "状态", ui.status === 1 ? "正常" : `异常（${ui.status}）`),
						Field(
							React,
							"a9",
							"额度换算",
							`${int(data.quotaPerUnit)} quota/$ · 显示单位 ${
								unitOf(data) === "CNY"
									? `人民币（×${data.priceRatio}）`
									: unitOf(data) === "CUSTOM"
										? `自定义货币（×${data.priceRatio}）`
										: "美元（×1）"
							}${data.quotaSource === "fallback" ? "（站点未返回，用默认值）" : ""}`,
							true,
						),
						Field(React, "a8", "数据时间", stamp(Math.floor(data.fetchedAt / 1000))),
					),
				);
			}

			// ── 部分失败提示 ──
			if (data?.partial?.length > 0) {
				nodes.push(
					React.createElement(
						"p",
						{ key: "partial", style: css.warn },
						`${t("partial")}：` + data.partial.map((x) => `${x.part}（${x.message}）`).join("；"),
					),
				);
			}

			if (error !== "") nodes.push(React.createElement("p", { key: "err", style: css.error }, error));

			return React.createElement("div", { style: css.section }, ...nodes);
		}

		/** 旧式复制兜底：临时 textarea + execCommand，兼容没有 Clipboard API 的 WebView。 */
		function fallbackCopy(value, done) {
			try {
				const ta = document.createElement("textarea");
				ta.value = value;
				ta.style.position = "fixed";
				ta.style.opacity = "0";
				document.body.appendChild(ta);
				ta.select();
				const ok = document.execCommand?.("copy");
				document.body.removeChild(ta);
				if (ok) done();
			} catch {
				// 复制不可用时静默：key 仍显示在界面上，用户可手动长按选中。
			}
		}

		/** `text()` 的小包装，避免每个 `Card` 的 extra 都写一遍。 */
		function text(value) {
			return String(value);
		}

		let scopeReact = null;

		/**
		 * 注册设置页分节。
		 *
		 * @param ctx - 浏览器插件上下文。
		 */
		function apply(ctx) {
			try {
				scopeReact = require("react");
			} catch (e) {
				console.warn("[dsh-linksub-usage] require('react') 失败，跳过分节:", e && e.message);
				return;
			}
			if (!scopeReact) return;

			try {
				ctx.inject(["slots", "locale"], (scope) => {
					scope.effect(() => scope.locale.register(NS, { zh: ZH, en: EN }), "dsh-linksub-usage: 文案");
					const t = scope.locale.bind(NS);
					scope.slots.inject("settings.section", () =>
						scope.slots.register(
							{
								name: "settings.section",
								id: "dsh-linksub-usage",
								order: ORDER,
								label: () => t("nav"),
								locale: NS,
							},
							(slotProps) => usageSection(slotProps, scope),
						),
					);
				});
			} catch (e) {
				console.warn("[dsh-linksub-usage] 注册分节失败:", e && (e.stack || e.message || e));
			}
		}

		exports.apply = apply;
		exports.inject = [];
		return module.exports;
	},
});
