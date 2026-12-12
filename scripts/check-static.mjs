import { readFile, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const required = [
  "public/index.html", "public/assets/app.js", "public/assets/app.css",
  "public/direct.html", "public/assets/direct-app.js", "public/assets/direct-client.css",
  "public/assets/openhongguo-runtime.js", "public/assets/local-data.js", "public/assets/clear-key.js",
  "functions/playback-mode.js", "tests/playback-mode.test.mjs", "tests/clear-key.test.mjs",
  "public/assets/openhongguo.wasm", "public/assets/wasm_exec.js", "public/assets/cenc-range.wasm", "assets/route-b.js", "public/assets/route-b.js", "tests/route-b.test.mjs", "assets/wasm-runtime-lifecycle.js", "public/assets/wasm-runtime-lifecycle.js", "tests/wasm-runtime-lifecycle.test.mjs",
  "assets/app.js", "assets/client.css", "assets/openhongguo-runtime.js", "assets/local-data.js", "assets/clear-key.js",
  "scripts/build-direct-client.mjs", "scripts/smoke-openhongguo-wasm.mjs",
  "cmd/openhongguo-wasm/main.go", "cmd/openhongguo-wasm/main_stub.go",
  "public/assets/icon-192.png", "public/assets/icon-512.png",
  "public/manifest.webmanifest", "public/_routes.json", "public/_headers", "functions/api/v1/[[path]].js", "functions/playback-prefetch-options.js", "tests/playback-prefetch-options.test.mjs", "functions/media-source-diagnostic.js", "assets/cenc-probe.js", "public/assets/cenc-probe.js", "tests/cenc-probe.test.mjs", "functions/image-proxy-options.js", "functions/openhongguo-runtime.js", "scripts/patch-openhongguo.mjs", "scripts/build-openhongguo.mjs", "scripts/copy-heic-to.mjs", "scripts/test-image-client-fallback.mjs", "public/assets/vendor/heic-to.js", "public/assets/vendor/heic-to-LICENSE.txt", "wrangler.jsonc", "wrangler.worker.jsonc", "worker.js", "scripts/smoke-worker-runtime.mjs", "scripts/test-media-session.mjs", "scripts/test-cenc-wasm-equivalence.mjs", "scripts/test-media-source-diagnostic.mjs", "scripts/test-image-proxy.mjs", "functions/cenc-runtime.js", "functions/media-session.js", "edge-cenc/go.mod", "edge-cenc/cenc/layout.go", "edge-cenc/cenc/layout_test.go", "edge-cenc/cenc/fmp4.go", "edge-cenc/cenc/fmp4_test.go", "edge-cenc/wasm/main.go", "VERSION"
];
required.push("functions/cenc-context-registry.js","functions/decrypted-media-stream.js","tests/cenc-context-registry.test.mjs","tests/decrypted-media-stream.test.mjs");
for (const file of required) await access(file);
const version = (await readFile("VERSION", "utf8")).trim();

const html = await readFile("public/index.html", "utf8");
const js = await readFile("public/assets/app.js", "utf8");
const styles = await readFile("public/assets/app.css", "utf8");
for (const file of ["public/assets/app.js", "assets/route-b.js", "assets/clear-key.js"]) {
  const syntax = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (syntax.status !== 0) {
    throw new Error("JavaScript syntax check failed for " + file + ": " + (syntax.stderr || syntax.stdout || "unknown syntax error"));
  }
}
if (js.includes("按需 Range 解密尚未迁移到边缘函数") || js.includes("受保护的 CENC 流暂不可播放")) throw new Error("播放器仍包含过时的 CENC 未迁移／不可播放提示。");
const referrerMeta = '<meta name="referrer" content="no-referrer">';
const staticHeaders = await readFile("public/_headers", "utf8");
if (!html.includes(referrerMeta) || html.indexOf(referrerMeta) > html.indexOf('<link rel="stylesheet"') ||
    !staticHeaders.includes("Referrer-Policy: no-referrer") ||
    !/^\/\r?\n[ \t]+Cache-Control: no-cache/m.test(staticHeaders) ||
    !/^\/direct\.html\r?\n[ \t]+Cache-Control: no-cache/m.test(staticHeaders) ||
    staticHeaders.includes("Referrer-Policy: strict-origin-when-cross-origin")) {
  throw new Error("Route A must suppress Referer at both the document and static response-header layers.");
}
if (!js.includes("当前后端返回了受保护标记，但没有返回媒体地址")) throw new Error("播放器必须为缺少边缘媒体地址的旧后端提供明确部署诊断。");
if (!js.includes("player.media.error") || !js.includes("player.media.stalled") || !js.includes("mediaElementDiagnostics(video)")) throw new Error("Browser media-state diagnostics are missing.");
if (!js.includes("PLAYBACK_SETTINGS_STORAGE_KEY") || !js.includes("normalizePlaybackSettings") ||
    !js.includes("settings.edgePrefetchCount") || !js.includes("playbackSettings.browserPreloadCount") ||
    !html.includes('id="playback-settings-open"') || !html.includes('id="playback-settings-dialog"') ||
    !html.includes('id="playback-settings-edge-count"') || !html.includes('id="playback-settings-media-warm"') ||
    !html.includes('id="playback-settings-browser-count"') ||
    !html.includes('id="playback-settings-media-mode"') ||
    !js.includes('playbackSettings.mediaMode') ||
    !js.includes('playback.cenc.eme-direct.start') ||
    !js.includes('playback.cenc.eme-direct.configured') ||
    !js.includes('playback.cenc.eme-direct.media-open-failed') ||
    !js.includes('playback.cenc.eme-direct.cors-probe')) {
  throw new Error("Playback settings UI must be persisted and wired to runtime prefetch/preload behavior.");
}
const worker = await readFile("functions/api/v1/[[path]].js", "utf8");
const playbackMode = await readFile("functions/playback-mode.js", "utf8");
const clearKey = await readFile("assets/clear-key.js", "utf8");
const publicClearKey = await readFile("public/assets/clear-key.js", "utf8");
const cencProbe = await readFile("assets/cenc-probe.js", "utf8");
const publicCencProbe = await readFile("public/assets/cenc-probe.js", "utf8");
const routeBSource = await readFile("assets/route-b.js", "utf8");
const publicRouteB = await readFile("public/assets/route-b.js", "utf8");
const directAppSource = await readFile("assets/app.js", "utf8");
const publicDirectApp = await readFile("public/assets/direct-app.js", "utf8");
const directRuntimeSource = await readFile("assets/openhongguo-runtime.js", "utf8");
const publicDirectRuntime = await readFile("public/assets/openhongguo-runtime.js", "utf8");
const lifecycleSource = await readFile("assets/wasm-runtime-lifecycle.js", "utf8");
const publicLifecycle = await readFile("public/assets/wasm-runtime-lifecycle.js", "utf8");
const directBuildScript = await readFile("scripts/build-direct-client.mjs", "utf8");
const releaseWorkflow = await readFile(".github/workflows/release.yml", "utf8");
const cencRuntimeLifecycleSource = await readFile("functions/cenc-runtime.js", "utf8");
if (!worker.includes("context.waitUntil(runWarm().catch(() => {}))") ||
    !worker.includes("runtimeName, 1") ||
    !releaseWorkflow.split(/\r?\n/).some((line) => line.trim() === "workflow_dispatch:") ||
    (releaseWorkflow.split(/\r?\n/).some((line) => line.trim() === "push:") &&
      !releaseWorkflow.includes("contains(github.event.head_commit.message, 'release: prepare v0.1.64 final')"))) {
  throw new Error("Protected-media warming must be backgrounded with concurrency 1; push releases require the explicit v0.1.64 marker.");
}
const rootGoMod = await readFile("go.mod", "utf8");
if (routeBSource !== publicRouteB ||
    directAppSource !== publicDirectApp ||
    directRuntimeSource !== publicDirectRuntime ||
    !directAppSource.includes('openhongguo-runtime.js?v=' + version) ||
    !directAppSource.includes('local-data.js?v=' + version) ||
    !directAppSource.includes('clear-key.js?v=' + version) ||
    !directRuntimeSource.includes('const RUNTIME_ASSET_VERSION = "' + version + '"') ||
    !directRuntimeSource.includes('wasm_exec.js?v=" + RUNTIME_ASSET_VERSION') ||
    !directRuntimeSource.includes('openhongguo.wasm?v=" + RUNTIME_ASSET_VERSION') ||
    !routeBSource.includes("findNextRouteBGopIndex") ||
    !routeBSource.includes("getRouteBGopAppendDisposition") ||
    !routeBSource.includes("mse-gop-buffer-no-progress") ||
    !routeBSource.includes("videoSourceBufferRanges") ||
    !routeBSource.includes("formatBufferedRanges") ||
    !routeBSource.includes("videoBuffered: formatBufferedRanges(videoBuffer)") ||
    !routeBSource.includes("audioBuffered: formatBufferedRanges(audioBuffer)") ||
    !routeBSource.includes("generation: expectedGeneration") ||
    routeBSource.includes("state.touchedBuffers.push(cached)") ||
    !routeBSource.includes("bufferedRangeCovers") ||
    !routeBSource.includes("routeBFetchers = new Map()") ||
    !routeBSource.includes("expiresAtMs") ||
    lifecycleSource !== publicLifecycle ||
    !routeBSource.includes("cenc-probe.js?v=" + version) ||
    !routeBSource.includes("/assets/wasm_exec.js?v=" + version) ||
    !routeBSource.includes("/assets/cenc-range.wasm?v=" + version) ||
    routeBSource.includes("v=0.1.46") ||
    !routeBSource.includes("wasm-runtime-lifecycle.js") ||
    !cencRuntimeLifecycleSource.includes("../assets/wasm-runtime-lifecycle.js") ||
    !directBuildScript.includes('["assets/cenc-probe.js", "public/assets/cenc-probe.js"]') ||
    !directBuildScript.includes('["assets/wasm-runtime-lifecycle.js", "public/assets/wasm-runtime-lifecycle.js"]') ||
    !routeBSource.includes("maxRangeBytes: 4 * 1024 * 1024") ||
    !routeBSource.includes("maxSingleRange: 2 * 1024 * 1024") ||
    !routeBSource.includes("maxMediaWindows: 4") ||
    !routeBSource.includes("maxSessionRequests: 8192") ||
    !routeBSource.includes("maxSessionRangeBytes: 512 * 1024 * 1024") ||
    !routeBSource.includes("export async function runRouteBContinuous") ||
    !routeBSource.includes("export function availableMediaSourceConstructor()") ||
    !routeBSource.includes('listen(video, "seeking", onSeeking)') ||
    !routeBSource.includes('listen(video, "seeked", onTick)') ||
    !routeBSource.includes('listen(video, "timeupdate", onTick)') ||
    !routeBSource.includes("ROUTE_B_LIMITS.backBufferSeconds") ||
    !routeBSource.includes("ROUTE_B_LIMITS.bufferAheadSeconds") ||
    !routeBSource.includes("state.api.touch") ||
    !routeBSource.includes("state.abortControllers.add(controller)") ||
    !routeBSource.includes("await pumpPromise") ||
    !routeBSource.includes("playbackProven: false") ||
    !html.includes('id="debug-route-b-preflight"') ||
    !js.includes("playback.cenc.route-b.preflight.start") ||
    !js.includes("playback.cenc.route-b.preflight.result") ||
    !js.includes("function currentRouteBDiagnosticContext()") ||
    !js.includes("routeBStartupAbortController") ||
    !js.includes("previousRouteBStartupPromise") ||
    !js.includes("startupController.signal") ||
    !/if\(requestID!==playback\.requestId\)return;\r?\n\s*const startupController=new AbortController\(\);/.test(js) ||
    js.includes("if (!context || !context.protected)") ||
    !js.includes("playback.cenc.route-b.preflight.clicked") ||
    !js.includes("playback.cenc.route-b.b1.clicked") ||
    !js.includes("safeRouteBErrorMessage(error)") ||
    !worker.includes('const VERSION = "' + version + '"') ||
    cencProbe !== publicCencProbe ||
    !cencProbe.includes("parseIsoBmffInitializationMetadata") ||
    !cencProbe.includes("probeDirectMediaMetadata") ||
    !cencProbe.includes("runClearKeyEmeMatrix") ||
    !cencProbe.includes("audioFirstSampleProtectionState") ||
    !cencProbe.includes("audioEditListFirstMediaTime") ||
    !cencProbe.includes("audioSttsFirstSampleDelta") ||
    !cencProbe.includes("parseRollGroupSummary") ||
    !cencProbe.includes("parseFirstSampleAuxSummary") ||
    !cencProbe.includes("audioRollDistance") ||
    !cencProbe.includes("audioFirstSampleAuxMatchesSaiz")) {
  throw new Error("Bounded CENC metadata/EME diagnostics check failed: " + JSON.stringify({
    routeBMirror:routeBSource===publicRouteB,
    lifecycleMirror:lifecycleSource===publicLifecycle,
    routeProbeVersion:routeBSource.includes("cenc-probe.js?v="+version),
    wasmExecVersion:routeBSource.includes("/assets/wasm_exec.js?v="+version),
    cencWasmVersion:routeBSource.includes("/assets/cenc-range.wasm?v="+version),
    cencRuntimeImport:cencRuntimeLifecycleSource.includes("../assets/wasm-runtime-lifecycle.js"),
    workerVersion:worker.includes('const VERSION = "'+version+'"'),
    cencProbeMirror:cencProbe===publicCencProbe,
    buildCopiesRouteB:directBuildScript.includes('["assets/route-b.js", "public/assets/route-b.js"]'),
    buildCopiesProbe:directBuildScript.includes('["assets/cenc-probe.js", "public/assets/cenc-probe.js"]'),
    buildCopiesLifecycle:directBuildScript.includes('["assets/wasm-runtime-lifecycle.js", "public/assets/wasm-runtime-lifecycle.js"]'),
    rangeCaps:routeBSource.includes("maxRangeBytes: 4 * 1024 * 1024")&&routeBSource.includes("maxSingleRange: 2 * 1024 * 1024"),
    continuous:routeBSource.includes("export async function runRouteBContinuous"),
    wasmTouch:routeBSource.includes("state.api.touch"),
    startupAbort:routeBSource.includes("awaitRouteBOperation"),
    startupGuard:/if\(requestID!==playback\.requestId\)return;\r?\n\s*const startupController=new AbortController\(\);/.test(js),
    routeBPreflight:html.includes('id="debug-route-b-preflight"')&&js.includes("playback.cenc.route-b.preflight.start"),
    cencMetadata:cencProbe.includes("parseIsoBmffInitializationMetadata")&&cencProbe.includes("audioFirstSampleAuxMatchesSaiz")
  }));
}
if (js.includes('.join("\\\\n")') ||
    js.includes('.split("\\\\n")') ||
    !js.includes("playback.edge.prefetch.quality-mismatch") ||
    !js.includes("requestedQuality") ||
    clearKey.includes("video.referrerPolicy") || !clearKey.includes('referrerPolicy:"no-referrer"') || clearKey !== publicClearKey ||
    !clearKey.includes('from "./cenc-probe.js?v=' + version + '"') ||
    !clearKey.includes("buildClearKeyConfiguration") ||
    !clearKey.includes("summarizeCodecSupport") ||
    !clearKey.includes("codecCapabilityBasis") ||
    !clearKey.includes("videoCapabilities") ||
    !clearKey.includes("audioCapabilities") ||
    !clearKey.includes("topLevelBoxes") ||
    !clearKey.includes("codecMarkersSeen") ||
    !worker.includes('codec: selected.codec || ""') ||
    !js.includes('codec:String(info.codec||"")') ||
    !js.includes("playback.cenc.eme-direct.eme-config") ||
    !js.includes("playback.cenc.eme-direct.codec-support") ||
    !js.includes("playback.cenc.eme-direct.metadata-probe") ||
    !js.includes("playback.cenc.eme-direct.eme-probe-case") ||
    !js.includes("playback.cenc.eme-direct.media-open-timeout")) {
  throw new Error("Route A must pass the selected codec, declare EME audio/video capabilities, and expose scalar MP4 diagnostics.");
}
if (!js.includes("function safeDebugDetail") ||
    !js.includes("function isSensitiveDebugKey") ||
    !js.includes("Array.isArray(value)") ||
    !js.includes("Object.entries(detail).slice(0,80)") ||
    !js.includes('clear[_-]?key') ||
    !js.includes("key[_-]?hex") ||
    !js.includes('event.type==="eme-message"') ||
    !js.includes('event.type==="eme-keystatuseschange"') ||
    !js.includes('event.type==="eme-license-updated"') ||
    !js.includes('event.type==="waitingforkey"') ||
    !js.includes('playback.cenc.eme-direct.play-request-rejected') ||
    clearKey.includes('await runStage("initial-play"') ||
    !clearKey.includes('type:"eme-keystatuseschange"') ||
    !clearKey.includes('type:"eme-license-updated"') ||
    !clearKey.includes('waitingforkey') ||
    !worker.includes("function sanitizeDebugDetail") ||
    !worker.includes("Array.isArray(value)") ||
    !worker.includes("clear[_-]?key") ||
    !worker.includes("key[_-]?hex")) {
  throw new Error("ClearKey playback must not await play() before returning cleanup; EME state and secret-safe nested DEBUG must remain observable.");
}
if (!cencProbe.includes("protectedFlag === 1 && iv === 0") ||
     !cencProbe.includes('join(".")') ||
     !cencProbe.includes("videoDefaultKid") ||
     !clearKey.includes("buildKeyIdsInitData") ||
     !clearKey.includes("metadata.hasPssh===false") ||
     !clearKey.includes('requestLicenseForInitData("keyids"')) {
  throw new Error("CENC metadata must expose the default KID and synthesize keyids init data when PSSH is absent.");
}
if (!cencProbe.includes("audioProtectionState") ||
    !cencProbe.includes('audioSampleEntryType: audio ? audio.sampleEntryType || "" : ""') ||
    !clearKey.includes("audioProtectionState:actualAudioProtectionState") ||
    !clearKey.includes("omit-clear-audio-track") ||
    !clearKey.includes("audioTrackCanPlayType")) {
  throw new Error("Route A must identify clear/protected audio tracks and omit known-clear audio from EME capabilities.");
}
if (!cencProbe.includes("audioProtectionState") ||
    !cencProbe.includes('audioSampleEntryType: audio ? audio.sampleEntryType || "" : ""') ||
    !cencProbe.includes("videoAudioDefaultKidMatch") ||
    !cencProbe.includes("audioEncryptionInfoBoxes") ||
    !clearKey.includes("audioProtectionState:actualAudioProtectionState") ||
    !clearKey.includes("omit-clear-audio-track") ||
    !clearKey.includes("audioTrackCanPlayType") ||
    !clearKey.includes("tenc-default-kids") ||
    !clearKey.includes("videoAudioDefaultKidMatch:metadata.videoAudioDefaultKidMatch") ||
    !js.includes("audioProtectionState:r.audioProtectionState") ||
    !js.includes('audioCapabilityPolicy:event.audioCapabilityPolicy') ||
    !js.includes("audioTrackCanPlayType:event.audioTrackCanPlayType") ||
    !js.includes("audioTrackMediaSourceSupport:event.audioTrackMediaSourceSupport") ||
    !js.includes("videoAudioDefaultKidMatch:r.videoAudioDefaultKidMatch") ||
    !js.includes("audioEncryptionInfoBoxes:r.audioEncryptionInfoBoxes") ||
    !js.includes("kidTracks:event.kidTracks")) {
  throw new Error("Route A must expose per-track CENC/KID diagnostics, request all validated protected track KIDs, and preserve those fields in DEBUG.");
}
if (!worker.includes("normalizePlaybackMediaMode") ||
    !worker.includes("buildEmeDirectPlaybackInfo") ||
    !worker.includes("EME_DIRECT_NO_STORE_HEADERS") ||
    !playbackMode.includes("clearKeyHex: key") ||
    !playbackMode.includes('"Cache-Control": "no-store, max-age=0"')) {
  throw new Error("Native EME-direct CENC route must remain explicit and non-cacheable.");
}
if (html.includes('id="route-button"') || html.includes('id="route-dialog"') || html.includes('id="settings-button"') || html.includes('id="settings-dialog"') || html.includes('id="image-probe-button"') || html.includes('id="image-probe-dialog"')) throw new Error("Retired route, deployment tutorial and image probe UI must stay out of homepage.");
if (js.includes("beixiaoguo.cf.alt-routes") || js.includes("/api/v1/route?alt_ip=") || js.includes("/api/v1/debug/image-probe") || js.includes("function openSettings") || js.includes("readSettingsForm") || js.includes('$("#image-probe-button")') || js.includes("openImageProbePanel") || js.includes("copyImageProbeResults")) throw new Error("Retired route, image probe and no-op settings UI must not return.");
if (worker.includes('parts[0] === "route"') || worker.includes('parts[1] === "image-probe"') || worker.includes('parts[0] === "settings"') || worker.includes('parts[0] === "preheat"')) throw new Error("Retired route, probe and no-op settings endpoints must not return.");
if (styles.includes(".route-option") || styles.includes(".image-probe-dialog") || styles.includes(".deployment-guide") || styles.includes(".settings-button")) throw new Error("Retired route, deployment and probe styles must not return.");
if (!html.includes('id="debug-log-button"') || !html.includes('id="debug-dialog"') ||
    !html.includes('id="playback-settings-debug-mode"') ||
    !js.includes("DEBUG_STORAGE_KEY") || !js.includes("DEBUG_ENABLED_STORAGE_KEY") ||
    !js.includes("debugBundle()") || !js.includes("setDebugMode(nextDebugEnabled)")) {
  throw new Error("DEBUG viewer must remain available behind the user-controlled opt-in switch.");
}
if (html.includes('id="debug-connection-mode"') || html.includes('value="full-direct"') || js.includes('window.location.href = "/direct.html"')) {
  throw new Error("The homepage must not surface full-direct as a primary connection choice.");
}
if (!html.includes('<option value="route-b" selected title=') ||
    !html.includes('<option value="edge">') ||
    html.includes('<option value="route-b" disabled') ||
    html.includes('<option value="eme-direct">') ||
    !html.includes('id="debug-route-b-first-gop"') ||
    !html.includes("双轨 MSE") ||
    !js.includes('mediaMode:"route-b"') ||
    !js.includes('PLAYBACK_MODE_DEFAULT_MIGRATION_KEY') ||
    !js.includes('source.mediaMode==="edge"?"edge":fallback.mediaMode') ||
    !js.includes('headers["X-BXG-Debug"]="1"') ||
    !worker.includes('request.headers.get("X-BXG-Debug") === "1"') ||
    !worker.includes('requestTrace.debugEnabled = debugModeEnabled') ||
    !worker.includes('trace.debugEnabled !== true') ||
    !html.includes('id="playback-settings-debug-mode"') ||
    !js.includes("activeRouteBContext") ||
    !js.includes('mediaMode:"eme-direct"') ||
    !js.includes("playback.cenc.route-b.preflight.start") ||
    !js.includes("runRouteBFirstGop") ||
    !js.includes("runRouteBContinuous") ||
    !js.includes("playback.cenc.route-b.continuous.start") ||
    !js.includes("playback.cenc.route-b.continuous.playback-ready") ||
    !routeBSource.includes("findRouteBGopIndex") ||
    !routeBSource.includes("bufferAheadSeconds: 24") ||
    !routeBSource.includes("backBufferSeconds: 45") ||
    !routeBSource.includes('listen(video, "seeking", onSeeking)') ||
    !routeBSource.includes('listen(video, "timeupdate", onTick)') ||
    !routeBSource.includes("state.api.touch")) {
  throw new Error("Route B must wire continuous dual-track MSE, GOP scheduling, seek, bounded buffers and WASM lease keepalive.");
}
const directHtml = await readFile("public/direct.html", "utf8");
const canonicalDirectSource = await readFile("assets/app.js", "utf8");
const directJs = await readFile("public/assets/direct-app.js", "utf8");
const directRuntime = await readFile("public/assets/openhongguo-runtime.js", "utf8");
if (!directHtml.includes('id="direct-debug-dialog"') || !directHtml.includes('id="direct-mode-select"') ||
    !directHtml.includes('href="/"') || !directJs.includes('connectionMode: "full-direct"') ||
    !directJs.includes('window.unhandledrejection') || !directJs.includes('discover.autoload.start') ||
    !directJs.includes('directDiagnosticAssessment()') || !directHtml.includes('id="direct-debug-assessment"') ||
    !directRuntime.includes('"transport.error"') || !directRuntime.includes('"transport.response"') ||
    !directRuntime.includes("preflightLikely") || !directRuntime.includes("requestId") ||
    !directRuntime.includes("sdk.wasm.load.start") || !directRuntime.includes("transport.body.read") ||
    !directRuntime.includes("access-control-allow-origin") ||
    !directRuntime.includes("credentialsMode") || !directRuntime.includes("lastTransportError") ||
    !directHtml.includes('id="direct-credentials-select"') || !directHtml.includes('id="direct-credentials-apply"') ||
    !directJs.includes("transport.credentials-mode.changed") || !directJs.includes("transportOptions: { credentialsMode: directCredentialsMode }")) {
  throw new Error("Full-direct experiment must expose browser transport, CORS and runtime DEBUG evidence.");
}
if (!canonicalDirectSource.includes('const DIRECT_APP_VERSION = "' + version + '";') || !directJs.includes('const DIRECT_APP_VERSION = "' + version + '";')) throw new Error("Canonical and generated full-direct app versions must match VERSION.");
if (!directHtml.includes("/assets/direct-app.js?v=" + version) ||
    !directHtml.includes("/assets/direct-client.css?v=" + version)) {
  throw new Error("Full-direct page cache versions must match VERSION.");
}
if (!(await readFile("public/assets/direct-app.js", "utf8")).includes('debugWrite(level, "player.media." + eventName') ||
    !directJs.includes("sdk.call.failed")) {
  throw new Error("Full-direct DEBUG must capture SDK-call and real media playback outcomes.");
}
if (!html.includes('id="debug-copy-upstream"') || !js.includes("async function copyCurrentUpstreamTestAddress()") || !js.includes('fetch("/api/v1/media-source/"') || !worker.includes('parts[0] === "media-source" && parts.length === 2') || !worker.includes("resolveMediaSourceForDiagnostic(parts[1]") || !worker.includes('"media.source-diagnostic.ready"') || !worker.includes('return "media-source/:token"')) throw new Error("Manual upstream media-source diagnostic flow or token-safe logging is missing.");
const sourceDiagnosticStart = worker.indexOf('if (parts[0] === "media-source" && parts.length === 2)');
const sourceDiagnosticEnd = worker.indexOf('if (parts[0] === "media" && parts[1])', sourceDiagnosticStart);
const sourceDiagnosticBranch = sourceDiagnosticStart >= 0 && sourceDiagnosticEnd > sourceDiagnosticStart
  ? worker.slice(sourceDiagnosticStart, sourceDiagnosticEnd) : "";
const sourceDiagnosticTraceStart = sourceDiagnosticBranch.indexOf('debugRecord(session, "info", "media.source-diagnostic.ready"');
const sourceDiagnosticTraceEnd = sourceDiagnosticBranch.indexOf('return sendJson(sourceInfo', sourceDiagnosticTraceStart);
const sourceDiagnosticTrace = sourceDiagnosticTraceStart >= 0 && sourceDiagnosticTraceEnd > sourceDiagnosticTraceStart
  ? sourceDiagnosticBranch.slice(sourceDiagnosticTraceStart, sourceDiagnosticTraceEnd) : "";
if (!sourceDiagnosticBranch.includes('"Cache-Control": "no-store"') ||
    !sourceDiagnosticBranch.includes('"Referrer-Policy": "no-referrer"') ||
    !sourceDiagnosticBranch.includes('"Pragma": "no-cache"')) {
  throw new Error("Upstream source diagnostic responses must be non-cacheable and suppress referrers.");
}
if (!sourceDiagnosticTrace.includes("host: sourceInfo.host") ||
    !sourceDiagnosticTrace.includes("expiresAt: sourceInfo.expiresAt") ||
    sourceDiagnosticTrace.includes("sourceInfo.url") ||
    sourceDiagnosticTrace.includes("parts[1]")) {
  throw new Error("Upstream source diagnostic logs must expose only host and expiry, never source URL or token.");
}
const prefetchStart = worker.indexOf('if (parts[0] === "prefetch") {');
const prefetchEnd = worker.indexOf('if (parts[0] === "play" && parts[1]) {', prefetchStart);
const prefetchBranch = prefetchStart >= 0 && prefetchEnd > prefetchStart ? worker.slice(prefetchStart, prefetchEnd) : "";
if (!prefetchBranch.includes("normalizePlaybackPrefetchOptions") ||
    !prefetchBranch.includes("mediaWarmCount") || !prefetchBranch.includes("prewarmProtectedMediaBatch") ||
    prefetchBranch.includes('"PREFETCH_DISABLED"')) {
  throw new Error("The edge prefetch API must validate user-selected parse/warm counts and cap full-media warming separately.");
}
const prefetchOptions = await readFile("functions/playback-prefetch-options.js", "utf8");
if (!prefetchOptions.includes("MAX_EDGE_PREFETCH_COUNT = 6") ||
    !prefetchOptions.includes("MAX_EDGE_MEDIA_WARM_COUNT = 3") ||
    !prefetchOptions.includes("normalizePlaybackPrefetchOptions")) {
  throw new Error("Server-side prefetch limits are missing.");
}
if (!styles.includes(".player-preload-container") || !styles.includes(".bxg-preload-video")) throw new Error("Offscreen browser preloading styles are missing.");
const manifest = JSON.parse(await readFile("public/manifest.webmanifest", "utf8"));
const routes = JSON.parse(await readFile("public/_routes.json", "utf8"));
if (routes.version !== 1 || !routes.include?.includes("/api/*")) throw new Error("Pages Functions must only handle /api/* requests");

if (!js.includes('const APP_VERSION = "' + version + '";')) throw new Error("DEBUG app version does not match VERSION.");
const packageInfo = JSON.parse(await readFile("package.json", "utf8"));
if (!rootGoMod.includes("require github.com/beilunyang/openhongguo v1.1.0") ||
    !rootGoMod.includes("replace github.com/beilunyang/openhongguo => github.com/xiaobei206/openhongguo v1.1.0") ||
    packageInfo.scripts?.["build:openhongguo-wasm"] !== "node scripts/build-openhongguo-wasm.mjs") {
  throw new Error("The optional standalone browser WASM build and root Go module must remain pinned to openhongguo v1.1.0.");
}
if (worker.includes("Cloudflare Worker Secrets 中配置 BXG_MEDIA_SECRET")) throw new Error("Secret error still uses the generic Worker-only wording.");
if (!worker.includes("mediaSecretSetupMessage(runtimeName)") || !worker.includes("Pages 和独立 Worker 的 Secrets 不会自动共享")) throw new Error("Secret error must explain runtime-specific setup and independent environments.");
const playStart = worker.indexOf('if (parts[0] === "play" && parts[1]) {');
const playEnd = worker.indexOf('if (parts[0] === "media" && parts[1])', playStart);
const playBranch = worker.slice(playStart, playEnd);
if (playStart < 0 || playEnd < 0 || !playBranch.includes('debugRecord(session, "error", "media.secret.missing"') || !playBranch.includes("secretBound:typeof secret") || !playBranch.includes("secretLengthValid:typeof secret")) throw new Error("The protected play route must log safe Secret-binding diagnostics.");
if (!worker.includes("media.secret.missing")) throw new Error("Missing media Secret must produce a safe runtime diagnostic event.");
if (!worker.includes("debugSession:session") || !worker.includes("media.cenc.stream.failed") || !worker.includes("media.cenc.stream.truncated")) throw new Error("Native video requests must retain correlated media-stream diagnostics.");
if (!worker.includes("async function prewarmProtectedMedia(") || !worker.includes("await cache.put(key,response)") || !worker.includes("media.edge-cache.hit") || !worker.includes("media.edge-cache.ready")) throw new Error("The edge media-cache implementation must remain available without an active prefetch route.");
if (!worker.includes("MAX_EDGE_PREFETCH_MEDIA_BYTES = 32 << 20") || !worker.includes("mediaCacheControl=total<=MAX_EDGE_PREFETCH_MEDIA_BYTES") || !worker.includes("Math.min(2700,Math.floor((media.exp-Date.now())/1000))")) throw new Error("Edge media cache must enforce a size cap and token-lifetime TTL.");
const workerRuntime = await readFile("functions/openhongguo-runtime.js", "utf8");
const cencRuntime = await readFile("functions/cenc-runtime.js", "utf8");
const cencContextRegistry = await readFile("functions/cenc-context-registry.js", "utf8");
const cencStream = await readFile("functions/decrypted-media-stream.js", "utf8");
const cencSource = await readFile("edge-cenc/cenc/layout.go", "utf8");
const fmp4Source = await readFile("edge-cenc/cenc/fmp4.go", "utf8");
const fmp4Tests = await readFile("edge-cenc/cenc/fmp4_test.go", "utf8");
const cencWasmEntry = await readFile("edge-cenc/wasm/main.go", "utf8");
const cencBuildWasm = await readFile("node_modules/openhongguo/dist/cenc.wasm");
const mediaSession = await readFile("functions/media-session.js", "utf8");
const mediaSessionTests = await readFile("scripts/test-media-session.mjs", "utf8");
const patcher = await readFile("scripts/patch-openhongguo.mjs", "utf8");
const sdkSmoke = await readFile("scripts/smoke-sdk.mjs", "utf8");
const workerSmoke = await readFile("scripts/smoke-worker-runtime.mjs", "utf8");
const sdkBuildScript = await readFile("scripts/build-openhongguo.mjs", "utf8");
const sdkBuildInfo = await readFile("node_modules/openhongguo/bxg-build-info.js", "utf8");
const wrangler = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
const workerWrangler = JSON.parse(await readFile("wrangler.worker.jsonc", "utf8"));
if (packageInfo.version !== version) throw new Error("package.json version does not match VERSION");
if (packageInfo.devDependencies?.["heic-to"] !== "1.6.7") throw new Error("The client-side HEIC decoder must remain pinned to heic-to 1.6.7.");
if (!js.includes("window.HeicTo") || !js.includes('type:"image/jpeg"') || !js.includes("image.heic.client-convert.started")) throw new Error("Client-side HEIC conversion fallback or start diagnostics are missing.");
if (!worker.includes('url.searchParams.get("mode") === "source"') || !worker.includes("IMAGE_SOURCE_MODE_METHOD_NOT_ALLOWED") || !worker.includes("IMAGE_SOURCE_MODE_INVALID")) throw new Error("The opt-in source-only mode must be GET-only and HEIC/HEIF-only.");
if (packageInfo.dependencies?.openhongguo) throw new Error("Do not install the stale npm openhongguo WASM package; build xiaobei206/openhongguo directly.");
if (!sdkBuildScript.includes("func hvccRequiredDPB") || !sdkBuildScript.includes("internal/media/hevc.go")) throw new Error("SDK build must enforce the HEVC VPS DPB-aware level normalizer.");
if (!sdkBuildScript.includes("xiaobei206/openhongguo.git") || !sdkBuildScript.includes("GO_SHA256") || !sdkBuildScript.includes('["test", "./..."]') || !sdkBuildScript.includes('|| SDK_RELEASE_REF') || !sdkBuildScript.includes('const SDK_RELEASE_REF = "v1.1.0";') || !sdkBuildScript.includes('const SDK_RELEASE_COMMIT = "a2f0299e02a2a7a83d2a70de2ba3cff377d3c9a9";') || !sdkBuildScript.includes('["fetch", "--depth", "1", "origin", SDK_REF]')) throw new Error("Build must fetch the pinned v1.0.6 or explicitly overridden self-owned openhongguo ref, verify it and run tests.");
if (!sdkBuildInfo.includes('"repository":"xiaobei206/openhongguo"') || !sdkBuildInfo.includes('"playbackFallback":"video_tab"') || !sdkBuildInfo.includes('"deviceHeartbeat":true') || !sdkBuildInfo.includes('"cencRangeDecrypt":true')) throw new Error("Packaged WASM was not built from the self-owned playback SDK.");
if (!sdkBuildInfo.includes('"miniReelPlaybackIdentity":true') || !sdkBuildInfo.includes('"miniReelIdentityTTLHours":2')) throw new Error("Packaged WASM must expose the separate two-hour MiniReel playback identity.");
if (!worker.includes(`const VERSION = "${version}";`)) throw new Error("Functions version does not match VERSION");
if (wrangler.rules !== undefined) throw new Error("Pages Wrangler config must not contain the Workers-only rules field; Pages imports WASM modules directly");
if (!wrangler.pages_build_output_dir || wrangler.main !== undefined) throw new Error("wrangler.jsonc must remain a Pages-only configuration");
if (workerWrangler.name !== "beixiaoguo-cf-next-worker" || workerWrangler.main !== "./worker.js") throw new Error("Worker target must use the dedicated worker entry point and name");
if (workerWrangler.cache?.enabled !== true) throw new Error("Workers Cache must be enabled for full MP4 Range caching.");
if (workerWrangler.assets?.directory !== "./public" || workerWrangler.assets?.binding !== "ASSETS" || !workerWrangler.assets?.run_worker_first?.includes("/api/*")) throw new Error("Workers target must serve public assets and route /api/* through the Worker");
if (!workerWrangler.rules?.some(rule => rule.type === "CompiledWasm" && rule.globs?.includes("**/*.wasm"))) throw new Error("Workers Wrangler config must compile the SDK WASM as a precompiled module");
if (!html.includes("/assets/app.js?v=" + version)) throw new Error("HTML JS version does not match VERSION");
if (!html.includes("/assets/app.css?v=" + version)) throw new Error("HTML CSS version does not match VERSION");

// Catch startup helpers accidentally deleted during unrelated UI cleanup.
// The state initializer calls loadFavorites() before any listener is registered;
// a missing declaration aborts the whole IIFE, leaving DEBUG and every button inert.
for (const helper of ["loadFavorites", "saveFavorites", "setPlaybackActivity"]) {
  if (!new RegExp("function\\s+" + helper + "\\s*\\(").test(js)) {
    throw new Error("Homepage favorites helper is missing: " + helper);
  }
}
if (!js.includes("favorites: loadFavorites()") || !js.includes("saveFavorites();") ||
    !js.includes("setPlaybackActivity(true)") || !js.includes("setPlaybackActivity(false)")) {
  throw new Error("Homepage favorites/playback persistence call sites are missing.");
}

// Catch startup regressions where a removed UI element still has a direct event binding.
// Dynamic detail/player IDs are bound inside rendering functions and are excluded here.
const startupBindingsStart = js.lastIndexOf('document.querySelectorAll(".nav-item")');
const startupBindingsEnd = js.indexOf('  window.addEventListener("error"', startupBindingsStart);
if (startupBindingsStart < 0 || startupBindingsEnd < 0) throw new Error("Homepage startup event-binding block could not be located.");
const startupBindings = js.slice(startupBindingsStart, startupBindingsEnd);
const staticHtmlIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
const directlyBoundIds = [...startupBindings.matchAll(/\$\(["']#([A-Za-z][A-Za-z0-9_-]*)["']\)\s*\.addEventListener\s*\(/g)].map(match => match[1]);
const missingStartupIds = [...new Set(directlyBoundIds.filter(id => !staticHtmlIds.has(id)))];
if (missingStartupIds.length) throw new Error("Homepage startup binds events to missing static HTML IDs: " + missingStartupIds.join(", "));
if (!js.replace(/\r\n/g, "\n").includes('  loadView("discover", false);\n})();')) throw new Error("Initial homepage discovery load is missing.");
if (!html.includes("Cloudflare 边缘版") || html.includes("家庭局域网") || html.includes("只在你的家庭网络中提供服务")) throw new Error("Cloudflare homepage must not describe the public edge deployment as LAN-only");
if (!html.includes('id="debug-log-button"') || !html.includes('id="debug-dialog"') || !html.includes('id="debug-copy"')) throw new Error("Homepage must expose the DEBUG log viewer and copy action");
if (!js.includes("DEBUG_STORAGE_KEY") || !js.includes("api.response.error") || !js.includes("window.unhandledrejection") || !js.includes("image.url.rejected")) throw new Error("Frontend DEBUG logging must capture API, runtime and image failures");
if (!worker.includes('parts[0] === "debug" && parts[1] === "logs"') || !worker.includes('debugRecord(session, "debug", "upstream.request"') || !worker.includes('runtimeDiagnostics()')) throw new Error("Edge DEBUG endpoint must expose session-scoped request and WASM diagnostics");
if (!worker.includes('response.headers.set("X-BXG-Trace-ID", traceId)') ||
    !worker.includes('response.headers.set("X-BXG-Debug", value)') ||
    !worker.includes('response.headers.delete("X-BXG-Debug")')) {
  throw new Error("API responses must keep trace IDs while exposing debug payloads only for opted-in requests.");
}
if (!worker.includes('async function proxyCoverImage') || !worker.includes('host.endsWith(".fqnovelpic.com")') || !worker.includes('parts[0] === "images"')) throw new Error("FQ Novel poster images must use the restricted Cloudflare proxy");
const imageProxyOptions = await readFile("functions/image-proxy-options.js", "utf8");
if (!imageProxyOptions.includes("browserSupportsNativeHeic") || !imageProxyOptions.includes("imageProxyFetchOptions") || imageProxyOptions.includes("imageCacheKeyUrl") || imageProxyOptions.includes("stableImageIdentity")) throw new Error("Image proxy options must forward only original image bytes.");
if (imageProxyOptions.includes("cf:") || imageProxyOptions.includes('format: "webp"')) throw new Error("The image proxy must never request Cloudflare-side image conversion.");
if (worker.includes("image.cache.hit") || worker.includes("image.cache.stored") || worker.includes("image.cache.inflight.join") || worker.includes("IMAGE_EDGE_CACHE_TTL_SECONDS") || worker.includes("IMAGE_TRANSFORM_UNAVAILABLE") || worker.includes("image.transform.unavailable") || worker.includes("cf: { image:")) throw new Error("Cloudflare-side HEIC conversion/cache must be removed.");
if (!worker.includes("heic|heif") || !worker.includes("X-BXG-Image-Transform")) throw new Error("The raw image proxy must validate image MIME types and identify the no-transform path.");
if (worker.includes("stale-while-revalidate=86400")) throw new Error("Cache API transformed responses must not claim unsupported stale-while-revalidate behavior.");
if (!js.includes("image.heic.client-convert.failed") || !js.includes("image.heic.client-convert.display-failed")) throw new Error("Client HEIC decode and display failures must be recorded with diagnostics.");
if (!js.includes('proxy.searchParams.set("url", parsed.href)') || !js.includes('captureEdgeTrace(response)')) throw new Error("Frontend must proxy FQ Novel posters and collect per-request edge traces");
if (!worker.includes('url.searchParams.get("sdk") === "probe" && context.env?.BXG_SMOKE_TEST === "1"')) throw new Error("The network-free WASM probe must remain gated to local smoke tests");
if (!patcher.includes("__BXG_OPENHONGGUO_GO") || !patcher.includes("Go runtime recovery") || !patcher.includes("Go runtime exit monitor") || !patcher.includes("instanceHasExports") || !patcher.includes("runStatus: \"initialization-failed\"") || !worker.includes("isGoRuntimeFailureMessage") || !worker.includes("wasm-instance-unavailable")) throw new Error("Go/WASM runtime validation, failure recovery and exit monitoring patch is missing");
if (!worker.includes("sdkBuildDiagnostics()") || !workerRuntime.includes("bxg-build-info.js")) throw new Error("Cloudflare health diagnostics must identify the self-built SDK revision.");
if (cencBuildWasm.byteLength < 100000 || !cencRuntime.includes("cenc.wasm") || !cencRuntime.includes("ensureCencRuntime")) throw new Error("CENC Go/WASM helper is missing or too small.");
if (!fmp4Source.includes("BuildFMP4InitSegments") || !fmp4Source.includes("BuildFMP4GopSegments") || !fmp4Source.includes("normalizeHEVCLevels") ||
    !fmp4Source.includes("func gopPresentationWindow") ||
    !fmp4Source.includes("gopPresentationWindow(video.samples, vStart, vEnd)") ||
    !fmp4Source.includes("gopPresentationWindow(video.samples, sampleStart, sampleEnd)") ||
    !fmp4Tests.includes("TestFMP4GopEndUsesOwnSamplesNotNextIDRCTTS") ||
    !fmp4Tests.includes("TestFMP4MetadataAndDualTrackInitSegments") || !fmp4Tests.includes("TestFMP4FirstGOPCreatesSignedVideoFragmentAndAudioFragment") ||
    !cencWasmEntry.includes('"fmp4Info"') || !cencWasmEntry.includes('"buildInitSegments"') || !cencWasmEntry.includes('"buildGopSegments"')) {
  throw new Error("The Route B B1 fMP4 packager, native regression fixtures and WASM interface must be present.");
}
if (!cencRuntime.includes("__BXG_CENC_READY_CALLBACK") || !cencWasmEntry.includes("__BXG_CENC_READY_CALLBACK")) throw new Error("CENC runtime must wait for the Go/WASM API registration callback.");
if (!worker.includes("cencFetchContexts.acquire") || !worker.includes("cencFetchContexts.get") ||
    !worker.includes("cencLeaseId") || !worker.includes("releaseCencLease") ||
    !cencContextRegistry.includes("activeOpens") || !cencContextRegistry.includes("idleTtlMs") ||
    !cencStream.includes("async cancel(reason)") || !cencStream.includes("releaseOnce()") ||
    !cencWasmEntry.includes("openingLayouts") || !cencWasmEntry.includes("leaseIdleTimeoutMillis") ||
    !cencWasmEntry.includes("targetIdleLayoutCount") || !cencWasmEntry.includes('"release"')) {
  throw new Error("CENC layout singleflight, soft LRU leases, fetch-context overflow and stream cancellation release are required.");
}
if (!cencSource.includes("func Open(") || !cencSource.includes("func (l *Layout) Decrypt(") || !sdkBuildScript.includes('["test", "./cenc"]')) throw new Error("CENC layout tests/build checks are missing.");
if (!worker.includes('parts[0] === "media" && parts[1]') || !worker.includes("proxyProtectedMedia") || !worker.includes("sealMediaSession")) throw new Error("Protected playback must route through the edge Range proxy.");
if (!mediaSession.includes("AES-GCM") || !mediaSession.includes("safeMediaSource") || !mediaSessionTests.includes("sealMediaSession")) throw new Error("Encrypted media token/security tests are missing.");
if (!sdkSmoke.includes("client.discover") || !sdkSmoke.includes("length: 4") || !workerSmoke.includes("sdk=probe") || !workerSmoke.includes("sdk=recovery-probe") || !workerSmoke.includes("goCallbacks")) throw new Error("CI must exercise concurrent Go-to-JavaScript calls and recovery after a Go runtime exit, not only SDK initialization");
if (!html.includes("贝小果 <b>" + version + "</b>")) throw new Error("HTML footer version does not match VERSION");
if (!manifest.name.includes("贝小果")) throw new Error("PWA manifest has an unexpected name");
if (!js.includes("X-BXG-Session")) throw new Error("API calls must include anonymous session ID");
if (!js.includes('parsed.protocol !== "https:"')) throw new Error("External cover images must be restricted to HTTPS URLs");
if (js.includes("视频仍由 N1 按需读取与解密") || js.includes("N1 正在按需解密") || js.includes("明文 MP4")) throw new Error("Cloudflare playback UI contains stale N1-only wording");

for (const file of ["scripts/build-openhongguo.mjs", "scripts/build-direct-client.mjs", "scripts/smoke-openhongguo-wasm.mjs", "assets/app.js", "assets/openhongguo-runtime.js", "public/assets/direct-app.js", "public/assets/openhongguo-runtime.js", "public/assets/app.js", "functions/api/v1/[[path]].js", "functions/image-proxy-options.js", "functions/openhongguo-runtime.js", "scripts/patch-openhongguo.mjs", "scripts/smoke-sdk.mjs", "scripts/smoke-pages-runtime.mjs", "worker.js", "scripts/smoke-worker-runtime.mjs", "functions/cenc-runtime.js", "functions/media-session.js", "scripts/test-media-session.mjs", "scripts/test-image-proxy.mjs", "scripts/test-image-client-fallback.mjs", "scripts/copy-heic-to.mjs"]) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) throw new Error("Syntax check failed: " + file + "\n" + result.stderr);
}
for (const file of ["functions/cenc-context-registry.js","functions/decrypted-media-stream.js","tests/cenc-context-registry.test.mjs","tests/decrypted-media-stream.test.mjs"]) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) throw new Error("Syntax check failed: " + file + "\n" + result.stderr);
}
if (!routeBSource.includes("globalThis.__BXG_CENC_READY_CALLBACK = readyCallback;") ||
    !routeBSource.includes("async function appendAndPlayFirstGop(video, state, input, emit, options = {})") ||
    !routeBSource.includes("const signal = options && options.signal || null;") ||
    !routeBSource.includes("activeRouteBSessionStop = stopSession") ||
    !routeBSource.includes("mse-quota-exceeded") ||
    !routeBSource.includes("const isGopBuffered = (gop) =>") ||
    !routeBSource.includes("rangeTimeoutMs = options && options.continuousVideo ? 15000 : 8000")) {
  throw new Error("Route B readiness, AbortSignal, MSE eviction/Quota recovery or Range timeout guard is missing.");
}
if (!js.includes('id="player-settings"') || !js.includes('id="player-debug"') ||
    !js.includes('$("#player-settings").addEventListener("click", openPlaybackSettings)') ||
    !js.includes('$("#player-debug").addEventListener("click", openDebugPanel)')) {
  throw new Error("In-player Settings/DEBUG controls must remain reachable while the detail modal is open.");
}
console.log("贝小果 Cloudflare 静态检查通过。版本：" + version);
