import { createOpenHongguoClient } from "./openhongguo-runtime.js?v=0.1.64";
import { listFavorites, isFavorite, toggleFavorite, listHistory, recordHistory, clearHistory } from "./local-data.js?v=0.1.64";
import { startClearKeyPlayback, startDirectPlayback } from "./clear-key.js?v=0.1.64";

const $ = (selector) => document.querySelector(selector);
const statusNode = $("#app-status");
const cardHost = $("#catalog-results");
const detailHost = $("#detail-view");
const shelfHost = $("#shelf-view");
const videoHost = $("#player-panel");
let apiPromise;
const DIRECT_CREDENTIALS_STORAGE_KEY = "bxg-next-direct-credentials-v1";
let directCredentialsMode = (() => {
  try { return sessionStorage.getItem(DIRECT_CREDENTIALS_STORAGE_KEY) === "omit" ? "omit" : "include"; }
  catch { return "include"; }
})();
let activeSeries = null;
let activeStreamCleanup = null;
let currentView = "discover";
const DIRECT_DEBUG_KEY = "bxg-next-direct-debug-v1";
const DIRECT_DEBUG_LIMIT = 300;
let directDebugEvents = [];
try {
  const saved = JSON.parse(sessionStorage.getItem(DIRECT_DEBUG_KEY) || "[]");
  if (Array.isArray(saved)) directDebugEvents = saved.slice(-DIRECT_DEBUG_LIMIT);
} catch {}
const DIRECT_APP_VERSION = "0.1.64";
const DIRECT_PAGE_STARTED_AT = performance.now();
const DIRECT_PAGE_RUN_ID = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
  ? crypto.randomUUID()
  : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
let directEventSequence = directDebugEvents.reduce((max, item) => Math.max(max, Number(item.seq) || 0), 0);
let directLoadInFlight = false;
let directLoadAttemptCount = 0;

function debugWrite(level, event, detail = {}) {
  const entry = {
    seq: ++directEventSequence,
    pageRunId: DIRECT_PAGE_RUN_ID,
    elapsedMs: Math.max(0, Math.round(performance.now() - DIRECT_PAGE_STARTED_AT)),
    time: new Date().toISOString(), level, event, detail
  };
  directDebugEvents.push(entry);
  if (directDebugEvents.length > DIRECT_DEBUG_LIMIT) directDebugEvents.splice(0, directDebugEvents.length - DIRECT_DEBUG_LIMIT);
  try { sessionStorage.setItem(DIRECT_DEBUG_KEY, JSON.stringify(directDebugEvents)); } catch {}
  const count = $("#direct-debug-count");
  if (count) count.textContent = String(directDebugEvents.length);
  const dialog = $("#direct-debug-dialog");
  if (dialog && dialog.open) renderDirectDebug();
}

function mediaDiagnostics(video) {
  let mediaTarget = "";
  try {
    const url = new URL(video.currentSrc || video.src || "", location.href);
    mediaTarget = url.origin + url.pathname;
  } catch {}
  let bufferedEnd = 0;
  try {
    if (video.buffered && video.buffered.length) bufferedEnd = Math.round(video.buffered.end(video.buffered.length - 1) * 100) / 100;
  } catch {}
  return {
    mediaTarget, networkState: video.networkState, readyState: video.readyState,
    paused: video.paused, ended: video.ended, seeking: video.seeking, playbackRate: video.playbackRate,
    currentTime: Number.isFinite(video.currentTime) ? Math.round(video.currentTime * 100) / 100 : null,
    duration: Number.isFinite(video.duration) ? Math.round(video.duration * 100) / 100 : null,
    bufferedEnd, bufferedRanges: video.buffered ? video.buffered.length : 0,
    videoWidth: video.videoWidth, videoHeight: video.videoHeight,
    errorCode: video.error ? video.error.code : 0,
    errorMessage: video.error ? String(video.error.message || "") : ""
  };
}

function directCapabilities() {
  const video = document.createElement("video");
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return {
    secureContext: !!globalThis.isSecureContext,
    online: navigator.onLine,
    cookieEnabled: navigator.cookieEnabled,
    wasm: typeof WebAssembly === "object",
    indexedDB: typeof indexedDB !== "undefined",
    fetch: typeof fetch === "function",
    mediaSource: typeof MediaSource !== "undefined",
    eme: typeof navigator.requestMediaKeySystemAccess === "function",
    h264: video.canPlayType('video/mp4; codecs="avc1.42E01E"'),
    hevc: video.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    network: connection ? {
      effectiveType: connection.effectiveType || "",
      downlinkMbps: Number.isFinite(connection.downlink) ? connection.downlink : null,
      rttMs: Number.isFinite(connection.rtt) ? connection.rtt : null,
      saveData: !!connection.saveData
    } : null,
    userAgent: navigator.userAgent, language: navigator.language, platform: navigator.platform || "",
    visibilityState: document.visibilityState, viewport: window.innerWidth + "x" + window.innerHeight
  };
}

