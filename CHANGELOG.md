## [0.1.64] - 2026-12-12

### openhongguo v1.1.0 SDK 基线升级
- Go/WASM 构建固定升级至自有正式 Release `openhongguo v1.1.0`，源码 commit `a2f0299e02a2a7a83d2a70de2ba3cff377d3c9a9`；构建脚本校验 tag 与精确 SHA，并执行 SDK Go vet/test。
- 同步 Node/WASM、Pages Functions 与 Workers 构建及 SDK smoke test；所有 HTML、JS、Route B 与 Go API 资源缓存键统一到 v0.1.64。
- 本 Release 仍为实验 prerelease，只发布源码与构建元数据，不部署生产 Cloudflare Pages/Worker，也不改变生产域名、DNS 或 routes。

## [0.1.63] - 2026-12-11

### Route B 默认播放与 DEBUG 诊断总开关
- 受保护 CENC 视频默认使用 Route B 浏览器直连 Range/WASM 连续播放；CF 兼容模式保留为手动备选。旧版本的兼容模式默认值会迁移为 Route B 一次，同时保留设备的预取与预加载数值设置。
- 播放设置新增 DEBUG 总开关，默认关闭。关闭时不加载本地历史日志、不新增本地诊断日志、不显示主界面/播放器 DEBUG 入口，也不发送 `X-BXG-Debug`；边缘函数不记录/返回本次 API 请求的 DEBUG 事件，并清理该会话已有的边缘临时日志。
- 开启 DEBUG 后才会附带诊断请求头、显示入口，并启用本地和服务端会话级日志；恢复本设备推荐设置会把 DEBUG 重置为关闭。
- 升级应用、HTML 资源键、Route B/直连模块与 API 版本到 v0.1.63，增加 Route B 默认迁移、DEBUG opt-in 和服务端采集门禁回归测试。

### 验收边界
- 完整 Linux/Windows CI、Pages/Workers build 与 runtime smoke 通过后再合并。Route B 的真实画面/声音和 seek 仍需目标浏览器验收；不自动创建 Release、不部署生产 CF。

---

## [0.1.62] - 2026-12-10

### Route B GOP 展示时间窗与缓冲推进修复
- fMP4 GOP 的展示时间窗改为只扫描该 GOP 自己的样本，以 min(PTS) 和 max(PTS+duration) 确定起止；不再用下一 GOP IDR 的 PTS 作为当前 GOP 结束时间，避免下一 GOP 正 composition offset 把时间边界虚高。
- 已追加 GOP 记录 generation；旧 seek/recovery generation 可以重试一次，同 generation 内若缓冲仍不覆盖则明确停止重复追加。每条 GOP 追加诊断直接记录视频/音频 SourceBuffer 区间。
- Range cache 命中时不再把每次复制追加到 touchedBuffers，避免重复副本被整个播放会话长期持有。
- 新增正/负 composition offset 的 GOP 时间窗回归测试、短边界 GOP 调度测试，并将这些不变量加入静态门禁。应用/资源缓存版本同步为 v0.1.62。

### 验收边界
- 需要重新在真实浏览器播放到约 12 秒，确认 GOP 追加顺序继续推进且声音、画面、音画同步和跨 GOP seek 正常。CI 通过不等于真实播放验收完成；不自动创建 Release、不触碰生产 CF。

---

## [0.1.61] - 2026-12-10

### Route B 缓冲缺口无进展保护
- 根据真实浏览器诊断，修复播放头离开缓冲区后反复选择并追加同一个 GOP 的循环；同一 GOP 已追加但 SourceBuffer 区间仍不覆盖目标时，停止重复 append 并输出明确失败分类。
- 失败诊断新增当前播放头、HTMLMediaElement 缓冲区、视频/音频 SourceBuffer ranges、SourceBuffer updating 状态及 GOP 时间范围，便于定位时间线/双轨覆盖不一致。
- 新增调度判定回归测试，并把无进展防护加入静态门禁。版本与缓存键同步提升到 v0.1.61。

