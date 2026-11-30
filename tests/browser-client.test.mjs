import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createBrowserTransport, normalizeBrowserProfile } from "../assets/openhongguo-runtime.js";
import { listFavorites, isFavorite, toggleFavorite, listHistory, recordHistory, clearHistory } from "../assets/local-data.js";
import { buildClearKeyResponse } from "../assets/clear-key.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mainHTML = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const mainApp = await readFile(new URL("../public/assets/app.js", import.meta.url), "utf8");
const directHTML = await readFile(new URL("../public/direct.html", import.meta.url), "utf8");
const directApp = await readFile(new URL("../assets/app.js", import.meta.url), "utf8");
const directCSS = await readFile(new URL("../assets/client.css", import.meta.url), "utf8");
const publicDirectApp = await readFile(new URL("../public/assets/direct-app.js", import.meta.url), "utf8");
const publicDirectRuntime = await readFile(new URL("../public/assets/openhongguo-runtime.js", import.meta.url), "utf8");
const runtime = await readFile(new URL("../assets/openhongguo-runtime.js", import.meta.url), "utf8");

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test("expected HEIC display fallback is not logged as an error before successful conversion", () => {
  assert.match(mainApp, /expectedHeicFallback/);
  assert.match(mainApp, /image\.heic\.fallback\.required/);
  assert.match(mainApp, /canUseClientHeicFallback/);
  assert.match(mainApp, /image\.heic\.client-convert\.failed/);
  assert.match(mainApp, /image\.heic\.client-convert\.success/);
});

test("CF-compatible main client exposes a one-click switch to full-direct mode", () => {
  assert.match(mainHTML, /id="debug-log-button"/);
  assert.match(mainHTML, /id="debug-dialog"/);
  assert.match(mainHTML, /id="debug-connection-mode"/);
  assert.match(mainHTML, /value="full-direct"/);
  assert.match(mainHTML, /id="debug-connection-mode-apply"/);
  assert.match(mainApp, /connection\.mode\.switch/);
  assert.match(mainApp, /window\.location\.href = "\/direct\.html"/);
  assert.match(mainApp, /debugBundle\(\)/);
});

test("full-direct page uses the browser SDK and exposes its own detailed DEBUG surface", () => {
  assert.match(directHTML, /贝小果 Next · 全直连实验/);
  assert.match(directHTML, /\/assets\/direct-app\.js\?v=0\.1\.27/);
  assert.match(directHTML, /id="direct-debug-dialog"/);
  assert.match(directHTML, /id="direct-debug-copy"/);
  assert.match(directHTML, /id="direct-mode-select"/);
  assert.match(directHTML, /value="edge-hybrid"/);
  assert.match(directApp, /createOpenHongguoClient/);
  assert.match(directApp, /callSDK\("discover"/);
  assert.match(directApp, /callSDK\("resolvePlayback"/);
  assert.match(directApp, /event\.event \|\| "transport\.event"/);
  assert.match(directApp, /window\.unhandledrejection/);
  assert.match(directApp, /discover\.autoload\.start/);
  assert.match(directApp, /queueMicrotask\(\(\) => \{ void loadDiscover\(\{ trigger: "automatic" \}\); \}\)/);
  assert.match(directApp, /directDiagnosticAssessment\(\)/);
  assert.match(directHTML, /id="direct-debug-assessment"/);
  assert.match(runtime, /transport\.request/);
  assert.match(runtime, /transport\.response/);
  assert.match(runtime, /access-control-allow-origin/);
  assert.match(runtime, /profile\.load/);
  assert.equal(publicDirectApp, directApp);
  assert.equal(publicDirectRuntime, runtime);
  assert.ok(directCSS.length > 1000);
});

test("browser transport records request, response headers and failure details for DEBUG", async () => {
  const events = [];
  let seenURL;
  let seenInit;
  const fetchMock = async (url, init) => {
    seenURL = url;
    seenInit = init;
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "content-encoding": "gzip",
        "content-length": "3",
        "access-control-allow-origin": "https://client.example.test",
        "access-control-allow-credentials": "true",
        "content-range": "bytes 0-2/3"
      },
    });
  };
  const transport = createBrowserTransport(fetchMock, { onEvent: (event) => events.push(event) });
  const response = await transport({
    method: "GET",
    url: "https://api.example.test/read?device_id=123&iid=456",
    headers: { Cookie: "must-not-be-set", Accept: "application/json", "X-Sample": "yes" },
    body: new Uint8Array([99]),
  });
  assert.equal(seenURL, "https://api.example.test/read?device_id=123&iid=456");
  assert.equal(seenInit.credentials, "include");
  assert.equal(seenInit.body, undefined);
  assert.equal(seenInit.headers.Cookie, undefined);
  assert.equal(seenInit.headers.Accept, "application/json");
  assert.equal(response.status, 200);
  assert.deepEqual(Array.from(response.body), [1, 2, 3]);
  assert.equal(response.headers["content-encoding"], undefined);
  assert.equal(response.headers["content-length"], undefined);
  assert.equal(response.headers["content-type"], "application/json");
  const requestEvent = events.find((event) => event.event === "transport.request");
  const responseEvent = events.find((event) => event.event === "transport.response");
  assert.ok(requestEvent);
  assert.equal(requestEvent.detail.target, "https://api.example.test/read");
  assert.deepEqual(requestEvent.detail.queryKeys.sort(), ["device_id", "iid"]);
  assert.ok(responseEvent);
  assert.equal(responseEvent.detail.status, 200);
  assert.equal(responseEvent.detail.responseHeaders["access-control-allow-credentials"], "true");
  assert.equal(responseEvent.detail.responseHeaders["content-range"], "bytes 0-2/3");
  assert.ok(responseEvent.detail.durationMs >= 0);
});