function currentRunEvents() {
  return directDebugEvents.filter((item) => item.pageRunId === DIRECT_PAGE_RUN_ID);
}

function directDiagnosticAssessment() {
  const events = currentRunEvents();
  const latest = (name) => [...events].reverse().find((item) => item.event === name);
  const latestOf = (names) => events.filter((item) => names.includes(item.event)).sort((a, b) => (b.seq || 0) - (a.seq || 0))[0];
  const requests = events.filter((item) => item.event === "transport.request");
  const responses = events.filter((item) => item.event === "transport.response");
  const failures = events.filter((item) => item.event === "transport.error");
  const lastSuccess = latest("discover.load.success");
  const lastFailure = latest("discover.load.failed");
  const lastTransportFailure = latest("transport.error");
  const lastSDKFailure = latest("sdk.call.failed");
  const lastSDKSuccess = latest("sdk.call.success");
  const lastPlaying = latest("player.media.playing");
  const lastMediaError = latestOf(["player.media.error", "player.media.stalled"]);
  const lastResponse = responses[responses.length - 1];
  const transportDetail = lastTransportFailure && lastTransportFailure.detail || {};
  const newerTransportError = lastTransportFailure && (!lastResponse || lastTransportFailure.seq > lastResponse.seq);
  const discoverySucceededLast = lastSuccess && (!lastFailure || lastSuccess.seq > lastFailure.seq);
  const discoveryFailedLast = lastFailure && (!lastSuccess || lastFailure.seq > lastSuccess.seq);
  const playingNow = lastPlaying && (!lastMediaError || lastPlaying.seq > lastMediaError.seq);
  let state = "starting";
  let headline = "正在自动尝试连接上游";
  let detail = "页面启动后会自动初始化 SDK 并请求推荐；请求结果会在下方事件中显示。";
  let recommendation = "等待首次推荐请求完成。";
  if (playingNow) {
    state = "playing"; headline = "媒体已进入 playing 状态";
    detail = "浏览器已开始播放；结合缓冲进度、readyState、waiting 和 stalled 事件判断后续卡顿。";
    recommendation = "若出现卡顿，请比较媒体请求目标、缓冲进度与 waiting/stalled 事件时间线。";
  } else if (discoverySucceededLast) {
    state = "success";
    const result = lastSuccess.detail || {};
    headline = "推荐已加载";
    detail = "触发方式：" + (result.trigger || "unknown") + "；条目数：" + (result.itemCount ?? "未知") + "；耗时：" + (result.durationMs ?? "未知") + " ms。";
    recommendation = failures.length ? "推荐成功，但会话中也出现过传输失败；检查对应 Request ID，避免把单个失败误判为全链路失败。" : "可以继续测试搜索、详情、分集和播放模型。";
  } else if (discoveryFailedLast) {
    state = "failed";
    const fail = lastFailure.detail || {};
    headline = "推荐加载失败（" + (fail.trigger || "unknown") + "）";
    detail = "失败耗时：" + (fail.durationMs ?? "未知") + " ms；原因：" + (fail.message || "未提供错误文本") + "。";
    if (newerTransportError && transportDetail.errorName === "TypeError" && /Failed to fetch/i.test(transportDetail.errorMessage || "")) {
      detail += " 最近上游请求：" + (transportDetail.method || "?") + " " + (transportDetail.target || "?") +
        "（" + (transportDetail.durationMs ?? "?") + " ms，Request ID " + (transportDetail.requestId || "未知") + "）。";
      recommendation = transportDetail.preflightLikely
        ? "该跨域请求含非简单请求头或非简单 Content-Type，浏览器很可能先发 OPTIONS 预检；请在 DevTools Network 查看 OPTIONS/拒绝原因。页面脚本无法直接读取被拦截的预检响应。TLS、DNS 或网络故障也仍有可能。"
        : "Fetch 未提供可读取的 HTTP Response；需结合浏览器 Network 判断 CORS、TLS、DNS 或网络原因，不应仅凭此错误断言 CORS。";
    } else recommendation = "打开 DevTools Network 对照最后一个请求阶段；全直连不会通过 CF API 偷偷回退。";
  } else if (newerTransportError) {
    state = "transport-failed"; headline = "浏览器直连请求失败，未取得可读取的响应";
    detail = "最近请求：" + (transportDetail.method || "?") + " " + (transportDetail.target || "?") +
      "；错误：" + (transportDetail.errorName || "?") + " / " + (transportDetail.errorMessage || "未知") +
      "；耗时：" + (transportDetail.durationMs ?? "?") + " ms；Request ID：" + (transportDetail.requestId || "未知") + "。";
    recommendation = transportDetail.preflightLikely
      ? "跨域请求的 OPTIONS 预检是重点检查点，但仅凭 Fetch 错误不能确认；请核对 Network 中 OPTIONS、Allow-Origin、Allow-Credentials 和 Allow-Headers。"
      : "检查浏览器 Network、TLS、DNS 与网络连接；当前脚本没有看到 HTTP 状态码。";
  } else if (lastSDKFailure && (!lastSDKSuccess || lastSDKFailure.seq > lastSDKSuccess.seq)) {
    state = "sdk-failed"; headline = "SDK 调用失败";
    detail = (lastSDKFailure.detail && lastSDKFailure.detail.method || "SDK") + "：" +
      (lastSDKFailure.detail && lastSDKFailure.detail.message || "未提供错误文本");
    recommendation = "查看前序 transport/profile/WASM 事件，以判断失败在初始化、本地档案还是上游请求。";
  } else if (events.some((item) => item.event === "discover.autoload.start")) {
    state = "loading"; headline = "正在自动加载推荐";
    detail = "SDK 已开始加载流程；请等待 transport.response、transport.error 或 discover.load.failed 事件。";
    recommendation = "若长时间停留，检查最后一个事件和 elapsedMs。";
  }
  return {
    state, headline, detail, recommendation,
    counts: {
      currentRunEvents: events.length, transportRequests: requests.length, readableResponses: responses.length,
      transportErrors: failures.length, sdkCallFailures: events.filter((item) => item.event === "sdk.call.failed").length,
      autoLoadAttempts: events.filter((item) => item.event === "discover.autoload.start").length,
      retryAttempts: events.filter((item) => item.event === "discover.load.start").length
    }
  };
}

