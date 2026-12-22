# dsh-linksub-usage

**DeepSeek Harness 电脑版及 Android profile web 插件**：可在设置页里查看 [linksub.fun](https://linksub.fun)（New API 面板）的账户用量。

> 非官方插件，与 linksub.fun 无 affiliation。只在本机直连面板接口，不向任何第三方转发数据。

## 它能显示什么

| 区块 | 内容 |
|---|---|
| 余额 | 剩余 quota / 美元（或面板设定的人民币、自定义货币） |
| 关键数字 | 已用额度、历史总额、今日消耗、调用次数 |
| 用量趋势 | 1 天（24 小时）/ 7 天（12 小时格）/ 30 天（按天）曲线，自动补零格子 |
| 按模型 | 每个模型的消耗占比 |
| API 令牌 | **只读**：名称、服务端再次脱敏后的 key、分组与分组倍率、状态、已用、剩余；不提供完整密钥查看/复制、新建/启禁/删除 |
| 兑换码 / 礼品码 | 连接后常驻展开；结果显示在「兑换」按钮右侧（成功绿字、失败红字） |
| 充值记录 | 实付金额、充入额度、时间 |
| 账户信息 | 账号、默认分组及其倍率、余额/已用 quota、状态、额度换算来源 |

### 分组倍率是怎么来的

`GET /api/pricing` 的**响应顶层** `group_ratio` 是 `{ "分组名": 倍率 }` 映射（**不在** `data` 里，`data` 是逐模型价格表）；同层 `usable_group` 是分组备注。插件每次抓全量时读一次实时值，按倍率升序展示，`default` 组站点没给就按 New API 规则补 ×1。

读不到时**回落「上次成功快照」并标明来源**，绝不拿写死的常量冒充 —— 这类中转站改价很频繁，硬编码的倍率第二天就是错的。分组倍率与「500000 quota/$」的额度换算倍率是两件事，界面上分别叫「分组倍率」和「额度换算」。

### 每个分组包含哪些模型 / 模型资费

同一次 `GET /api/pricing` 的 `data` 是逐模型价格表，每条模型带 `enable_group` / `enable_groups`（该模型可用的分组名数组）。插件据此**反向聚合**出「分组 → 模型[]」。`GET /api/perf-metrics/summary?hours=24` 另给每个模型的性能（延迟/可用率/吞吐），供性能参考。

- **只读「模型资费」卡**：每组一行，显示组名与倍率；点「输入/输出」展开该组模型及**输入价 / 输出价（每 1M）**，与密钥管理无关。

### 价格是怎么算的

本站对多数模型用 `billing_mode=tiered_expr`，`model_ratio` 被统一设成上限值（不能直接当价格）。真实基础价在 `billing_expr` 的系数里：`tier("base", p * 1 + c * 4 + cr * 0.02)` 中 **p = 输入基础价系数、c = 输出基础价系数**。面板 `/pricing` 页的价格算法（已用多个模型实测反推验证）是：

```
某组下的输入价 = p 系数 × 该组的 group_ratio
某组下的输出价 = c 系数 × 该组的 group_ratio
```

例：`deepseek-v4.1-flash` 的 p=1、c=4；在「国模分组」（倍率 0.08）下输入 = 0.08、输出 = 0.32，与面板显示一致。`group_ratio` 取 `/api/pricing` 顶层映射；某组倍率缺失时价格显示「—」，不编造。标准计费模型（无 expr）回退用 `model_ratio × 2 × 组倍率`。显示的数值单位与面板计价单位一致（每 1M tokens）。

### 只读令牌与分组资费

令牌列表只展示用量与本地再次脱敏后的 `maskedKey`。完整 Key 读取/复制、新建、启禁、删除的客户端入口及服务端路由均已删除；保留分组倍率、模型清单和资费查看。

性价比公式（借鉴业界 `速度^0.8 / 价格`，站点无能力分故不编造）：`速度(tps)^0.8 × 可用率 ÷ (综合成本 × 延迟惩罚)`，综合成本 = 输入价×0.3 + 输出价×0.7，延迟惩罚 = 1 + 延迟秒/20。分数越高越划算。

**排名是全局的**：把所有分组的所有模型摊平成一个大榜统一排名（不是每组各自 NO.1）。一个模型出现在多个分组就占多个名额。表里一行显示该模型在该组的全局名次（前三金银铜色）。

**价格口径**：统一按面板的**峰时（全价）**显示与排序。少数模型（如 deepseek-v4.1-flash-hs）站点有谷时半价时段（`hour(...) ? 0.5 : 1`），但按约定**不纳入**本看板的价格与排名，避免口径混乱。

### 兑换码 / 礼品码

已连接账户时，设置页会出现「兑换码 / 礼品码」卡片。输入码后调上游 `POST /api/user/topup`（body `{key}`，用「系统访问令牌」鉴权），成功后清缓存并自动重拉余额。兑换码无效/已用尽等人话提示由上游透传；此接口是写操作，**不重试**（避免重复兑换）。兑换码只在本机经插件转发给面板，不落盘。

## 鉴权与安全

- **只用「系统访问令牌」**：linksub.fun 控制台 → 个人设置 → 系统访问令牌。站点在 2026-11-13 给密码登录加了阿里云人机验证，脚本登录必被拦，所以插件不发任何登录请求。
- 令牌只存在本机 `$DSH_HOME/linksub-usage/credentials.json`（0600），界面可一键清除；接口只回显前 4 后 4 的脱敏串。
- 所有本地路由挂在 `/api/dsh-linksub/*`，保留 `auth: 'required'`，并最先执行统一的 `authorizeRequest`：
  - peer 为 owner 放行；peer 存在但非 owner 一律 403，**不回退旧鉴权**。
  - peer 缺失且存在 legacy `connection.requestRejection` 时调用它：返回 `undefined` 才按旧桌面单人模式放行，返回拒绝状态则拒绝；抛错或返回非法状态均 503。
  - peer 缺失、connection 存在但没有 legacy 方法时 403；connection 完全不可用时 503 fail-closed。
- Bearer 令牌只发往 `https://linksub.fun` 和 `https://api.linksub.fun`；删除 HTTP 候选，发送前校验 origin，且不自动跟随重定向。
- 令牌列表**不回传 key 明文**，不信任上游掩码，统一在本地再次脱敏。原始用量行只保留重算所需字段，并通过非枚举 Symbol 留在服务端；不进入新生成的客户端 JSON 或磁盘快照，旧快照也会在返回前清理。

## 运行前提（不自动安装）

当前包版本为 `1.0.1-local.6`。`engines.dsh` 使用 `>=0.2.1-rc.2 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0`，同时覆盖旧 0.2.x、当前 `0.3.0-rc.2` 及后续 0.3.x；Node 使用 `>=22.12.0`，不限定为仅 Node 24。`bundle-check.mjs` 会用 DSH 自带的 `semver` 实际验证旧版本、当前 `0.3.0-rc.2` 和当前 Node 均被接受。新版 peer 鉴权与旧桌面 legacy 鉴权同时保留。

## dsh-go 原生界面（保留 web / 电脑端）

- 同一个包同时保留 `dsh.client` 网页/电脑端入口，并通过独立的 `dshGo` 子 fiber 增加原生面板；没有原生桥的主机继续使用原有界面，不因此阻塞插件加载。
- 原生入口位于「设置 › 插件」的 **LinkSub 用量**，以及「全部功能」和对话详情的插件面板，均进入同一个看板，不再拆分四个面板。
- 按网页版顺序排列连接与范围、余额与关键数字、趋势、按模型、分组模型资费、只读令牌、充值记录、兑换和账户信息。分组模型详情与诊断默认收起；其他区域不额外折叠。长列表通过本地分页查看，翻页不请求上游。
- 首次打开默认加载近 **1 天**（不沿用上次的 30 天快照）；支持 **1・7・30 天**。范围使用紧凑分段控件，刷新和断开并排显示，避免按钮各占一整行。打开、刷新、切档、连接、兑换可能联网；翻页和折叠仅本地。
- 原生界面可直接填写系统访问令牌完成连接，也可断开账户和输入兑换码；与网页端共用同一套宿主操作、校验和队列。原生输入框不支持密码遮罩，令牌会明文显示，提交前请确认周围环境；输入值不会写入面板数据或日志。
- 返回原生界面的只有所需聚合字段，不返回 token、API Key 或原始用量行；诊断仅显示时间、来源和固定分类，不显示路径或原文。

## 测试

离线测试使用 mock ctx/peer、本地模拟上游和临时目录，不需要账号也不访问真实服务：

```bash
node --check lib/index.js
node --check lib/client.js
node --check lib/native.js
node --check lib/native-data.js
node --check lib/snapshot-error.js
node test/security.mjs
node test/native.mjs
node test/native-data.mjs
node test/runtime.mjs
node test/commit.mjs
export ENGINE_NODE_MODULES=/opt/dsh/node_modules
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "$TMP_HOME"' EXIT
export DSH_HOME="$TMP_HOME" LINKSUB_TEST_HOME="$TMP_HOME"
node test/bundle-check.mjs
node test/e2e.mjs
node test/token-mode.mjs
node test/render-full.mjs
```

覆盖 engines 对旧版及当前 `0.3.0-rc.2` 的 semver 接受检查、owner/非 owner/缺 peer、新版无 legacy 方法、旧版 legacy 放行/拒绝/抛错、connection 缺失 503、HTTPS 白名单、Key 写路由 404 且零上游写请求、登录/断开/兑换保留、响应及快照不含原始明细/完整 Key、令牌模式、切档缓存、分组资费、兑换、只读客户端渲染，以及单页 dshGo 看板、默认 1 天、原生连接/断开/兑换、分段范围、分组展开、本地分页、排名、诊断过滤、空数据/超大数据预算和密钥过滤。`runtime.mjs` 另验证 Web/dshGo 独立挂载，以及账户请求成功后取消其余请求时不提交部分快照；`commit.mjs` 验证 rename 前/期间/之后取消的磁盘回滚与内存事务、回滚失败的不确定提交语义、非取消磁盘降级、同路径串行及不同路径并行，以及断开/换令牌与进行中 loadData 的队列顺序和删除失败时的路由/内存失效。

## 目录结构

```
dsh-linksub-usage/
├── cordis.patch.yml        # bundle 注册声明
├── package.json            # dsh.bundle / dsh.client / dshGo 清单
├── lib/
│   ├── index.js            # 宿主半：凭据、上游会话、路由、抓取与整形
│   ├── client.js           # 客户端半：设置页 React 分节（双语）
│   ├── native.js           # 对照网页的单页原生面板（可选子 fiber）
│   ├── native-data.js      # 有界只读数据投影与诊断脱敏
│   └── snapshot-error.js   # 提交状态不确定错误类型
└── test/                   # 离线安全 / 端到端 / 令牌模式 / 渲染测试
```

## 许可

MIT，见 [LICENSE](LICENSE)。