### 验收边界
- 修复针对真实日志揭示的重复追加循环；必须重新在浏览器实际播放验证画面、声音、缓冲恢复及跨 GOP seek。CI 通过不等于真实播放验收通过。

---

## [0.1.60] - 2026-12-10

### Route B 连续播放与边缘资源稳定性修复
- 调度按当前播放位置所在连续缓冲区的末端选择下一个 GOP；回拖到旧缓冲段时优先补齐中间缺口，并用严格区间覆盖检测避免把相邻短 GOP 误判为已缓冲。
- CENC fMP4 轨道表缓存于 Layout；音频切窗计入 elst.media_time；允许音轨先结束的静音片尾 GOP 只追加视频，不因此终止播放。Init Segment 中 mvhd/tkhd/mdhd 时长归零。
- CENC WASM 的 fMP4 段直接返回 Uint8Array，降低 JSON/Base64 往返和瞬时内存放大；Range 回调按 layout ID 隔离。Route B 预热跳过重复的独立 moov 探测。
- 租约按上游真实 expiresAt 计算、上限 45 分钟，恢复前台/继续播放/seek 时主动 touch，并对失效 layout 尝试在 URL 未过期时重开。
- 受保护媒体预热移至 context.waitUntil，串行度降为 1；补齐模块缓存版本参数与首页/全直连页 no-cache。
- 修正切集 loadedmetadata 监听器、设置重置/日志、全屏弹窗、收起播放器状态与临时 2× UI；文档基线同步到 v0.1.60。

### 验证边界
- 回归测试覆盖 GOP 缺口调度、AAC priming 与静音片尾；实际验收仍需区分 Node/Go/WASM、Pages/Workers smoke 和真实浏览器画面/音频。CI 通过本身不代表真实 CDN 上的连续有声播放已人工确认。

## [0.1.58] - 2026-12-08

### 修复 Route B DEBUG 两个入口无有效反馈
- Route B Range/WASM 预检与首个 GOP 验证不再要求播放器内部先标记 `protected=true`；直接使用当前选中的分集发起独立 no-store 请求，由 API 对受保护 CENC 凭据作最终校验。
- 两个按钮在点击时立即写入 DEBUG 事件；没有当前分集时明确提示先选择分集；API、凭据、动态模块或 MSE 失败时记录经过 URL/密钥脱敏的错误原因，并显示可读提示。
- Route B 仍不开放为常规播放模式：当前交付仍是一次性 Range/WASM 预检与单 GOP MSE 实验，不是连续播放器，也未把 playing 事件冒充有声验收。

