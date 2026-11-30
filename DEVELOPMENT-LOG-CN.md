# 开发日志 — 贝小果 Next

## 2026-11-30 — v0.1.27：全直连自动尝试与分层 DEBUG

- 用户提供 v0.1.26 全直连诊断包：WASM 初始化与 IndexedDB 读取成功，设备注册 POST 两次都以 TypeError: Failed to fetch 结束，SDK 的 discover 随后失败。日志没有暴露 HTTP Response，因此不能仅据此断言 CORS。
- 交互调整：/direct.html 初次进入后自动执行一次 discover；从默认模式切换过去也会自动尝试。保留显式重试按钮，防止请求重入；失败提示直接展示错误与 DEBUG 引导。
- 传输诊断增加每页运行 ID/序号/耗时、requestId 关联请求/响应/正文读取/错误、跨域和预检可能性依据；增加 WASM 初始化阶段、CSP、在线/离线、页面可见性、网络能力、播放缓冲与播放倍率信息。
- 预检提示只是根据请求方法和头部的启发式判断。浏览器 JS 不能读取被跨域策略拦截的 OPTIONS 结果；仍需结合 DevTools Network 核验。未给全直连引入 CF 代理静默回退，也未修改正式生产仓库或路由。
- 自动化覆盖补充了自动启动契约、requestId 关联、预检可能性与静态版本检查。代码提交后的 CI 与测试站部署情况以实际结果为准。

# 开发日志 — 贝小果 Next

## 2026-11-30 — v0.1.26 CI 通过：全量 CF 迁移与双模式 smoke

- 功能迁移提交：`fead6cbc9de39cd13baa2a0e23dcfef0c3a0b5ba`。首轮 CI Run #46336425079 发现静态检查器版本变量声明顺序与 Next Worker 名称断言仍沿用旧项目值。
- 修复提交：`3ea04b84aec5a493ba9d1ed3131f2c4a4c16d04b`，更新 scripts/check-static.mjs 并记录完整 CI。
- CI Run #46336596178 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46336596178。Linux 构建与 smoke、Windows npm test 全部通过；包括 SDK Go 测试、服务端/浏览器 WASM 构建、媒体/图片测试、Pages Functions bundle/runtime smoke、Workers dry-run/runtime smoke 与双模式 DEBUG 测试。
- 证据范围：这证明 Next 代码在 Linux/Windows CI 与本地 Pages/Workers 运行时可构建启动；不证明用户浏览器已访问真实上游、不证明 CORS/Cookie/实际视频播放，也不等于 Pages 部署完成。生产仓库和生产路由未修改。


## 2026-11-30 — v0.1.26 首轮 CI 纠错：静态检查初始化顺序与 Next Worker 名称

- 首轮 CI Run #46336425079 运行到 Static checks and SDK smoke test 时失败。真实失败点不是 SDK 或 WASM 编译：SDK 仓库完整 Go 单测通过，服务端 WASM、浏览器直连 WASM、HEIC 资源和静态文件生成均成功。
- 静态检查器的新增全直连资源版本断言先使用了 version，后面才声明，导致 ReferenceError: Cannot access 'version' before initialization；同时迁自生产版的 Worker 名称断言仍要求旧名 beixiaoguo-cf-worker。已把 VERSION 读取移到检查器开头，并更新为 Next 专属名称 beixiaoguo-cf-next-worker。
- 修复提交后将重新运行完整 CI；该修复只调整 Next 的静态检查与文档，不接触生产仓库或部署配置。


## 2026-11-30 — v0.1.26：迁入 CF 完整链路并加入直连等级 DEBUG