test("browser transport preserves the exact Fetch failure in DEBUG instead of a generic transport message", async () => {
  const events = [];
  const transport = createBrowserTransport(async () => { throw new TypeError("Failed to fetch"); }, {
    clientOrigin: "https://client.example.test",
    onEvent: (event) => events.push(event)
  });
  await assert.rejects(
    () => transport({ method: "POST", url: "https://log.example.test/service/2/device_register/?req_id=1", headers: { "content-type": "application/octet-stream", "X-Sample": "yes" } }),
    /Failed to fetch/
  );
  const failure = events.find((event) => event.event === "transport.error");
  assert.ok(failure);
  assert.equal(failure.detail.target, "https://log.example.test/service/2/device_register/");
  assert.equal(failure.detail.errorName, "TypeError");
  assert.equal(failure.detail.errorMessage, "Failed to fetch");
  assert.match(failure.detail.hint, /OPTIONS/);
  assert.deepEqual(failure.detail.queryKeys, ["req_id"]);
  assert.equal(failure.detail.crossOrigin, true);
  assert.equal(failure.detail.preflightLikely, true);
  assert.equal(failure.detail.errorCategory, "fetch-unreadable");
  assert.ok(failure.detail.requestId);
  const request = events.find((event) => event.event === "transport.request");
  assert.equal(request.detail.requestId, failure.detail.requestId);
  assert.equal(request.detail.preflightLikely, true);
  assert.ok(Array.isArray(request.detail.preflightReasons));
});

test("browser transport reports oversized response and timeout/network conditions", async () => {
  const events = [];
  const over = createBrowserTransport(async () => new Response(new Uint8Array([1, 2, 3, 4])), {
    maxResponseBytes: 3, onEvent: (event) => events.push(event)
  });
  await assert.rejects(() => over({ method: "GET", url: "https://api.example.test", headers: {} }), /超过 3 字节/);
  assert.ok(events.some((event) => event.event === "transport.response"));
  assert.ok(events.some((event) => event.event === "transport.error"));
});

test("browser profile uses a browser-managed ticket marker when Set-Cookie is not script-readable", () => {
  const before = normalizeBrowserProfile(JSON.stringify({ cdid: "local-random-id", device_id_str: "100", install_id_str: "200" }));
  const profile = JSON.parse(before);
  assert.equal(profile.device_id_str, "100");
  assert.equal(profile.install_id_str, "200");
  assert.equal(profile.ttreq, "__bxg_browser_managed_cookie__");
  const existing = normalizeBrowserProfile(JSON.stringify({ device_id_str: "100", install_id_str: "200", ttreq: "already-set" }));
  assert.equal(JSON.parse(existing).ttreq, "already-set");
});

test("favorites and watch history are local and de-duplicate watched episodes", () => {
  const storage = new MemoryStorage();
  const series = { id: "10001", title: "示例短剧", cover_url: "https://img.example.test/c.jpg", episode_count: 12, description: "简介" };
  assert.equal(toggleFavorite(series, storage).favorite, true);
  assert.equal(isFavorite("10001", storage), true);
  assert.equal(listFavorites(storage).length, 1);
  assert.equal(toggleFavorite(series, storage).favorite, false);
  assert.equal(listFavorites(storage).length, 0);
  recordHistory(series, { id: "ep-1", number: 1, title: "第一集" }, storage, 10);
  recordHistory(series, { id: "ep-1", number: 1, title: "第一集" }, storage, 20);
  recordHistory(series, { id: "ep-2", number: 2, title: "第二集" }, storage, 30);
  assert.equal(listHistory(storage).length, 2);
  assert.equal(listHistory(storage)[0].episode_id, "ep-2");
  assert.equal(listHistory(storage)[1].watched_at, 20);
  assert.equal(Object.hasOwn(listHistory(storage)[0], "playback_url"), false);
  clearHistory(storage);
  assert.equal(listHistory(storage).length, 0);
});

test("ClearKey response maps browser KIDs to an in-memory 16-byte key", () => {
  const kid = "AQIDBAUGBwgJCgsMDQ4PEA";
  const keyHex = "00112233445566778899aabbccddeeff";
  const result = JSON.parse(new TextDecoder().decode(buildClearKeyResponse(JSON.stringify({ kids: [kid], type: "temporary" }), keyHex)));
  assert.equal(result.type, "temporary");
  assert.equal(result.keys.length, 1);
  assert.equal(result.keys[0].kid, kid);
  assert.equal(result.keys[0].kty, "oct");
  const key = Buffer.from(result.keys[0].k.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  assert.equal(key.toString("hex"), keyHex);
  assert.throws(() => buildClearKeyResponse('{"kids":[]}', keyHex), /KID/);
  assert.throws(() => buildClearKeyResponse('{"kids":["AQID"]}', "bad"), /16 bytes/);
});
