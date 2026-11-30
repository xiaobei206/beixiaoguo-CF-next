# 贝小果 Next：匿名客户端直连分级实验

贝小果 Next 是匿名浏览器客户端实验线，目标不是把所有流量都搬进 CF，而是对比不同直连程度，在保持完整产品能力的同时，找到可行的用户直连路径。

## v0.1.27 的两种连接等级

| 模式 | 匿名 API / 设备注册 | 普通媒体 | CENC 受保护媒体 |
|---|---|---|---|
| 混合模式（主页默认） | Cloudflare Pages Functions / Worker | 尽量由浏览器直接访问媒体 CDN | Cloudflare 边缘 Range 解密后播放 |
| 全直连实验（主页 DEBUG 一键进入 /direct.html） | 浏览器直接运行 Go/WASM SDK，直接请求上游 | 浏览器直接播放 | 浏览器本地尝试 EME ClearKey |

主页保留 CF 版完整功能：发现、排行榜、新剧、热搜、收藏、搜索、详情、分集、倍速/连播/预加载、图片兼容、播放及边缘 CENC Range 解密。原有前端与边缘 DEBUG 诊断机制也已迁入。全直连实验页专注用同一真实 SDK 走浏览器网络，记录设备注册、匿名 API 和播放阶段的具体表现。

## DEBUG 能看什么

混合模式 DEBUG 采集前端 API/媒体错误、Cloudflare 请求 trace、上游请求/响应阶段、Go/WASM 运行状态、图片加载、播放器状态、CENC/Range 分段解密和会话错误；提供完整诊断包以及复制当前集上游测试地址。

全直连页 DEBUG 额外记录浏览器 Fetch 的请求方法、目标 host/path、query 参数名称、请求头名称、请求/响应耗时、浏览器原始错误名与信息、CORS/Range/Content-Type 等浏览器确实暴露的响应头、IndexedDB 匿名档案状态、WASM 与 EME/媒体状态。浏览器未能读取的响应头不会被伪造；若 CORS 预检失败，浏览器可能只提供 TypeError: Failed to fetch，仍需按具体网络环境判断。

## 匿名与本地数据

本站无账号登录、无自建用户数据库。收藏和观看历史保存在浏览器 localStorage；全直连 SDK 匿名设备档案在 IndexedDB。混合模式为复用 SDK，CF 运行实例会暂存运行所需的内存状态，不写 KV、D1 或持久用户数据库。普通刷新不会清空 localStorage/IndexedDB；清除网站数据会删除本地状态。

进入全直连实验页面时，页面会自动尝试加载推荐；真实 SDK 可能按上游协议注册匿名设备，这不是本站账号注册。自动尝试失败时，DEBUG 会保留请求阶段与失败依据；不会自动无限重试或通过 CF 静默回退。

## 构建与证据边界

npm test 会构建当前 openhongguo SDK、CF/Workers 与浏览器直连所需的 WASM，并执行静态检查、媒体会话、图片、SDK 与直接传输测试。GitHub CI 通过不代表目标浏览器 CORS、Cookie、真实播放或独立测试站部署已经成功。

生产仓库 xiaobei206/beixiaoguo-CF、生产域名、Pages 绑定及 Worker route 未经用户明确授权绝不修改。本仓库必须使用独立 HTTPS 测试站进行真实验收。

接手时先阅读 START-HERE-CN.md、AGENTS.md、PROTOCOL.md、HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。