- 用户实测 v0.0.6 点“加载推荐”时在 log5-applog-lq.fqnovel.com/service/2/device_register/ 收到 transport failure。已确认这个路径是浏览器 WASM SDK 直接访问匿名设备注册端点；上一版把浏览器 Fetch 错误压成通用 transport failure，未留下足以区分 CORS/预检/TLS/DNS 的本地证据。具体浏览器根因尚待新 DEBUG 记录证实，不能仅凭通用错误断言 CORS。
- 按用户决定，将维护仓库 xiaobei206/beixiaoguo-CF 当前 main 的完整可运行 Pages/Workers 实现、主页、API Handler、匿名 SDK/WASM 构建、图片回退、播放会话、Range/CENC 解密和现有调试系统迁入 Next。迁移参考维护仓库 SHA 4cc804372eaceb9187b890a3f5bffcd9db11de6b，生产仓库只读，未修改。
- 连接等级用同站页面切换：混合模式（默认基线）通过 CF 处理匿名 API/设备注册，普通非受保护媒体仍尽量直连，受保护 CENC 由边缘解密；全直连试验位于 /direct.html，浏览器直接运行 Go/WASM SDK 访问 API/设备注册并把媒体交给浏览器本地播放器。主页面 DEBUG 可一键进入全直连试验，实验页 DEBUG 可切回混合模式。
- 为全直连增加传输事件回调：记录目标 host/path、query 参数名、请求方法/头名称/body 字节数、耗时、浏览器错误名/原始错误文字，以及浏览器实际暴露的 CORS/Range/内容类型响应头；同时记录 IndexedDB 档案读写状态、SDK 阶段、JS 异常和视频的 ready/network/error 状态。不会把 Cookie、签名头、完整签名 URL 或内容密钥作为诊断日志字段。
- 更新包版本、静态资源缓存号、构建脚本、测试、架构和交接文档。独立测试站尚未部署；新版真实浏览器上游请求和播放结果待 CI 与测试站分别验证。


## 2026-11-30 — v0.0.6 CI 通过：匿名客户端构建与测试全部成功

- 提交 `46d4d5f0267cc9bc91f25e2805bf656b7765d024` 的 GitHub Actions Run #46334370660 完整成功。
- 已通过 go vet ./...、go test ./...、npm run build、所有 JS 语法检查、openhongguo SDK WASM smoke test、CENC WASM smoke test 与 npm test（7/7 tests）。
- 这证明构建与自动化测试通过，不代表真实浏览器的匿名 API/CORS/Cookie、实际上游播放模型、媒体 Range 或 EME/CENC 连续播放已经验证；尚未部署独立测试站。


## 2026-11-30 — v0.0.6 CI 修复：修正 IndexedDB 注入式实现断言

- 第二轮 CI 的 Go vet/test、静态构建、SDK WASM 编译、CENC WASM 编译及两项 WASM smoke test 均通过。
- Node 测试有一条测试契约把 `indexedDBImpl.open` 错写成 `indexedDB.open`；运行代码支持传入的 IndexedDB 实现，修正断言后再跑完整 CI。


## 2026-11-30 — v0.0.6 CI 修复：WASM 编译前解析模块依赖

- 第一轮 CI 的 go vet 和 go test 通过；SDK WASM 交叉编译首次触发时发现主机架构的检查没有生成 SDK 所需的 go.sum，因此在 npm build 中断。
- 调整 build-openhongguo-wasm.mjs：先执行 go mod tidy，解析包含 js/wasm 构建标签的 SDK 依赖并生成必要校验和，再编译浏览器 WASM。下一轮 CI 需重新确认完整构建与测试结果。


## 2026-11-30 — v0.0.6：从手工诊断器转回匿名客户端主线

- 纠正上一版方向：旧诊断器不再作为产品主页面，替换成贝小果匿名浏览器客户端入口；主流程不再要求用户粘贴媒体 URL。
- 添加 github.com/beilunyang/openhongguo v0.4.1 Go/WASM bridge，暴露真实匿名 discover、search、getSeries、listEpisodes、resolvePlayback 等 SDK 方法。客户端创建不发送业务请求，用户主动加载/搜索时才开始上游读取。
- 添加浏览器 Fetch transport 与 IndexedDB ProfileStore。浏览器 Fetch 不允许脚本手工指定 Cookie，也不暴露 Set-Cookie，因此 transport 依赖浏览器 cookie jar，并用本地 sentinel 防止已注册档案因不可读 ttreq 被每次重新注册；这项处理仍需在真实浏览器验证跨站 cookie/CORS。
- 添加本地收藏与观看历史、短剧详情/分集 UI、非加密直连播放以及临时 EME ClearKey 受保护流尝试。播放模型与密钥不进入收藏/历史。
- 构建链路新增 openhongguo SDK WASM 编译与 smoke test；更新 CI 自动化入口，删掉旧诊断主页面脚本、样式和针对旧 UI 的测试。
- 自动化/CI 结果须以本提交触发后的实时 GitHub Actions 为准。当前真实浏览器 API、跨站 cookie、实际媒体播放、EME/CENC、seek/连续性均未证明。未更改生产仓库、生产站点或路由。


## 2026-11-30 — 同步 v0.0.5 综合运行按钮的回归契约

