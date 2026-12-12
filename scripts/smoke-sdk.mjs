import assert from "node:assert/strict";
import { createClient, memoryProfileStore } from "openhongguo";
import { openhongguoBuild } from "../node_modules/openhongguo/bxg-build-info.js";

assert.equal(openhongguoBuild.repository, "xiaobei206/openhongguo");
assert.equal(openhongguoBuild.ref, "v1.1.0");
assert.equal(openhongguoBuild.commit, "a2f0299e02a2a7a83d2a70de2ba3cff377d3c9a9");
assert.match(openhongguoBuild.commit, /^[a-f0-9]{40}$/);
assert.equal(openhongguoBuild.playbackFallback, "video_tab");
assert.equal(openhongguoBuild.deviceActivation, true);
assert.equal(openhongguoBuild.deviceHeartbeat, true);
assert.equal(openhongguoBuild.serverIssuedEGDI, true);
assert.equal(openhongguoBuild.miniReelPlaybackIdentity, true);
assert.equal(openhongguoBuild.miniReelIdentityTTLHours, 2);

let transportCalls = 0;
const makeClient = () => createClient({
  profile: memoryProfileStore(),
  transport: async () => {
    transportCalls++;
    throw new Error("BXG_NODE_WASM_PROBE");
  },
  retryAttempts: 1,
  deviceResets: 0
});
const clients = await Promise.all(Array.from({ length: 4 }, makeClient));
for (const client of clients) {
  assert.equal(typeof client.discover, "function");
  assert.equal(typeof client.search, "function");
  assert.equal(typeof client.resolvePlayback, "function");
}

// Exercise separate clients concurrently on one Go/WASM runtime. The SDK
// wraps transport errors; assert every JS callback is reached and that no
// client reports an exited Go program.
const outcomes = await Promise.all(clients.map(async (client) => {
  await assert.rejects(
    client.discover({ channel: "推荐" }),
    (error) => {
      assert.doesNotMatch(String(error?.message || error), /Go program has already exited|reading ['"]exports['"]/i);
      return true;
    }
  );
  return true;
}));
assert.equal(outcomes.length, 4);
assert.ok(transportCalls >= 4, "SDK did not invoke all concurrent mock JavaScript transport callbacks");
console.log("openhongguo 自有源码构建通过：" + openhongguoBuild.commit + "；video_tab / 设备激活 / EGDI 元数据已验证。");
console.log("openhongguo WASM 连续调用测试通过：同一 Go runtime 完成两次 JS transport 回调。");