### 验证边界
- 最终修复代码提交 `d3483c6fe0d76448c397bde8937fadca3b5d6e56` 已通过 [CI Run #48087060637](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48087060637)：Linux/Windows npm test、Go/CENC native test、WASM build、Pages Functions 与 Workers runtime smoke 全部通过。
- 增加 Route B DEBUG 当前分集上下文恢复、点击事件与脱敏错误反馈；静态门禁新增 JS `node --check`，避免前端语法错误造成所有事件监听失效。
- 自动化运行时 smoke 仍不代替真实浏览器端媒体源、首帧及音频的实际验证；Route B 继续禁用为常规播放模式，因为目前只有单 GOP MSE 原型。
- 本 Release 仅为实验 prerelease，不部署生产 Cloudflare Pages/Workers，不修改生产域名、DNS、routes 或参考仓库 `beixiaoguo-CF`。

## [0.1.57] - 2026-12-08

### Route B B1 首个 GOP 双轨 fMP4 原型（经 CI 修正）
- Go/CENC packager 读取 progressive MP4 样本表，按同步样本划分视频 GOP，按展示时间选取匹配音频样本，合并可合并的 Range 区间并复用现有 AES-CTR 解密。
- 输出独立视频/音频 Init Segment 和 `moof+mdat`；加密 `encv/enca` 通过 `sinf/frma` 重建为清流 `hvc1/mp4a`，init 省略 CENC protection/auxiliary boxes，同时保留源 `elst` 与 `roll` sample-group 语义。
- `trun` version 1 交付 signed composition offsets、sample durations/sizes/flags；HEVC DPB-aware Level 归一化修改内存 `moov` 中 hvcC 与 VPS/SPS。
- CENC WASM 提供 `fmp4Info`、`buildInitSegments`、`buildGopSegments`；主页 DEBUG 提供“路线 B · 首个 GOP 播放验证”，使用双 SourceBuffer 并记录 loadedmetadata/loadeddata/playing。
- Route B 设置仍保持 disabled，直到真实浏览器画面和声音通过验收。当前 DEBUG 原型只加载一个 GOP，不包含连续调度/seek；playing 事件不等于人工确认有声。

### 验证与边界
- 代码基线 `3d301ca795b5f709051d8c8a52dcc029444a5584` 的 [CI Run #48072777699](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48072777699) 已通过 Linux/Windows、Go native tests、WASM、Pages Functions 和 Workers runtime smoke。此版本号/缓存键更新仍需重新跑发布流水线。
- Route A 不出现在主页受保护播放选项；全直连源码保留在 `/direct.html` 作为独立取证/回滚；默认 CF 兼容模式不变。
- 只发布实验 prerelease，不部署独立测试站，不触碰生产 CF、DNS、Worker routes 或用户流量。


## [0.1.56] - 2026-12-08

### Route B B1 首个 GOP 原型
- 新增 Go/CENC fMP4 packager：从 progressive MP4 样本表建立 video/audio track index，按随机访问点划分 GOP，合并样本 Range，复用 CENC AES-CTR 逻辑解密，并生成双轨 `ftyp+moov(mvex/trex)` Init Segment 和 `moof+mdat` Media Segment。
- 清流 Init Segment 会把 `encv/enca` sample entry 依据 `sinf/frma` 转成 `hvc1/mp4a`，移除 CENC auxiliary/protection box；HEVC DPB-aware Level 归一化在内存 `moov` 上完成，并同步更新 hvcC 与 VPS/SPS Level。
- 视频 fragment 使用 `trun` version 1、signed composition offset 和 sample flags；音频输出保留样本 edit-list 语义，并把 roll sample-group mapping 带入 fragment。
- CENC WASM 暴露 `fmp4Info`、`buildInitSegments`、`buildGopSegments`；主页 DEBUG 新增“路线 B · 首个 GOP 播放验证”，分别 append video/audio SourceBuffer，记录 loadedmetadata、loadeddata、playing 与安全的阶段日志。
- Route B 仍在受保护视频设置中保持 disabled。这个原型只验证一个 GOP 的 MSE 交付，不支持连续调度/seek；即使触发 playing 事件，也必须人工确认真实画面与声音后才算 B1 验收。

### 选线与兼容
- Route A 仍不出现在主页播放选项；全直连页面/源码仍独立保留作回滚/取证；默认 CF 兼容模式保持实际播放路线。
- 版本与资源 cache query 更新到 0.1.56。此提交需通过 native Go tests、Go/WASM build、Linux/Windows npm test、Pages/Workers runtime smoke；尚不部署独立测试站或生产。


- Follow-up test alignment: replace legacy homepage assertions requiring Route A/full-direct choices with assertions for disabled Route B, no primary A/full-direct selector, and isolated `/direct.html` retention. CI re-run pending.
## [0.1.55] - 2026-12-08

### 选线收敛：Route B 为主攻方向
- 主页设置移除 Route A 原生 EME 选择，增加可见但禁用的 Route B 项；完成双轨 fMP4、首个 GOP append、真实画面与声音验收后才开放。
- 旧 localStorage 若保存 `eme-direct`，升级后自动回到兼容模式。
- 主页 DEBUG 移除全直连连接等级 selector/跳转；`/direct.html` 与全直连源码仍独立保留为回滚/取证材料，不进入主页主流程选项。
- Route B 预检可从兼容模式当前受保护分集触发：用户显式点击时临时请求 no-store 上游媒体地址与密钥，只在内存用于 Range/WASM 探测，不写日志/持久化，不切换实际播放器。
- B1 fMP4/MSE 尚未实现；UI 如实将 Route B 标为开发中，不把预检当作真实播放。

### 版本与验证
- VERSION/package/API/主页/直连页与 Route B/CENC probe 缓存 query 统一到 0.1.55。完整 CI 和 runtime smoke 待本提交验证。
- 本轮不部署独立测试站，不修改生产 CF、DNS、域名、Worker route 或正式流量。


## [0.1.54] - 2026-12-08

### P0：Route B 运行时、缓存与主站播放稳定性
- 服务端 functions/cenc-runtime.js 与浏览器 assets/route-b.js 共用 Go WASM 退出观察器；同时处理 go.run() 异常退出与意外正常结束。generation 与 Promise 身份双重校验，旧实例不能清理新实例。
- Route B 的 cenc-probe.js、wasm_exec.js、cenc-range.wasm 缓存键统一到 0.1.54；静态检查阻止旧的 0.1.46 缓存键回归。
- 主站预取缓存记录请求时的画质，并按 episode + requested quality 校验；旧画质或缺失画质元数据的缓存不再被当前播放复用。
- 修复主站 DEBUG 日志与异常栈的换行处理。
- Direct 构建同步生成 cenc-probe.js 与 WASM 生命周期 helper；public 发布副本保持一致。
- 根目录 Go module 对齐 openhongguo v1.0.8；保留独立构建脚本并增加显式 npm run build:openhongguo-wasm 入口。

### Route B B1 工程约束（尚未实现或验收）
- 音视频独立 SourceBuffer，各自 Init Segment 与 Media Segment 由 Go/WASM 生成。
- trun version 1 的 signed composition offsets；sample_flags 与 first_sample_flags 分别按 0x000400 / 0x000004 处理；随机访问帧需正确标记。
- AAC 保留并正确映射源 elst 与 roll 分组；appendWindow 不能未经解码实测被当作 decoder preroll 方案。
- HEVC Level 归一化复用 DPB-aware 规则，并同步修正 hvcC 与 VPS/SPS 中的 Level 声明。
- Range 合并按实际样本偏移和 interleaving 计算，并受请求/字节预算约束。

### 验收边界
- 本版本 CI 只验证自动化测试、构建及 runtime smoke；不代表 Route B 已完成 fMP4 append、真实出画有声、seek 或连续播放。
- 只修改 Next 实验仓库；不部署独立测试站、不修改生产 CF、Pages、Worker routes、DNS 或正式用户流量。


- Follow-up CI gate correction: make DEBUG newline static assertions distinguish the invalid double-backslash sequence from the valid newline escape; retain the assertion rather than weakening/removing it.
- Follow-up static-check correction: keep the runtime lifecycle source under a distinct variable name to avoid colliding with the pre-existing CENC bundle check; the newline assertion continues to test only the invalid escaped form.

## [0.1.53] - 2026-12-08

### openhongguo v1.0.8：HEVC VPS/DPB-aware level normalization

- 混合 Go/WASM 与浏览器全直连桥接均固定升级到自有正式 `openhongguo v1.0.8`，tag 精确 commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde`；构建 fetch 后核对完整 commit。
- 构建源码门禁新增 `internal/media/hevc.go: hvccRequiredDPB` 检查，确保两条 WASM 路径均含 HEVC VPS decoded-picture-buffer 感知的 level 归一化修复。
- 保留详情/分集调用链、V5 VideoTab 优先与有界回退、MiniReel 独立两小时播放身份、CENC/Range、路线 A/B 实验、媒体会话、HEIC 回退与 DEBUG。
- 共享匿名档案策略继续保持 `deviceResets=0`；不因普通播放错误自动 ResetDevice，不改变本地 IndexedDB 收藏、历史、进度或设置。
- 完整 CI 需重新验证 Go vet/test、Node/WASM、CENC native/WASM、Pages Functions runtime、Workers dry-run/runtime 及 Windows npm test。
- 2026-12-08：CI Run #48044281875 已对 SDK v1.0.8 / peeled commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde` 通过 Windows npm tests、Linux Go/WASM、CENC、Pages Functions 和 Workers runtime smoke；本提交触发正式 prerelease workflow 对完整构建再次验证。
- 这是 Next 实验线的 prerelease，仅发布源码快照与 build-info；不部署生产 CF，也不自动部署独立测试站。真实浏览器媒体、HEVC 解码、CENC/EME 和连续播放仍须单独验收。

## [0.1.52] - 2026-12-04
- 修正后 CI Run [#47369191263](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47369191263) 已通过：Linux Go SDK/Node、Pages Functions/WASM、Workers dry-run/runtime smoke 全部成功，Windows npm test 成功。health JSON 已透传 MiniReel 独立身份与两小时 TTL 字段供 smoke 验证。

### openhongguo v1.0.7：独立 MiniReel 播放身份
- 混合模式 Go/WASM 与 `/direct.html` 浏览器直连桥接均固定升级到自有正式 `openhongguo v1.0.7`（commit `d4080728a1ee077ac776314e3a33b9d9b39b1146`）；构建源码门禁和 Node/Pages/Workers smoke 校验 ref、commit 与 MiniReel build-info。
- Core 新增独立 MiniReel 播放身份与两小时缓存，片库身份与播放身份分离；符合 SDK 规则的播放路由错误（空响应或 110001）仅刷新独立播放身份，不重置共享片库 ProfileStore。
- 混合 API 与全直连客户端继续设置 `deviceResets=0`；目录匿名身份不会因普通播放错误被 ResetDevice。MiniReel 专用播放身份刷新属于 SDK 内部路由恢复，不会覆盖本地 IndexedDB/片库档案。
- 同步 API VERSION、DEBUG/全直连版本、主站和 `/direct.html` 资源缓存键；静态测试额外保证 canonical 与生成后的全直连脚本版本一致。
- 保留详情/分集调用链修复、V5 VideoTab 优先及有界回退、CENC/Range、路线 A/B 实验、媒体会话、HEIC 回退和 DEBUG。
- Release 仅生成实验仓库代码快照/构建元数据，不部署 Pages/Workers 或切换生产流量；真实浏览器媒体/CENC/EME 播放仍需单独验收。

## [0.1.51] - 2026-12-04

- Build-gate alignment: verify the v1.0.6 self-owned SDK ref/commit and keep both main and full-direct asset cache keys aligned with this release version.

- Build gate correction: match the actual v1.0.6 source comment that promotes VideoTab to the first playback attempt.

- Build gate correction: match the actual v1.0.6 source comment that promotes VideoTab to the first playback attempt.

### openhongguo v1.0.6：同步边缘与全直连实验 SDK
- Release guard: synchronize the app, health API and static resource cache versions to 0.1.51.
- 默认 Go/WASM 与浏览器直连桥接均固定到自有正式 Release `openhongguo v1.0.6`，commit `f64f149b4a8dbd46f74a6879d52d14c3ebf207ba`；构建源码门禁和 Node SDK smoke test 同时校验 ref/commit。
- SDK 详情、短剧排行、弹幕接口同步原生 V5 签名与请求元数据；VideoTab 成为播放取源首选，随后按有限规则回退 single / multi / legacy。
- Go SDK vet/test、Node/WASM 构建、CENC native/WASM、完整 npm 测试、Pages Functions runtime、Workers dry-run/runtime 及浏览器桥接 smoke 全部纳入发布验证。
- 保留 Next 产品边界：混合 API 与全直连客户端继续 `deviceResets=0`；匿名身份只由用户在 DEBUG 中明确手动更换，不因自动播放错误静默重置。收藏、历史、播放进度与设置不变。
- 本仓库仍为 Cloudflare Next 实验线；此 Release 仅生成实验版 GitHub 源码快照和 build-info，不部署生产 CF，也不自动部署独立测试站。CI 不代表全直连 CENC/EME 真实媒体播放已验收。

## [0.1.50] - 2026-12-03

### openhongguo v1.0.5 与手动匿名身份更换
- 混合模式与全直连 SDK 均固定升级至自有正式 Release openhongguo v1.0.5（commit d8b8fcf706bcf711c43d6b29d4556096ca8f6e28）；构建门禁验证播放 110001 处理及 ResetDevice 失败回滚实现。
- 主站 DEBUG 增加手动更换当前浏览器会话匿名设备；只重置该浏览器 CF 混合模式 profile，不影响其他浏览器会话。
- /direct.html DEBUG 增加当前浏览器 IndexedDB 匿名设备更换，保持自动 deviceResets=0；不会清除收藏、观看历史或播放进度。
- 混合 API client 和全直连 client 均不启用自动身份轮换，仍由用户明确点击后才手动更换。
- CI 的 Pages Functions/WASM 与 Workers dry-run/runtime smoke 仅验证实验构建；不代表测试站已部署或真实媒体播放已验收。
### Release scope
- Signed? No. This experimental Release contains source/build metadata only; no Pages/Workers deployment is performed.
- Manual identity controls are deliberately scoped to the current browser session (hybrid) or this browser's IndexedDB profile (full-direct).


## v0.1.49 — 同步 openhongguo v1.0.4，保留 Next 手动身份控制

- 默认 Go/WASM 与 Cloudflare SDK 固定升级到自有正式 Release openhongguo v1.0.4，pin commit a74e7ea72249c8c16533e4ec4cb565d8daff1dc9，并更新 build metadata / runtime smoke / release metadata。
- 构建源码门禁确认 SDK 包含播放业务码 110001 的可识别处理；Next 不启用自动轮换：混合 API client 和全直连 WASM client 均使用 deviceResets=0，失败时不会后台重置或换匿名设备，符合 Next 产品规则。
- 直连/混合两种模式、路线 A/B 探索、Range/CENC、WASM runtime 恢复、缓存和 DEBUG 功能保持不变。
- 版本统一升到 0.1.49；CI 将运行完整 npm test、Go SDK/CENC 构建、Pages/Workers 与 browser WASM smoke。
- 本仓库为实验线，不触碰生产 CF；构建/CI 通过不等于浏览器真实媒体解密与连续播放通过，也不等于已部署独立测试站。

## v0.1.48 — 同步 openhongguo v1.0.3（CI 已验证）

- 浏览器直连实验和边缘 Go/WASM SDK 默认源码升级至自有正式 Release `openhongguo v1.0.3`，固定并校验 commit `c38e6e063173845b3f65f8f294981a38d41321ba`。
- 同步 `fallback_api` 编码兼容回退：按上游候选参数请求备用流，优先 H.264；ByteVC2/VVC-only 模型不会再被当作正常视频流。
- 保留 Pages / Workers Go/WASM runtime、CENC Range 解密、直连实验、诊断和现有页面行为。
- CI 将执行 Node/SDK 测试、浏览器 WASM smoke、Pages Functions 构建与运行时 smoke、Workers dry-run 和 runtime smoke。
- 本 Release 仍为实验版源码快照和构建元数据，不会部署到生产 Cloudflare Pages/Workers；全直连与真实分集播放仍需实际环境验收。

## v0.1.47 — 同步 openhongguo v1.0.2

- 浏览器全直连实验默认 SDK 源码从 v1.0.0 升级到自有正式 Release v1.0.2，并记录固定 commit，避免滚动 main 造成构建漂移。
- Go 模块依赖同步改为自有 fork 的 v1.0.2；保留 `BXG_OPENHONGGUO_REF` 供显式实验覆盖。
- 保留默认 Cloudflare 兼容播放路径、现有 CENC/Range 诊断和运行时恢复逻辑；本次 CI 不会部署到生产 Pages/Worker。
- CI 通过后发布实验版本源码快照与 SDK 构建元数据；这不代表全直连媒体播放已完成实机验收。

## Release verification — 2026-12-02

- 正式校验固定的自有 openhongguo v1.0.2（commit `68fd4d23afd8f2688bae874b37ea1604b518cb79`）。
- GitHub Actions run `46893019611`：Linux build/smoke 与 Windows test 两个 job 全部通过，覆盖 SDK Go 测试、WASM 构建、Pages Functions 运行时 smoke、Workers dry-run 与运行时 smoke。
- 本次 v0.1.47 为实验性 prerelease；工作流不会向生产 Cloudflare Pages 或 Worker 部署。浏览器全直连和真实媒体播放仍需实际环境验收。