- 将测试中对旧版单项按钮监听器的固定字符串断言，更新为新版的防重入事件处理器形式；不改变运行逻辑。
- 与综合诊断器一起维护测试契约，避免旧事件绑定断言造成误报。


## 2026-11-30 — 诊断器 v0.0.5：一键综合运行与脱敏汇总

- 新增综合诊断总控，把媒体 Range、两个只读 API、浏览器能力与 CENC WASM ping 收束到一次操作；单项失败时继续执行其他独立类别。
- 支持每行一条媒体 URL，最多 5 条。默认只补测缺失的 1 MiB 远端偏移；全量模式按样本串行执行 3 个 1 KiB Range，最多 15 次请求，每次最多读取 1024 字节，间隔 250 ms，不并发且不读整集。
- 单项测试入口保留。综合流程结束清空批量输入与活动媒体地址；导出 schema v5 使用字段白名单，并单独列出既有历史 6/6 证据。
- 新增 UI/报告自动化契约测试；版本标识与静态缓存参数统一为 0.0.5。推送后仍须核对该功能提交触发的 GitHub Actions；CI 不代表 Pages 已部署，也不代表真实 CENC 播放成功。


## 2026-11-30 — 三样本 Range 全通过，加入远端偏移与 CENC WASM 原型

- 用户提供 6 次真实浏览器结果，覆盖 3 个不同样本编号。全部 HTTP 206、无重定向、最终 Host 为 `v3-reading-video.qznovelvod.com`、每次正文 1024 字节、Content-Length 1024、Content-Range 与请求区间完全一致；文件总长度分别为 24,371,281 / 9,462,706 / 13,610,636 字节；6 次耗时为 29、24、354、30、320、24 ms。结论限定在三个当前有效 URL 的开头与近端非零偏移。
- Range 诊断器添加远端偏移 `bytes=1048576-1049599`，供用户手动测试每部剧集约 1 MiB 处的字节定位。仍是每次点击一个 1 KiB 请求，未增加自动批量。
- Next 新增 `internal/cenc/layout.go` 与从同一项目现有 CENC parser 复制的确定性 Go tests；保留 progressive MP4 / CENC AES-CTR 原有实现的支持边界。新增 `cmd/cenc-wasm`、`scripts/build-cenc-wasm.mjs`、`scripts/smoke-cenc-wasm.mjs` 与 `assets/cenc-runtime.js`。
- `npm run build` 在静态白名单构建后生成 `dist/assets/cenc.wasm` 和 `dist/assets/wasm_exec.js`；构建脚本对 Go 版本作最低版本检查，缺少 Go 的 Linux x64 构建会下载固定版本并验证 SHA-256。CI 新增 Go vet/test、WASM 编译及 API ping smoke test。
- 页面新增用户手动触发的 CENC WASM runtime 自检。它只加载本站的 WASM/Go runtime 并调用 ping，不请求上游、不要求输入 key；它不能证明真实节目已解密。
- 脱敏 JSON 升至 schema v4，新增 CENC runtime 自检结果的字段白名单；仍不导出 URL/query、媒体正文或内容密钥。更新交接、架构、协议、部署和验证文档。
- API Fetch TypeError 仍待 DevTools Network 证据；远端 1 MiB Range、WASM 在目标浏览器实际加载以及真实内容解密/播放尚未验证。功能提交 `08d01d953299cb14d16b06cc8e6dc581e9688338` 对应 CI Run [#46325814846](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46325814846) 已全部通过：Go vet/test、静态构建、Node 语法检查、WASM runtime smoke test 与 16/16 Node 测试。


## 2026-11-30 — Range 非零偏移验证工具与单请求样本记录

- 用户提供真实浏览器结果：`v3-reading-video.qznovelvod.com` 的 `bytes=0-1023` 返回 HTTP 206，Content-Range `bytes 0-1023/5601779`，Content-Length 1024，JavaScript 读到完整 1024 字节，耗时 136 ms，无重定向。记录为“单个 URL 的开头区间精确通过”，不推广到其他 URL 或非零偏移。
- 新增 `assets/media-range.js`，统一定义文件开头 `0-1023` 与非零偏移 `1024-2047`，对 Content-Range、Content-Length 和实际正文长度做独立校验。
- 诊断 UI 增加样本编号与区间选择；每次用户点击只发起一个 Range 请求。用户手动换 URL、切区间并累计最多 20 条脱敏结果（5 个样本 × 2 个区间可覆盖常规验证，额外记录可用于重试），不自动批量请求。
- 脱敏报告 schema 升至 v3，使用字段白名单保存样本编号、字节区间、Host、状态和可读响应头，不保存 URL/path/query/正文。
- 扩展静态构建白名单、CI 语法检查与单元测试；同步更新实测表、README、协议、交接文档和本日志。
- 测试和 CI 结果在本轮代码提交后核对；真实非零偏移、其他剧集和线上部署仍待用户设备实测。

- 首次 CI Run [#46285730433](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285730433) 中，构建和语法检查通过，15/16 测试通过；唯一失败是验证文档未包含测试要求的连续短语“真实媒体 URL”。已在后续文档提交 `fbdf47ccb514f8e2412598e512b6aad664b99409` 补回。对应 CI Run [#46285872321](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285872321) 全部通过：build、4 项 JS 语法检查和 16/16 测试成功。

- GitHub Actions Run [#46285730433](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285730433) 对提交 `3372bd2165486e4e98689c048497a56d12beb317` 的结果：静态构建、build script/probe/report/media-range 的 Node 语法检查全部通过；16 项测试中 15 项通过。唯一失败是文档契约断言 `validation.includes("真实媒体 URL")`，新文档写成“真实的 HTTPS 媒体 URL”导致固定短语不连续，不是运行时代码失败。已在验证说明补回原样短语，修正文档后会重新触发 CI。


## 2026-11-29 — 探测器 0.0.2 校准修订 CI 通过

- 功能/测试提交：`3c5b1482cc7ef60fe5f373e60061fe788d3648af`。
- GitHub Actions Run [#46281938674](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281938674) 成功，`npm run build`、`node --check`（build script / probe / report）和 `npm test` 均通过。
- 修订内容：媒体 Range 使用旧版代理的 Accept 并设置 no-referrer；显示最终响应 Host/重定向状态；限制实际读取正文计数为 1 KiB；非 206 响应体全部取消；可读的 Content-Range 与请求区间不一致时不判成功；脱敏 JSON schema v2 仍只输出允许字段。
- 这只是 Node 自动化测试和静态构建验证，未触碰 Cloudflare 控制台，也未确认测试站已经部署 0.0.2；上游真实 Range 仍需在更新部署后用新鲜 URL 实测。

## 2026-11-29 — 同步媒体 Range 测试契约与验证文档短语

- Run [#46281672270](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281672270) 中 9 项自动测试通过、2 项失败：
  1. 媒体 Range 测试仍断言旧版注释短语 `probe does not download a whole video`；新实现为所有非 206 响应取消响应体，不仅针对 200，使用了新提示 `probe only needs status and exposed headers`。
  2. 验证文档测试要求精确短语“真实媒体 URL”，上一版重写实测限制段时误删了这个契约短语。
- 已将第一项改为检查新提示，将第二项在结果限制说明中明确补回“真实媒体 URL”。探测器业务逻辑没有进一步变化。
- 针对这一修正的 CI 尚待核验；真实媒体 Range 仍未重新实测。

## 2026-11-29 — 修正媒体 Range 回归断言的正则解析错误

- 探测器改动提交 `61792874d2654aed1e68765fa3591557baae4fd1` 对应 CI Run [#46281463269](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281463269) 失败。日志明确显示 `npm run build` 和 JavaScript 语法检查均通过，失败仅发生在 `npm test` 加载 `tests/direct-probe.test.mjs` 时：Accept 头测试的正则表达式对斜杠做了错误的双重转义，造成 `SyntaxError: Invalid regular expression flags`，业务测试还没运行。
- 已将该项及相关固定字符串条件改为 `String.includes` 断言，避免在测试用例里再次引入不必要的正则转义。此修正不改变浏览器探测逻辑。
- 修正后的 CI 结果待新提交运行确认；真实媒体 Range 仍未重新实测。
## 2026-11-29 — 首轮媒体 Range 返回 HTTP 403：校准浏览器请求条件

### 用户提供的真实浏览器结果
- host `v3-reading-video.qznovelvod.com`，HTTP 403，约 189 ms，媒体字节 0；Content-Type `video/mp4` 可读，Content-Range/Content-Length/Accept-Ranges 显示“未暴露/无此头”。
- 结论只记录为“浏览器收到可读的 403 拒绝响应，原因未知”。头部未暴露不能证明源站没返回，也不能据此认定 Range 不支持。
### 校准
- 对照旧版生产仓库媒体读取函数，服务端 fetch 使用 `Range` 与 `Accept: video/mp4,application/octet-stream;q=0.9,*/*;q=0.1`，并未显式发送 Referer。Next 原探测只指定 Range，因此存在请求条件差异。
- Next 0.0.2 探测现匹配该 Accept，设置 `referrerPolicy: "no-referrer"`，并展示请求 Host、最终响应 Host、是否重定向，帮助区分动态 CDN 重定向。报告 whitelist 只包含主机名、布尔值、固定请求配置标识与选定的响应头，不含 URL/query/正文。
- 可读 Content-Range 若与 `bytes 0-1023` 不一致，会把结果标记为不通过。正文计数上限为 1 KiB；非 206 响应体全部取消，不读取整集或错误正文。
- 静态资源缓存参数、模块导入查询参数、页脚诊断器版本统一升至 0.0.2。
### 验证与后续
- 自动化测试/CI 需在提交后核验；CI 不代替真实上游网络验收。
- 下一步：Next 更新部署完成后，从贝小果正常播放流程重新复制新鲜 URL，立即重测；若仍 403，再对 3～5 个新鲜 URL 抽样。完整签名 URL 只留在用户本机，不得发送聊天或提交 GitHub。

## 2026-11-29 — 修复验证文档契约断言并核验 CI

- 文档测试在 `tests/direct-probe.test.mjs:129` 断言 `docs/direct-connect-validation.md` 必须包含精确短语“真实媒体 URL”。第一版实测记录改写了这几个字，导致自动测试失败；这不是浏览器探测或构建代码失败。
- 已在提交 `40c0ce30778e2d89fc7859994a0f7da0e6fdd64f` 恢复该短语。最新已核验 CI Run #14 通过：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46277483451。
- 同步更新 HANDOFF，明确后续文档提交仍需检查它们自己触发的 CI。真实媒体 Range 结果尚未取得。

## 2026-11-29 — 记录首轮浏览器 API 探测结果，推进媒体 Range 实测

- 根据用户粘贴的诊断器结果，主 API 的 GET + 无效自定义头探测返回 Fetch TypeError，耗时约 98 ms；备用播放 API 同样返回 TypeError，耗时约 120 ms。
- 明确记录为“浏览器未向 JavaScript 暴露响应，根因未确认”。缺少 DevTools Network 的 OPTIONS/GET 结果和 Access-Control-Allow-* 响应头，不能断言已证实 CORS。
- 记录能力快照：安全上下文为是；MSE 可用、MMS 不可用；示例 hvc1/hev1 在 MSE 中有支持声明；原生 video HEVC 为 probably；WebCrypto AES-CTR 成功；OPFS、Service Worker API 存在；MediaCapabilities 示例 supported/smooth/powerEfficient 均为 true。浏览器版本、系统与测试 Origin 未提供，这些示例结果不代表真实片源可播放。
- 媒体 URL 区仍显示等待手动测试，故当前没有媒体 Range 结果。下一步优先对 3～5 个当前有效的媒体 URL 做 1 KiB Range，观察 206、正文可读性和关键响应头；原始播放 URL 不得进入聊天或 GitHub。
- 同步更新 `docs/direct-connect-validation.md` 与 `HANDOFF-CN.md`，保持实测表、交接状态与用户反馈一致。
- 本次更改仅为记录诊断结果与下一步，不实现 SDK、CENC 管线或播放器。最初的文档提交触发契约测试失败，原因与修复及 Run #14 结果记在下一条日志。

## 2026-11-29 — 完成交接入口中的部署教程索引

- 补充 START-HERE-CN.md 的必读列表，确保新对话能够发现 docs/WORKERS-AND-PAGES-SETUP-CN.md；README 和 HANDOFF 也已指向该教程。
- 前一功能提交 6b34dafcc3596f90451e2069c80ab5c1acd0b36b 的 Run #8 已成功。当前文档索引提交会触发新的 CI，需以最新 main 的 Run 为准。

## 2026-11-29 — 补齐 Pages / Workers 部署教程与安全构建目录

- 新增 docs/WORKERS-AND-PAGES-SETUP-CN.md，基于 Cloudflare 官方文档整理 Dashboard 创建流程、GitHub 集成、Pages 构建设置、Worker 独立部署、Pages Functions 替代方案、验证与回滚方式。
- 明确当前 Next 阶段仅需独立 Pages 测试站，不应为了“两个都建”而提前创建没有业务用途的 Worker。
- 新增 scripts/build-static.mjs 与 npm run build，使用白名单将 index.html 与 assets 下三个浏览器文件复制到 dist/；不把仓库根目录下的测试、规则、交接文档公开部署。新增 .gitignore 忽略 dist/。
- 更新 CI，先构建安全静态目录，再检查 JavaScript 语法并运行单元测试；新增构建白名单测试。
- 教程仅说明资源创建流程；没有实际操作用户的 Cloudflare 控制台，也没有声称已经完成线上部署。
- 功能提交 6b34dafcc3596f90451e2069c80ab5c1acd0b36b 对应 CI Run #8 已完成并成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46275778593；该文档同步提交会触发新的 CI，交付前仍需核对最新 Run。

> 采用追加式日志；最新条目写在最前面，不覆盖历史事实。明确区分自动化测试与真实浏览器实测。

## 2026-11-29 — 修正脱敏报告测试并加强 CI 语法检查

- 初版增强诊断器触发 CI Run #6 失败：8 项中 7 项通过；失败原因是测试将对象直接传入 assert.doesNotMatch（该断言需要字符串），属测试写法错误。
- 已将脱敏报告的检查改为验证对象键白名单，仍确保输入中的完整 URL、query、body 和 token 不会进入导出 JSON。
- CI 增加 Node 语法检查步骤，分别检查 assets/probe.js 和 assets/report.js，然后运行 npm test。
- 本次修订后的 CI 尚待核验。真实浏览器上游与媒体播放仍未测试。

> 采用追加式日志；最新条目写在最前面，不覆盖历史事实。明确区分自动化测试与真实浏览器实测。

## 2026-11-29 — 增强阶段 0 诊断器

- 对当前探测页进行面向架构决策的增强，而非提前进入完整 SDK 或播放器重构。
- 增加手动浏览器能力探测：MSE、ManagedMediaSource、示例 HEVC codec 支持、渐进式 video 的 canPlayType、MediaCapabilities 示例、WebCrypto AES-CTR、OPFS 与 Service Worker API。
- 媒体 Range 结果展示 JS 实际可读的 Content-Range、Content-Length、Accept-Ranges 和 Content-Type，帮助区分正文可读与响应头可读。
- 新增 assets/report.js，使用显式字段白名单生成脱敏 JSON；导出不含完整媒体 URL/query、响应正文、Cookie、token 或内容密钥。为白名单做单元测试。
- 将 Fetch 超时保持到响应体读取结束，避免只对首个响应头等待超时而正文读取无限挂起。
- 明确 API 目前只做 GET + 无效签名头探测，不等于 SDK 实际 POST/gzip 请求。
- 新增/扩展自动化测试，覆盖能力检测、脱敏报告及 Range 响应头可读性。
- 本次提交后的 CI 结果需在交付前重新核验；自动测试不会验证真实红果 CORS、媒体解密或播放。
- 真实浏览器测试仍未取得。下一步为独立 HTTPS 部署和 3～5 条动态媒体 CDN Range 抽样，再依据结果确定混合/全直连路线。

## 2026-11-29 — 统一架构和真实网络验证文档

- 统一 docs/architecture.md 与 docs/direct-connect-validation.md，区分 preflight、Fetch 正文可读、SDK 请求、媒体 Range、CENC、播放器和设备实测。
- 最近一次在该迭代开始前已知的 CI Run #4 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46272367127。
- 补充结果矩阵与判读规则，避免将 TypeError 直接认定为 CORS、将 206 误判为正文可读、将 CI 通过误判为播放成功。
- 浏览器真实结果仍未知。

## 2026-11-29 — 无缝接手文档与开发边界补齐

- 新增 START-HERE-CN.md，规定用户只需说“接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发”即可让 GPT 自行读取仓库并接手。
- 明确生产维护线与 Next 重构线分工，Pages/Workers 是部署组件，不是额外产品线；Next 初期只作为独立静态站。
- 补齐 AGENTS、PROTOCOL、HANDOFF、项目边界和测试/部署手册，建立阶段 0～5 路线、证据等级、安全规则与每轮交接纪律。

## 2026-11-29 — 初始化客户端直连实验仓库

- 新建独立实验仓库，与现有 beixiaoguo-CF 生产线路分离。
- 原生 Android/openhongguo 实现为匿名设备状态本地存储、Go/WASM 适配和 CENC Range 解密提供参考。
- 增加阶段 0 页面：用户手动探测两个只读 API 路径，手动粘贴媒体 URL 测试 1 KiB Range。
- 不自动注册/重置匿名设备，不记录完整播放 URL，不下载整集视频。
- CI #1 测试成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897。该测试不代表真实上游 CORS 成功。