function renderDirectDebug() {
  const output = $("#direct-debug-output");
  const count = $("#direct-debug-count");
  if (count) count.textContent = String(directDebugEvents.length);
  const summary = $("#direct-debug-summary");
  if (summary) summary.textContent =
    "全直连 · " + directDebugEvents.length + " 条累计事件 / " + currentRunEvents().length + " 条本次打开事件 · " +
    (navigator.onLine ? "在线" : "离线") + " · " +
    (globalThis.isSecureContext ? "HTTPS 安全上下文" : "非安全上下文") +
    " · Fetch credentials " + directCredentialsMode +
    " · Cookie " + (navigator.cookieEnabled ? "已启用" : "已禁用") +
    " · IndexedDB " + (typeof indexedDB !== "undefined" ? "可用" : "不可用") +
    " · WASM " + (typeof WebAssembly === "object" ? "可用" : "不可用") +
    " · EME " + (typeof navigator.requestMediaKeySystemAccess === "function" ? "可用" : "不可用");
  const assessment = directDiagnosticAssessment();
  const assessmentNode = $("#direct-debug-assessment");
  if (assessmentNode) assessmentNode.textContent =
    assessment.headline + "\n" + assessment.detail + "\n建议：" + assessment.recommendation +
    "\n本次运行统计：" + JSON.stringify(assessment.counts);
  if (output) {
    output.textContent = directDebugEvents.map((item) =>
      item.time + " " + (item.seq ? "#" + item.seq : "") +
      (Number.isFinite(item.elapsedMs) ? " +" + item.elapsedMs + "ms" : "") +
      " [" + String(item.level || "debug").toUpperCase() + "] " +
      item.event + " " + JSON.stringify(item.detail || {})
    ).join("\n") || "等待自动初始化与推荐请求事件…";
    output.scrollTop = output.scrollHeight;
  }
}

function directDebugBundle() {
  return {
    app: "贝小果 Next", version: DIRECT_APP_VERSION, connectionMode: "full-direct", credentialsMode: directCredentialsMode,
    capturedAt: new Date().toISOString(),
    page: { origin: location.origin, path: location.pathname, visibilityState: document.visibilityState, referrerPolicy: document.referrerPolicy || "" },
    capabilities: directCapabilities(), assessment: directDiagnosticAssessment(),
    eventCount: directDebugEvents.length, currentRunEventCount: currentRunEvents().length, events: directDebugEvents
  };
}

