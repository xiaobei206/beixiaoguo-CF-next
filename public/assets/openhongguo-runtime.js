const PROFILE_DB = "bxg-next-local";
const PROFILE_STORE = "sdk";
const PROFILE_KEY = "anonymous-profile";
const COOKIE_SENTINEL = "__bxg_browser_managed_cookie__";
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const RUNTIME_ASSET_VERSION = "0.1.64";

let runtimePromise = null;
let transportRequestSequence = 0;

export function normalizeBrowserProfile(rawProfile) {
  const profile = JSON.parse(String(rawProfile));
  if (profile && profile.device_id_str && profile.install_id_str && !profile.ttreq) {
    profile.ttreq = COOKIE_SENTINEL;
  }
  return JSON.stringify(profile);
}

function openProfileDB(indexedDBImpl = globalThis.indexedDB) {
  if (!indexedDBImpl) return Promise.reject(new Error("此浏览器不支持 IndexedDB，无法保存匿名设备状态。"));
  return new Promise((resolve, reject) => {
    const request = indexedDBImpl.open(PROFILE_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROFILE_STORE)) db.createObjectStore(PROFILE_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("打开本地匿名状态失败。"));
    request.onblocked = () => reject(new Error("本地匿名状态数据库正在被其他页面占用。"));
  });
}

export function createIndexedDBProfileStore(options = {}) {
  const indexedDBImpl = options.indexedDBImpl || globalThis.indexedDB;
  const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
  const emit = (level, event, detail = {}) => {
    try { onEvent({ level, event, detail }); } catch {}
  };
  let dbPromise;
  const db = () => dbPromise || (dbPromise = openProfileDB(indexedDBImpl));
  return {
    load: async () => {
      const startedAt = Date.now();
      const handle = await db();
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readonly");
        const req = tx.objectStore(PROFILE_STORE).get(PROFILE_KEY);
        req.onsuccess = () => {
          const value = req.result ? req.result.value : null;
          emit("info", "profile.load", { found: !!value, durationMs: Date.now() - startedAt });
          resolve(value);
        };
        req.onerror = () => {
          emit("error", "profile.load.failed", { message: String(req.error || "IndexedDB read failed") });
          reject(req.error || new Error("读取本地匿名状态失败。"));
        };
      });
    },
    save: async (rawProfile) => {
      const handle = await db();
      const value = normalizeBrowserProfile(rawProfile);
      const parsed = JSON.parse(value);
      const startedAt = Date.now();
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readwrite");
        tx.objectStore(PROFILE_STORE).put({ key: PROFILE_KEY, value });
        tx.oncomplete = () => {
          emit("info", "profile.save", {
            durationMs: Date.now() - startedAt,
            hasDeviceId: !!parsed.device_id_str,
            hasInstallId: !!parsed.install_id_str,
            hasTicket: !!parsed.ttreq
          });
          resolve();
        };
        tx.onerror = () => {
          emit("error", "profile.save.failed", { message: String(tx.error || "IndexedDB write failed") });
          reject(tx.error || new Error("保存本地匿名状态失败。"));
        };
        tx.onabort = () => {
          emit("error", "profile.save.aborted", { message: String(tx.error || "IndexedDB write aborted") });
          reject(tx.error || new Error("保存本地匿名状态失败。"));
        };
      });
    },
    reset: async () => {
      const handle = await db();
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readwrite");
        tx.objectStore(PROFILE_STORE).delete(PROFILE_KEY);
        tx.oncomplete = () => {
          emit("warn", "profile.reset", {});
          resolve();
        };
        tx.onerror = () => reject(tx.error || new Error("清除本地匿名状态失败。"));
        tx.onabort = () => reject(tx.error || new Error("清除本地匿名状态失败。"));
      });
    },
  };
}

