import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const port = 8799;
const base = `http://127.0.0.1:${port}`;
const child = spawn("npx", [
  "--yes", "wrangler@latest", "pages", "dev", "public",
  "--ip", "127.0.0.1", "--port", String(port)
], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });

let output = "";
child.stdout.on("data", chunk => { output += chunk.toString(); });
child.stderr.on("data", chunk => { output += chunk.toString(); });

function withTimeout(promise, milliseconds, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), milliseconds);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

async function requestJson(path, milliseconds, label) {
  return withTimeout(
    fetch(base + path).then(async response => ({ response, body: await response.json() })),
    milliseconds,
    label
  );
}

let basicHealth = null;
try {
  for (let attempt = 0; attempt < 15; attempt++) {
    if (child.exitCode !== null) {
      throw new Error("Wrangler Pages dev exited early.\n" + output.slice(-12000));
    }
    await delay(500);
    try {
      basicHealth = await requestJson("/api/v1/health", 1500, "Basic Pages health request timed out.\n" + output.slice(-12000));
      break;
    } catch (_) {
      // Wrangler may need more than one poll interval to bind its local server.
      // Keep retrying readiness probes instead of treating the first 1.5s timeout as fatal.
    }
  }
  if (!basicHealth) throw new Error("Pages Functions did not become ready.\n" + output.slice(-12000));
  assert.equal(basicHealth.response.status, 200);
  assert.equal(basicHealth.body.status, "ok");
  assert.equal(basicHealth.body.runtime, "Cloudflare Pages Functions");

  let sdkHealth;
  try {
    sdkHealth = await requestJson(
      "/api/v1/health?sdk=1",
      8000,
      "Pages Function did not return within 8 seconds while initializing the WASM SDK.\n" + output.slice(-12000)
    );
  } catch (error) {
    throw new Error(String(error.message || error) + "\nWrangler output:\n" + output.slice(-12000));
  }
  if (!sdkHealth.response.ok) {
    throw new Error("WASM SDK health endpoint returned HTTP " + sdkHealth.response.status + ": " +
      JSON.stringify(sdkHealth.body) + "\nWrangler output:\n" + output.slice(-12000));
  }
  assert.equal(sdkHealth.body.sdk, "ready", "openhongguo WASM SDK did not initialize in the Pages runtime");
  assert.equal(sdkHealth.body.sdkBuild.repository, "xiaobei206/openhongguo");
assert.equal(sdkHealth.body.sdkBuild.ref, "v1.1.0");
assert.equal(sdkHealth.body.sdkBuild.commit, "a2f0299e02a2a7a83d2a70de2ba3cff377d3c9a9");
assert.equal(sdkHealth.body.sdkBuild.miniReelPlaybackIdentity, true);
assert.equal(sdkHealth.body.sdkBuild.miniReelIdentityTTLHours, 2);
  assert.match(sdkHealth.body.sdkBuild.commit, /^[a-f0-9]{40}$/);
  assert.equal(sdkHealth.body.sdkBuild.playbackFallback, "video_tab");
  assert.equal(sdkHealth.body.sdkBuild.deviceActivation, true);
  assert.equal(sdkHealth.body.sdkBuild.deviceHeartbeat, true);
  assert.equal(sdkHealth.body.sdkBuild.serverIssuedEGDI, true);

  const prefetchResponse = await withTimeout(fetch(base + "/api/v1/prefetch", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ episodeIds: ["smoke-episode-1", "smoke-episode-2"], edgePrefetchCount: 0, mediaWarmCount: 0 })
  }), 2500, "Pages zero-prefetch smoke timed out.\\n" + output.slice(-12000));
  const prefetchBody = await prefetchResponse.json();
  assert.equal(prefetchResponse.status, 200);
  assert.equal(prefetchBody.requested, 0);
  assert.equal(prefetchBody.ready, 0);
  assert.equal(prefetchBody.mediaWarmRequested, 0);
  assert.ok(prefetchResponse.headers.get("X-BXG-Trace-ID"));
  console.log("Pages Functions runtime smoke test passed.");
  console.log("WASM SDK initialized successfully without issuing upstream requests.");
} finally {
  const killProcessGroup = signal => {
    try {
      if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch (_) {
      // The process or process group may already have exited.
    }
  };
  const exited = () => new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once("exit", resolve);
  });
  killProcessGroup("SIGTERM");
  await Promise.race([exited(), delay(1500)]);
  // Also terminate descendants such as Wrangler/workerd if npx exited first.
  killProcessGroup("SIGKILL");
  await Promise.race([exited(), delay(1000)]);
}