async function copyDirectDebugBundle() {
  const text = JSON.stringify(directDebugBundle(), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    showStatus("全直连 DEBUG 诊断包已复制到剪贴板。", "success");
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    try {
      if (document.execCommand("copy")) showStatus("全直连 DEBUG 诊断包已复制到剪贴板。", "success");
      else showStatus("复制失败；请打开 DEBUG 并手动复制日志。", "error");
    } catch { showStatus("复制失败；请打开 DEBUG 并手动复制日志。", "error"); }
    field.remove();
  }
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function safeURL(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function showStatus(message, type = "info") {
  statusNode.textContent = message;
  statusNode.dataset.kind = type;
}

async function getSDK() {
  if (!apiPromise) {
    showStatus("正在初始化浏览器本地 SDK…");
    debugWrite("info", "sdk.runtime.initialize", { version: DIRECT_APP_VERSION, connectionMode: "full-direct", credentialsMode: directCredentialsMode });
    apiPromise = createOpenHongguoClient({
      transportOptions: { credentialsMode: directCredentialsMode },
      onEvent: (event) => debugWrite(event.level || "debug", event.event || "transport.event", event.detail || {})
    });
  }
  try {
    const api = await apiPromise;
    debugWrite("info", "sdk.runtime.ready", { capabilities: directCapabilities() });
    showStatus("全直连 SDK 已就绪；下方内容请求会由当前浏览器直接访问上游。", "success");
    return api;
  } catch (error) {
    apiPromise = null;
    debugWrite("error", "sdk.runtime.failed", { message: error.message || String(error), stack: String(error.stack || "").split("\n").slice(0, 6).join(" | ") });
    showStatus(error.message || "SDK 初始化失败。", "error");
    throw error;
  }
}

async function callSDK(method, args) {
  const api = await getSDK();
  showStatus("正在读取内容…");
  const startedAt = Date.now();
  debugWrite("info", "sdk.call.start", { method, argumentCount: (args || []).length });
  try {
    const result = await api.call(method, args || []);
    debugWrite("info", "sdk.call.success", {
      method, durationMs: Date.now() - startedAt,
      resultType: Array.isArray(result) ? "array" : typeof result,
      itemCount: result && Array.isArray(result.items) ? result.items.length : undefined
    });
    return result;
  } catch (error) {
    debugWrite("error", "sdk.call.failed", {
      method, durationMs: Date.now() - startedAt,
      message: error.message || String(error),
      stack: String(error.stack || "").split("\n").slice(0, 6).join(" | ")
    });
    showStatus(error.message || "读取失败。", "error");
    throw error;
  }
}

function seriesCard(item) {
  const cover = safeURL(item.cover_url);
  const favorite = isFavorite(item.id);
  return '<article class="series-card" data-series-card="' + escapeHtml(item.id) + '">' +
    '<button class="cover-button" type="button" data-open-series="' + escapeHtml(item.id) + '" aria-label="打开 ' + escapeHtml(item.title) + '">' +
    (cover ? '<img loading="lazy" src="' + escapeHtml(cover) + '" alt="">' : '<span class="cover-placeholder">果</span>') +
    '</button><div class="series-copy"><button class="series-title" type="button" data-open-series="' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + '</button>' +
    '<p>' + escapeHtml(item.description || "短剧") + '</p><div class="card-bottom"><span class="muted">' +
    escapeHtml(item.episode_count ? item.episode_count + " 集" : "短剧") + '</span>' +
    '<button class="icon-action" type="button" data-favorite="' + escapeHtml(item.id) + '">' + (favorite ? "♥ 已收藏" : "＋ 收藏") + '</button></div></div></article>';
}

function renderSeries(items, host = cardHost) {
  if (!Array.isArray(items) || items.length === 0) {
    host.innerHTML = '<div class="empty-state">暂时没有可显示的内容。</div>';
    return;
  }
  host.innerHTML = '<div class="series-grid">' + items.map(seriesCard).join("") + '</div>';
}

function itemFromSeries(series) {
  return {
    id: String(series.id || ""),
    title: String(series.title || ""),
    description: String(series.description || ""),
    cover_url: String(series.cover_url || ""),
    episode_count: Number(series.episode_count || 0),
  };
}

function showView(name) {
  currentView = name;
  document.querySelectorAll("[data-view]").forEach((node) => {
    node.classList.toggle("active", node.dataset.view === name);
    node.setAttribute("aria-current", node.dataset.view === name ? "page" : "false");
  });
  $("#discover-view").hidden = name !== "discover";
  $("#search-view").hidden = name !== "search";
  $("#library-view").hidden = name !== "library";
  detailHost.hidden = true;
  videoHost.hidden = true;
  if (name === "library") renderShelf();
}

function refreshCount() {
  $("#favorite-count").textContent = String(listFavorites().length);
}

async function loadDiscover(options = {}) {
  const trigger = options.trigger || "manual";
  if (directLoadInFlight) {
    debugWrite("warn", "discover.load.skipped", { trigger, reason: "another-discover-request-is-running" });
    return;
  }
  directLoadInFlight = true;
  const attempt = ++directLoadAttemptCount;
  const startedAt = performance.now();
  const button = $("#load-discover");
  showView("discover");
  cardHost.innerHTML = '<div class="loading">正在自动连接红果上游并加载推荐…</div>';
  if (button) { button.disabled = true; button.textContent = trigger === "automatic" ? "自动连接中…" : "正在重新加载…"; }
  debugWrite("info", trigger === "automatic" ? "discover.autoload.start" : "discover.load.start", {
    trigger, attempt, method: "discover", automatic: trigger === "automatic", online: navigator.onLine
  });
  try {
    const page = await callSDK("discover", [{}]);
    const items = page && Array.isArray(page.items) ? page.items : [];
    renderSeries(items);
    const durationMs = Math.round(performance.now() - startedAt);
    debugWrite("info", "discover.load.success", { trigger, attempt, durationMs, itemCount: items.length, hasMore: !!(page && page.has_more) });
    showStatus("推荐已加载。收藏与播放记录只保存在本机浏览器。", "success");
  } catch (error) {
    const durationMs = Math.round(performance.now() - startedAt);
    const message = String(error && error.message || error || "未知错误");
    debugWrite("error", "discover.load.failed", { trigger, attempt, durationMs, message, online: navigator.onLine });
    cardHost.innerHTML = '<div class="empty-state"><strong>全直连推荐加载失败</strong><p>' + escapeHtml(message) +
      '</p><p>详细请求阶段、目标主机、耗时及浏览器错误已保存到 DEBUG。无需再次手动加载才能生成日志。</p></div>';
    showStatus("全直连自动加载失败。打开 DEBUG 查看失败阶段并复制诊断包；如需复测，点击“重新加载推荐”。", "error");
  } finally {
    directLoadInFlight = false;
    if (button) { button.disabled = false; button.textContent = "重新加载推荐 ↻"; }
    debugWrite("debug", "discover.load.finish", { trigger, attempt, durationMs: Math.round(performance.now() - startedAt), inFlight: false });
  }
}

async function searchSeries(query) {
  const q = String(query || "").trim();
  if (!q) {
    showStatus("先输入短剧名称或关键词。", "error");
    return;
  }
  showView("search");
  $("#search-results").innerHTML = '<div class="loading">正在搜索「' + escapeHtml(q) + '」…</div>';
  try {
    const page = await callSDK("search", [q, { pageSize: 20 }]);
    renderSeries(page.items || [], $("#search-results"));
    showStatus("搜索完成。", "success");
  } catch {
    $("#search-results").innerHTML = '<div class="empty-state">搜索未完成。可能是上游接口暂不可读、网络失败或匿名请求被限制。</div>';
  }
}

async function openSeries(id) {
  if (!id) return;
  detailHost.hidden = false;
  videoHost.hidden = true;
  detailHost.innerHTML = '<div class="loading">正在加载短剧详情和分集…</div>';
  try {
    const detail = await callSDK("getSeries", [String(id)]);
    const page = await callSDK("listEpisodes", [String(id), {}]);
    activeSeries = itemFromSeries(detail);
    const cover = safeURL(detail.cover_url);
    const episodes = Array.isArray(page.items) ? page.items : [];
    detailHost.innerHTML =
      '<div class="detail-heading">' +
      (cover ? '<img src="' + escapeHtml(cover) + '" alt="" class="detail-cover">' : '<div class="detail-cover cover-placeholder">果</div>') +
      '<div class="detail-copy"><p class="eyebrow">短剧详情</p><h2>' + escapeHtml(detail.title) + '</h2>' +
      '<p>' + escapeHtml(detail.description || "") + '</p><p class="muted">' + escapeHtml(detail.episode_count || episodes.length) + ' 集</p>' +
      '<button class="primary-button" type="button" data-favorite="' + escapeHtml(detail.id) + '">' +
      (isFavorite(detail.id) ? "♥ 已收藏" : "＋ 加入收藏") + '</button></div></div>' +
      '<div class="episode-heading"><h3>分集</h3><span class="muted">' + episodes.length + ' 集</span></div>' +
      '<div class="episode-list">' + episodes.map((episode) =>
        '<button type="button" class="episode-row" data-play-episode="' + escapeHtml(episode.id) + '" ' +
        (!episode.playable ? 'data-unplayable="true" ' : '') + '><span class="episode-number">' +
        escapeHtml(episode.number || "·") + '</span><span class="episode-name">' +
        escapeHtml(episode.title || ("第 " + (episode.number || "") + " 集")) +
        '</span><span class="episode-arrow">' + (episode.playable ? "播放 ›" : "暂不可播") + '</span></button>'
      ).join("") + '</div>';
    detailHost.hidden = false;
    detailHost.scrollIntoView({ behavior: "smooth", block: "start" });
    showStatus("详情已加载。选择一集后才会请求播放模型。", "success");
  } catch {
    detailHost.innerHTML = '<div class="empty-state">详情或分集读取失败，暂时无法继续。</div>';
  }
}

function chooseStream(streams) {
  const candidates = (Array.isArray(streams) ? streams : []).filter((stream) => safeURL(stream.url));
  const height = (stream) => Number(stream.height || String(stream.definition || "").match(/^\d+/)?.[0] || 0);
  candidates.sort((a, b) => height(b) - height(a));
  return candidates[0] || null;
}

async function stopCurrentPlayback() {
  if (activeStreamCleanup) {
    try { await activeStreamCleanup(); } catch {}
  }
  activeStreamCleanup = null;
  const video = $("#video-element");
  if (video) {
    video.removeAttribute("src");
    video.load();
  }
}

async function playEpisode(episodeId) {
  if (!activeSeries) {
    showStatus("请先打开一部短剧。", "error");
    return;
  }
  const selectedButton = document.querySelector('[data-play-episode="' + CSS.escape(String(episodeId)) + '"]');
  const episode = selectedButton ? {
    id: String(episodeId),
    number: Number(selectedButton.querySelector(".episode-number")?.textContent || 0),
    title: selectedButton.querySelector(".episode-name")?.textContent || "",
  } : { id: String(episodeId), number: 0, title: "" };
  videoHost.hidden = false;
  videoHost.innerHTML = '<div class="loading">正在解析播放模型…</div>';
  try {
    const result = await callSDK("resolvePlayback", [String(episodeId)]);
    const playback = result && result.playback;
    const stream = chooseStream(playback && playback.streams);
    if (!playback || !stream) throw new Error("播放模型没有可用媒体地址。");
    await stopCurrentPlayback();
    videoHost.innerHTML = '<div class="player-title"><div><p class="eyebrow">正在播放</p><h2>' +
      escapeHtml(activeSeries.title) + '</h2><p>' + escapeHtml(episode.title || ("第 " + episode.number + " 集")) +
      '</p></div><button type="button" class="icon-action" id="close-player">关闭</button></div>' +
      '<video id="video-element" controls playsinline preload="metadata"></video>' +
      '<div id="player-message" class="player-message">正在连接媒体源…</div>' +
      '<div class="stream-meta">' + escapeHtml(stream.definition || stream.quality || "默认画质") + ' · ' +
      escapeHtml(stream.codec || "视频") + (playback.protected ? " · CENC 加密" : "") + '</div>';
    const video = $("#video-element");
    for (const eventName of ["loadstart", "loadedmetadata", "loadeddata", "canplay", "playing", "waiting", "stalled", "suspend", "emptied", "ended", "error"]) {
      video.addEventListener(eventName, () => {
        const level = ["waiting", "stalled", "error"].includes(eventName) ? "warn" : "info";
        debugWrite(level, "player.media." + eventName, mediaDiagnostics(video));
      });
    }
    video.addEventListener("encrypted", (event) => {
      debugWrite("info", "player.media.encrypted", {
        initDataType: event.initDataType || "", initDataBytes: event.initData ? event.initData.byteLength : 0,
        ...mediaDiagnostics(video)
      });
    });
    video.addEventListener("bxg-playback-error", (event) => {
      debugWrite("error", "player.media.protected-error", { message: String(event.detail || "unknown"), ...mediaDiagnostics(video) });
      const message = $("#player-message");
      if (message) message.textContent = "受保护视频初始化失败：" + String(event.detail || "未知错误");
    });
    if (playback.protected) {
      if (!result.contentKey || !result.contentKey.key) throw new Error("这集受保护，但 SDK 未能取得可用内容密钥。");
      activeStreamCleanup = await startClearKeyPlayback(video, { stream, keyHex: result.contentKey.key });
      $("#player-message").textContent = "已向浏览器交付媒体；正在尝试本地 ClearKey 解密与播放。";
    } else {
      activeStreamCleanup = await startDirectPlayback(video, stream);
      $("#player-message").textContent = "媒体直连已开始；播放进度取决于当前浏览器与编码支持。";
    }
    recordHistory(activeSeries, episode);
    refreshCount();
    showStatus("播放流程已启动。实际解码结果以视频画面和播放状态为准。", "success");
  } catch (error) {
    videoHost.innerHTML = '<div class="empty-state"><strong>暂时无法播放</strong><p>' +
      escapeHtml(error.message || "播放流程失败。") + '</p><p class="muted">浏览器跨域、媒体编码、匿名接口限制和 CENC 支持需要分别判断。</p></div>';
    showStatus(error.message || "播放失败。", "error");
  }
}

function renderShelf() {
  const favorites = listFavorites();
  const history = listHistory();
  shelfHost.innerHTML =
    '<div class="shelf-section"><div class="shelf-section-head"><h2>我的收藏</h2><span>' + favorites.length + ' 部</span></div>' +
    (favorites.length ? '<div class="series-grid">' + favorites.map(seriesCard).join("") + '</div>' : '<p class="muted">收藏会保存在当前浏览器。</p>') +
    '</div><div class="shelf-section"><div class="shelf-section-head"><h2>最近播放</h2><button type="button" class="text-button" id="clear-history">清空记录</button></div>' +
    (history.length ? '<div class="history-list">' + history.map((item) =>
      '<button type="button" class="history-row" data-open-series="' + escapeHtml(item.series_id) + '">' +
      (safeURL(item.cover_url) ? '<img src="' + escapeHtml(safeURL(item.cover_url)) + '" alt="">' : '<span class="history-placeholder">果</span>') +
      '<span><strong>' + escapeHtml(item.title) + '</strong><small>' +
      escapeHtml(item.episode_title || ("第 " + item.episode_number + " 集")) +
      '</small></span><span class="episode-arrow">继续 ›</span></button>'
    ).join("") + '</div>' : '<p class="muted">开始播放后，这里会记录最近观看的分集。</p>') +
    '</div><p class="local-note">收藏、历史与匿名设备状态均保存在本机浏览器；本站没有账户登录或自建用户数据库。清除浏览器网站数据会删除这些本地内容。</p>';
  const clear = $("#clear-history");
  if (clear) clear.addEventListener("click", () => { clearHistory(); renderShelf(); });
}

$("#direct-debug-button").addEventListener("click", () => {
  const dialog = $("#direct-debug-dialog");
  renderDirectDebug();
  if (!dialog.open) dialog.showModal();
});
$("#direct-debug-close").addEventListener("click", () => $("#direct-debug-dialog").close());
$("#direct-debug-refresh").addEventListener("click", renderDirectDebug);
$("#direct-debug-copy").addEventListener("click", () => { void copyDirectDebugBundle(); });
$("#direct-debug-reset-identity").addEventListener("click", async () => {
  const button = $("#direct-debug-reset-identity");
  if (!window.confirm(
    "更换当前浏览器的匿名设备？只影响当前浏览器 IndexedDB 中保存的 SDK 身份；其他浏览器会话不受影响。不会清除收藏、观看历史或播放进度。注册失败时 SDK 会尝试恢复原身份。"
  )) return;
  button.disabled = true;
  debugWrite("info", "anonymous.identity.reset.manual.started", {
    scope: "current-browser-indexeddb",
    automaticRotation: false
  });
  try {
    await callSDK("resetDevice", []);
    debugWrite("info", "anonymous.identity.reset.manual.succeeded", {
      scope: "current-browser-indexeddb"
    });
    showStatus("当前浏览器匿名身份已更换成功；下一次 API 请求将使用新身份。", "success");
  } catch (error) {
    debugWrite("error", "anonymous.identity.reset.manual.failed", {
      scope: "current-browser-indexeddb",
      message: error.message || String(error)
    });
    showStatus(error.message || "匿名身份更换失败；SDK 已尝试恢复原身份。", "error");
  } finally {
    button.disabled = false;
    renderDirectDebug();
  }
});
$("#direct-debug-clear").addEventListener("click", () => {
  directDebugEvents = [];
  try { sessionStorage.removeItem(DIRECT_DEBUG_KEY); } catch {}
  debugWrite("info", "debug.cleared", { note: "已清空当前标签页的浏览器直连事件。" });
});
$("#direct-mode-select").value = "full-direct";
$("#direct-credentials-select").value = directCredentialsMode;
$("#direct-credentials-apply").addEventListener("click", () => {
  if (directLoadInFlight) {
    showStatus("当前推荐请求尚未结束，请等本次结果出来后再切换凭据模式。", "error");
    return;
  }
  const next = $("#direct-credentials-select").value === "omit" ? "omit" : "include";
  const previous = directCredentialsMode;
  directCredentialsMode = next;
  try { sessionStorage.setItem(DIRECT_CREDENTIALS_STORAGE_KEY, next); } catch {}
  apiPromise = null;
  void stopCurrentPlayback();
  debugWrite("warn", "transport.credentials-mode.changed", {
    previous, credentialsMode: next,
    note: next === "omit"
      ? "本次重试不发送或接收跨域 Cookie；协议可能因此缺少上游 Cookie 状态。"
      : "本次重试允许浏览器按 CORS 凭据规则发送/接收跨域 Cookie。"
  });
  showStatus("已切换 Fetch 凭据模式，正在重新初始化 SDK 并重试推荐…", "info");
  void loadDiscover({ trigger: "credentials-mode-change" });
});
$("#direct-mode-apply").addEventListener("click", () => {
  if ($("#direct-mode-select").value === "edge-hybrid") {
    debugWrite("info", "connection.mode.switch", { from: "full-direct", to: "edge-hybrid" });
    location.href = "/";
  } else {
    debugWrite("info", "connection.mode.refresh", { mode: "full-direct" });
    location.reload();
  }
});
window.addEventListener("online", () => debugWrite("info", "browser.online", { online: true }));
window.addEventListener("offline", () => debugWrite("warn", "browser.online", { online: false }));
document.addEventListener("visibilitychange", () => debugWrite("debug", "page.visibilitychange", { visibilityState: document.visibilityState }));
window.addEventListener("pageshow", (event) => debugWrite("debug", "page.show", { persisted: !!event.persisted, visibilityState: document.visibilityState }));
window.addEventListener("pagehide", (event) => debugWrite("debug", "page.hide", { persisted: !!event.persisted, visibilityState: document.visibilityState }));
document.addEventListener("securitypolicyviolation", (event) => {
  let blockedTarget = String(event.blockedURI || "");
  try { const url = new URL(blockedTarget, location.href); blockedTarget = url.origin + url.pathname; }
  catch { if (blockedTarget.length > 80) blockedTarget = blockedTarget.slice(0, 80); }
  let sourceFile = "";
  try { sourceFile = event.sourceFile ? new URL(event.sourceFile, location.href).pathname : ""; } catch {}
  debugWrite("error", "browser.securitypolicyviolation", {
    violatedDirective: event.violatedDirective || "", effectiveDirective: event.effectiveDirective || "",
    blockedTarget, disposition: event.disposition || "", sourceFile, lineNumber: event.lineNumber || 0
  });
});
const browserNetworkConnection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
if (browserNetworkConnection && typeof browserNetworkConnection.addEventListener === "function") {
  browserNetworkConnection.addEventListener("change", () => debugWrite("debug", "browser.network.change", {
    effectiveType: browserNetworkConnection.effectiveType || "",
    downlinkMbps: Number.isFinite(browserNetworkConnection.downlink) ? browserNetworkConnection.downlink : null,
    rttMs: Number.isFinite(browserNetworkConnection.rtt) ? browserNetworkConnection.rtt : null,
    saveData: !!browserNetworkConnection.saveData
  }));
}
window.addEventListener("error", (event) => {
  let source = "";
  try { source = event.filename ? new URL(event.filename, location.href).pathname : ""; } catch {}
  debugWrite("error", "window.error", {
    message: event.message || "Unknown script error", errorName: event.error && event.error.name || "",
    stack: String(event.error && event.error.stack || "").split("\n").slice(0, 6).join(" | "),
    source, line: event.lineno || 0, column: event.colno || 0
  });
});
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  debugWrite("error", "window.unhandledrejection", {
    message: reason && reason.message ? reason.message : String(reason),
    stack: String(reason && reason.stack || "").split("\n").slice(0, 6).join(" | ")
  });
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
$("#load-discover").addEventListener("click", () => { void loadDiscover({ trigger: "manual" }); });
$("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void searchSeries($("#search-input").value);
});

document.addEventListener("click", (event) => {
  const favoriteButton = event.target.closest("[data-favorite]");
  if (favoriteButton) {
    const id = favoriteButton.dataset.favorite;
    const card = favoriteButton.closest("[data-series-card]");
    let item = activeSeries && String(activeSeries.id) === String(id) ? activeSeries : null;
    if (!item && card) {
      const title = card.querySelector(".series-title")?.textContent || "";
      const image = card.querySelector("img");
      const subtitle = card.querySelector(".series-copy p")?.textContent || "";
      const countText = card.querySelector(".card-bottom .muted")?.textContent || "";
      item = { id, title, cover_url: image ? image.src : "", description: subtitle, episode_count: Number(countText.match(/\d+/)?.[0] || 0) };
    }
    if (item) {
      toggleFavorite(item);
      refreshCount();
      favoriteButton.textContent = isFavorite(id) ? "♥ 已收藏" : "＋ 收藏";
      if (currentView === "library") renderShelf();
    }
    return;
  }
  const opener = event.target.closest("[data-open-series]");
  if (opener) { void openSeries(opener.dataset.openSeries); return; }
  const play = event.target.closest("[data-play-episode]");
  if (play) {
    if (play.dataset.unplayable) { showStatus("该分集被上游标记为暂不可播。", "error"); return; }
    void playEpisode(play.dataset.playEpisode);
    return;
  }
  if (event.target.closest("#close-player")) {
    void stopCurrentPlayback();
    videoHost.hidden = true;
  }
});

refreshCount();
showView("discover");
renderSeries([]);
debugWrite("info", "app.start", {
  version: DIRECT_APP_VERSION, connectionMode: "full-direct",
  page: location.pathname, pageRunId: DIRECT_PAGE_RUN_ID, capabilities: directCapabilities()
});
debugWrite("info", "app.autoload.scheduled", {
  trigger: "automatic", method: "discover", delayMs: 0,
  note: "页面进入后自动尝试一次；失败不盲目循环重试，仍可从页面按钮手动重试。"
});
queueMicrotask(() => { void loadDiscover({ trigger: "automatic" }); });