async function readResponseLimited(response, maxBytes) {
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("API response size limit exceeded").catch(() => {});
        throw new Error("上游接口返回超过 " + maxBytes + " 字节，已中止读取。");
      }
      chunks.push(part.value);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function createBrowserTransport(fetchImpl = globalThis.fetch, options = {}) {
  const timeoutMs = options.timeoutMs || 30000;
  const maxBytes = options.maxResponseBytes || MAX_RESPONSE_BYTES;
  const credentialsMode = options.credentialsMode === "omit" ? "omit" : "include";
  const clientOrigin = options.clientOrigin || (globalThis.location && globalThis.location.origin) || "";
  if (typeof fetchImpl !== "function") throw new TypeError("Fetch is unavailable");
  const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
  const emit = (level, event, detail) => { try { onEvent({ level, event, detail: detail || {} }); } catch {} };
  return async function transport(request) {
    const controller = new AbortController();
    const startedAt = Date.now();
    const requestId = "req-" + (++transportRequestSequence);
    let target = "invalid-url", targetOrigin = "", queryKeys = [];
    try {
      const parsed = new URL(String(request.url || ""));
      target = parsed.origin + parsed.pathname; targetOrigin = parsed.origin;
      queryKeys = Array.from(new Set(Array.from(parsed.searchParams.keys())));
    } catch {}
    const requestedHeaders = Object.keys(request.headers || {});
    const lowerHeaders = Object.fromEntries(Object.entries(request.headers || {}).map(([name, value]) => [name.toLowerCase(), String(value)]));
    const method = String(request.method || "GET").toUpperCase();
    const crossOrigin = !!(clientOrigin && targetOrigin && targetOrigin !== clientOrigin);
    const safelistedHeaderNames = new Set(["accept", "accept-language", "content-language", "content-type", "range"]);
    const nonSimpleHeaderNames = requestedHeaders.filter((name) => !safelistedHeaderNames.has(name.toLowerCase()));
    const contentType = (lowerHeaders["content-type"] || "").split(";")[0].trim().toLowerCase();
    const safeContentTypes = new Set(["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"]);
    const unsafeContentType = !!contentType && !safeContentTypes.has(contentType);
    const preflightReasons = [];
    if (!["GET", "HEAD", "POST"].includes(method)) preflightReasons.push("non-simple method " + method);
    if (nonSimpleHeaderNames.length) preflightReasons.push("non-safelisted header names: " + nonSimpleHeaderNames.join(", "));
    if (unsafeContentType) preflightReasons.push("non-safelisted content-type: " + contentType);
    const preflightLikely = crossOrigin && preflightReasons.length > 0;
    const requestContext = { requestId, target, crossOrigin, preflightLikely, preflightReasons, credentialsMode };
    emit("debug", "transport.request", {
      ...requestContext, method, queryKeys, headerNames: requestedHeaders, nonSimpleHeaderNames, contentType,
      bodyBytes: request.body && Number(request.body.byteLength || request.body.length) || 0,
      credentials: credentialsMode, cache: "no-store", timeoutMs
    });
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let responseReceived = false;
    try {
      const headers = {};
      for (const [name, value] of Object.entries(request.headers || {})) {
        const lower = name.toLowerCase();
        if (lower === "cookie" || lower === "host" || lower === "content-length" || lower === "origin" || lower === "referer" || lower.startsWith("sec-")) continue;
        headers[name] = value;
      }
      const init = { method, headers, credentials: credentialsMode, redirect: "follow", cache: "no-store", signal: controller.signal };
      if (method !== "GET" && method !== "HEAD") init.body = request.body || new Uint8Array(0);
      const response = await fetchImpl(request.url, init);
      responseReceived = true;
      const responseHeaders = {};
      response.headers.forEach((value, name) => { responseHeaders[name.toLowerCase()] = value; });
      emit(response.ok ? "info" : "warn", "transport.response", {
        ...requestContext, method, status: response.status, ok: response.ok, durationMs: Date.now() - startedAt,
        responseHeaders: Object.fromEntries([
          "content-type", "content-length", "content-range", "accept-ranges", "access-control-allow-origin",
          "access-control-allow-credentials", "access-control-allow-methods", "access-control-allow-headers", "vary",
          "server", "cf-ray", "x-cache", "retry-after"
        ].filter((name) => responseHeaders[name] != null).map((name) => [name, responseHeaders[name]]))
      });
      const bodyReadStartedAt = Date.now();
      const body = await readResponseLimited(response, maxBytes);
      emit(response.ok ? "debug" : "warn", "transport.body.read", {
        ...requestContext, status: response.status, bytes: body.byteLength,
        durationMs: Date.now() - bodyReadStartedAt, totalDurationMs: Date.now() - startedAt
      });
      delete responseHeaders["content-encoding"]; delete responseHeaders["content-length"];
      return { status: response.status, headers: responseHeaders, cookies: {}, body };
    } catch (error) {
      const errorName = String(error && error.name || "Error");
      const errorMessage = String(error && error.message || error || "Unknown transport error");
      const errorCategory = errorName === "AbortError" ? "timeout" :
        responseReceived ? "response-body-read-failure" :
        errorName === "TypeError" && /Failed to fetch/i.test(errorMessage) ? "fetch-unreadable" : "transport-failure";
      emit("error", "transport.error", {
        ...requestContext, method, queryKeys, headerNames: requestedHeaders, nonSimpleHeaderNames, contentType,
        durationMs: Date.now() - startedAt, errorName, errorMessage, errorCategory,
        responseReceived, timedOut: controller.signal.aborted,
        hint: errorCategory === "fetch-unreadable"
          ? preflightLikely
            ? credentialsMode === "include"
              ? "跨域请求含非简单请求头/Content-Type，浏览器很可能先发 OPTIONS 预检；include 模式还要求 Access-Control-Allow-Origin 精确匹配页面 Origin，并返回 Access-Control-Allow-Credentials: true。请在 DevTools Network 核对 OPTIONS；TLS、DNS 或网络失败仍未排除。"
              : "omit 模式不会发送或接收跨域 Cookie，但非简单请求仍会触发 OPTIONS 预检；上游仍须允许页面 Origin、POST 方法及所需请求头。请在 DevTools Network 核对 OPTIONS；TLS、DNS 或网络失败仍未排除。"
            : "Fetch 未返回可读取的 Response；可能是 CORS、TLS、DNS 或网络失败，单凭此错误不能判定原因。"
          : errorCategory === "timeout" ? "请求超出浏览器传输超时。" :
            responseReceived ? "已收到 HTTP 响应，但读取响应正文时失败；查看前面的 transport.response 和本事件的 requestId。" : ""
      });
      if (error && error.name === "AbortError") throw new Error("上游请求超时（" + timeoutMs + " ms）；请在 DEBUG 查看 transport.error 事件。");
      if (error instanceof TypeError && !responseReceived) throw new Error("浏览器 Fetch 未能读取上游响应（" + error.message + "）；请在 DEBUG 查看请求 ID、跨域/预检提示和浏览器错误。");
      throw error;
    } finally { clearTimeout(timer); }
  };
}

