# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.27 — 全直连自动加载与可判读 DEBUG

用户明确要求 Next 仍以“用户直连”为初衷，但需要比较不同程度的直连，不应因为全直连失败就放弃完整功能。当前实现把两种链路放在同一个 Next 测试站：

- 主页混合模式：迁入维护仓库的完整主页/API/DEBUG/图片/播放/CENC Range 解密链路。
- 全直连实验：/direct.html 由浏览器运行 Go/WASM 的 openhongguo SDK；页面进入后自动尝试匿名设备注册与推荐加载，不需要首次手动点击。失败后保留手动重试，但不会无限自动重试。浏览器直接发起匿名设备注册和内容请求，并把媒体源交给本地播放器。

主页 DEBUG 里可以一键进全直连实验；全直连 DEBUG 里可切回混合模式。

## 原始问题与证据

用户在上一版 v0.0.6 点击“加载推荐”后看到：

openhongguo: transport failure: https://log5-applog-lq.fqnovel.com/service/2/device_register/

这证明失败发生在 SDK 首次匿名读取所需的设备注册传输阶段，尚未进入推荐结果处理。旧桥接层把具体 Fetch 异常压成通用 transport failure。底层根因尚未由浏览器 Network/新 DEBUG 证实；可能是浏览器 CORS/OPTIONS 预检、TLS、DNS 或网络错误，不能仅凭通用错误断言哪一种。

## v0.1.26 已迁入的 CF 功能

- 发现、排行榜、新剧、热搜、搜索、我的收藏、详情、分集、倍速、上下滑切集、连播和预加载。
- Pages Functions 和 Workers 共用的匿名 API handler、openhongguo SDK/WASM 构建、边缘 runtime diagnostics。
- 前端 DEBUG 与边缘每请求 trace、请求会话日志、诊断包及复制当前集上游测试地址。
- 图片受限代理、HEIC/HEIF 客户端回退。
- CENC 加密媒体会话、Range 解析、边缘渐进 AES-CTR 解密与媒体边缘缓存。
- 生产版的 Pages/Workers 配置与本地 smoke 测试迁到 Next，并把 Worker 名称改成 beixiaoguo-cf-next / beixiaoguo-cf-next-worker。

迁移参考源是维护仓库 xiaobei206/beixiaoguo-CF 的 main SHA 4cc804372eaceb9187b890a3f5bffcd9db11de6b。生产仓库只读，未修改其代码、正式域名或配置。

## v0.1.27 全直连自动加载与 DEBUG 增强

- 页面启动后自动执行一次推荐加载；请求防重入，失败后显示实际错误并保留手动重试入口。切换到 /direct.html 后同样自动执行。
- DEBUG 事件增加每次页面运行 ID、事件序号与自本次打开以来的耗时；诊断包提供当前运行计数、推荐加载结果及分层判断。
- 传输层为每个请求分配 requestId，并关联 request/response/body-read/error 事件；记录跨域标记、非简单请求头、Content-Type 和“很可能触发 OPTIONS 预检”的依据。该判断是启发式提示，不假称浏览器脚本能读取被拦截的 OPTIONS 响应。
- 新增 WASM 加载阶段、浏览器在线/离线、页面可见性、CSP 拦截、网络能力、缓冲范围与播放倍率等诊断字段；不记录请求头值、查询参数值、完整签名 URL、Cookie 或内容密钥。
- 用户实测全直连仍在 log5-applog-lq.fqnovel.com/service/2/device_register/ 遇到 TypeError: Failed to fetch。跨域预检是重点怀疑点，但 TLS/DNS/网络仍未排除。自动加载解决无需手动启动和日志完整度，不会绕过浏览器 CORS 安全边界。

## 全直连 DEBUG

assets/openhongguo-runtime.js 在请求阶段发出本地诊断事件：
- transport.request：方法、host/path、query 参数名、请求头名、body 字节数、凭据模式。
- transport.response：状态码、耗时，以及浏览器实际暴露的 Content-Type/Length/Range、Accept-Ranges、Access-Control-Allow-*、Vary、Server、CF-Ray 等响应头。
- transport.error：目标、耗时、错误名、原始错误文本和有限原因提示。
- IndexedDB profile load/save，SDK 初始化与调用阶段，JS uncaught/unhandled rejection，媒体 load/playing/waiting/stalled/error/encrypted 状态。

日志不伪造浏览器不可见的 HTTP 预检结果，不记录 Cookie 值、签名头、完整签名 URL 或内容密钥。

## 自动化/CI

首轮 CI Run #46336425079 在 Static checks and SDK smoke test 失败，原因是检查器 VERSION 变量声明顺序和 Worker 名称断言；已在提交 3ea04b84aec5a493ba9d1ed3131f2c4a4c16d04b 修正。该提交对应完整 CI Run #46336596178 已通过（Linux build-and-smoke、Windows npm test 均成功）：npm test、Pages Functions 构建/运行时 smoke、Workers dry-run/运行时 smoke 全部通过。CI 不证明真实浏览器上游 CORS、媒体 Range、EME/CENC 播放成功。

## 部署状态

- Next 功能迁移提交：fead6cbc9de39cd13baa2a0e23dcfef0c3a0b5ba。
- Next CI 修复提交：3ea04b84aec5a493ba9d1ed3131f2c4a4c16d04b。
- CI Run #46336596178：通过；https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46336596178。
- 当前 main 截至本交接文档变更前为 3ea04b84aec5a493ba9d1ed3131f2c4a4c16d04b；文档同步会产生一个新的 docs commit。
- Next 测试站：https://beixiaoguo-cf-next-test.pages.dev/；用户已提供 v0.1.26 的真实浏览器 DEBUG。v0.1.27 是否已经由 Pages 自动部署，仍需单独核验，不能用 CI 单独证明。
- 生产维护仓库 xiaobei206/beixiaoguo-CF、生产 Pages、域名与 Worker route：本轮未修改。
- 生产 fork/线上实际 Worker 版本：不作为本轮验收目标，也未声称已更新。

## 下一步第一动作

下一步先确认是否存在 Next 独立 Pages 的最新部署以及部署 commit；若当前站点确实自动连接本仓库，核对它实际部署的是本次 SHA，否则将 Next 部署至独立 HTTPS 测试站。分别测试混合模式与全直连模式的相同动作（推荐 → 详情/分集 → 播放模型 → 媒体 → CENC/Range），用 DEBUG 包比较真实失败阶段。当前真实浏览器/测试站结果仍未验证。生产切换必须另获用户明确授权。