async function ensureWasmRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      if (typeof globalThis.Go !== "function") {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = new URL("./wasm_exec.js?v=" + RUNTIME_ASSET_VERSION, import.meta.url).href;
          script.async = true;
          script.onload = resolve;
          script.onerror = () => reject(new Error("加载 Go WebAssembly 运行时失败。"));
          document.head.append(script);
        });
      }
      if (typeof globalThis.Go !== "function") throw new Error("Go WebAssembly 运行时没有初始化。");
      const response = await fetch(new URL("./openhongguo.wasm?v=" + RUNTIME_ASSET_VERSION, import.meta.url), { credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error("SDK WASM 资源加载失败（HTTP " + response.status + "）。");
      const bytes = await response.arrayBuffer();
      let readyResolve;
      let readyReject;
      const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
      const timer = setTimeout(() => readyReject(new Error("SDK WASM 初始化超时。")), 10000);
      globalThis.__BXG_OPENHONGGUO_READY_CALLBACK = () => readyResolve();
      try {
        const go = new globalThis.Go();
        const instantiated = await WebAssembly.instantiate(bytes, go.importObject);
        const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
        const running = go.run(instance);
        running.catch(() => readyReject(new Error("SDK WASM 运行时意外退出。")));
        await ready;
        if (!globalThis.__BXG_OPENHONGGUO || typeof globalThis.__BXG_OPENHONGGUO.newClient !== "function") {
          throw new Error("SDK WASM 未暴露客户端工厂。");
        }
        return globalThis.__BXG_OPENHONGGUO;
      } catch (error) {
        runtimePromise = null;
        throw error;
      } finally {
        clearTimeout(timer);
        delete globalThis.__BXG_OPENHONGGUO_READY_CALLBACK;
      }
    })();
  }
  return runtimePromise;
}

export async function createOpenHongguoClient(options = {}) {
  const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
  const emit = (level, event, detail = {}) => { try { onEvent({ level, event, detail }); } catch {} };
  const wasmStartedAt = Date.now();
  emit("info", "sdk.wasm.load.start", { secureContext: !!globalThis.isSecureContext });
  let wasm;
  try {
    wasm = await ensureWasmRuntime();
    emit("info", "sdk.wasm.load.ready", { durationMs: Date.now() - wasmStartedAt });
  } catch (error) {
    emit("error", "sdk.wasm.load.failed", {
      durationMs: Date.now() - wasmStartedAt,
      errorName: String(error && error.name || "Error"),
      message: String(error && error.message || error || "WASM load failed")
    });
    throw error;
  }
  let lastTransportError = "";
  const browserTransport = createBrowserTransport(options.fetchImpl || globalThis.fetch, {
    ...(options.transportOptions || {}),
    onEvent
  });
  const transport = async (request) => {
    try { return await browserTransport(request); }
    catch (error) {
      lastTransportError = String(error && error.message || error || "Unknown browser transport error");
      throw error;
    }
  };
  const bridge = wasm.newClient({
    transport,
    profile: createIndexedDBProfileStore({ indexedDBImpl: options.indexedDBImpl, onEvent: options.onEvent }),
    options: JSON.stringify({
      apiOrigin: options.apiOrigin || "",
      registerOrigin: options.registerOrigin || "",
      distributionOrigin: options.distributionOrigin || "",
      deviceResets: 0,
    }),
  });
  if (!bridge || typeof bridge.call !== "function") {
    throw new Error(bridge && bridge.error ? bridge.error : "创建匿名 SDK 客户端失败。");
  }
  return {
    call: async (method, args = []) => {
      let result;
      lastTransportError = "";
      try {
        result = await bridge.call(String(method), JSON.stringify(args));
      } catch (error) {
        const code = error && error.code ? String(error.code) + ": " : "";
        let message = code + String(error && error.message ? error.message : error);
        if (lastTransportError && !message.includes(lastTransportError)) {
          message += "\n浏览器传输详情：" + lastTransportError;
        }
        throw new Error(message);
      }
      if (typeof result !== "string") return result;
      try { return JSON.parse(result); }
      catch { throw new Error("SDK 返回了无法解析的结果。"); }
    },
  };
}
