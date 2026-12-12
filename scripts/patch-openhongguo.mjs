import { readFile, writeFile } from "node:fs/promises";

const path = "node_modules/openhongguo/index.js";
let source = (await readFile(path, "utf8")).replace(/\r\n/g, "\n");
const requireLine = "require(join(here, 'dist', 'wasm_exec.js')); // 定义 globalThis.Go";
const loadRuntimeLine = "function loadRuntime() {";
const patchedLoadRuntime = `function loadRuntime() {
  // Recreate the Go runtime if the current isolate already marked it exited.
  const previousGo = globalThis.__BXG_OPENHONGGUO_GO;
  if (previousGo?.exited || globalThis.__BXG_OPENHONGGUO_STATE?.exited) {
    if (previousGo) previousGo.exited = true;
    runtime = undefined;
    delete globalThis.__openhongguo;
  }`;
const runtimeLine = "const go = new globalThis.Go();";
const patchedRuntime = `const go = new globalThis.Go();
    globalThis.__BXG_OPENHONGGUO_GO = go;
    globalThis.__BXG_OPENHONGGUO_GENERATION = (Number(globalThis.__BXG_OPENHONGGUO_GENERATION) || 0) + 1;
    globalThis.__BXG_OPENHONGGUO_STATE = {
      generation: globalThis.__BXG_OPENHONGGUO_GENERATION,
      startedAt: Date.now(), exited: false, runStatus: "starting",
      instantiateResultKind: "pending", instanceHasExports: false, error: ""
    };`;
const runLine = "go.run(instance); // Go 的 main 一直挂起，不会返回";
const patchedRun = `const runPromise = go.run(instance);
    if (globalThis.__BXG_OPENHONGGUO_GO === go) {
      const previousState = globalThis.__BXG_OPENHONGGUO_STATE || {};
      globalThis.__BXG_OPENHONGGUO_STATE = { ...previousState, runStatus: "running" };
    }
    Promise.resolve(runPromise).then(() => {
      go.exited = true;
      if (globalThis.__BXG_OPENHONGGUO_GO === go) {
        const previousState = globalThis.__BXG_OPENHONGGUO_STATE || {};
        globalThis.__BXG_OPENHONGGUO_STATE = {
          ...previousState, generation: globalThis.__BXG_OPENHONGGUO_GENERATION,
          startedAt: previousState.startedAt || Date.now(), exited: true,
          runStatus: "resolved", exitedAt: Date.now(), error: ""
        };
      }
    }, (error) => {
      go.exited = true;
      if (globalThis.__BXG_OPENHONGGUO_GO === go) {
        const previousState = globalThis.__BXG_OPENHONGGUO_STATE || {};
        globalThis.__BXG_OPENHONGGUO_STATE = {
          ...previousState, generation: globalThis.__BXG_OPENHONGGUO_GENERATION,
          startedAt: previousState.startedAt || Date.now(), exited: true,
          runStatus: "rejected", exitedAt: Date.now(),
          error: String(error?.message || error).slice(0, 240)
        };
      }
    });`;
const patchedRequire = "if (!globalThis.Go) require(join(here, 'dist', 'wasm_exec.js')); // Pages imports wasm_exec.js statically; Node keeps the fallback";
const wasmLine = "const bytes = await readFile(join(here, 'dist', 'openhongguo.wasm'));";
const patchedWasm = "const bytes = globalThis.__BXG_OPENHONGGUO_WASM ?? await readFile(join(here, 'dist', 'openhongguo.wasm'));";
const instantiateLine = "const { instance } = await WebAssembly.instantiate(bytes, go.importObject);";
const patchedInstantiate = `const instantiated = await WebAssembly.instantiate(bytes, go.importObject);
    const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated?.instance;
    const instanceHasExports = !!(instance && instance.exports && typeof instance.exports === "object");
    if (globalThis.__BXG_OPENHONGGUO_GO === go) {
      const previousState = globalThis.__BXG_OPENHONGGUO_STATE || {};
      globalThis.__BXG_OPENHONGGUO_STATE = {
        ...previousState,
        instantiateResultKind: instantiated instanceof WebAssembly.Instance ? "instance" :
          instantiated && typeof instantiated === "object" && instantiated.instance ? "result-object" : "unexpected-result",
        instanceHasExports
      };
    }
    if (!instanceHasExports) {
      go.exited = true;
      throw new Error("openhongguo: WebAssembly.instantiate did not provide an Instance with exports");
    }`;


const runtimePromiseLine = `  })().catch((err) => {
    // Do not pin a rejected initialization promise for the lifetime of the process.
    runtime = undefined;
    throw err;
  });
  return runtime;`;
const patchedRuntimePromise = `  })().catch((error) => {
    const go = globalThis.__BXG_OPENHONGGUO_GO;
    if (go) go.exited = true;
    const previousState = globalThis.__BXG_OPENHONGGUO_STATE || {};
    globalThis.__BXG_OPENHONGGUO_STATE = {
      ...previousState,
      generation: Number(previousState.generation || globalThis.__BXG_OPENHONGGUO_GENERATION) || 0,
      startedAt: previousState.startedAt || Date.now(),
      exited: true, runStatus: "initialization-failed", exitedAt: Date.now(),
      error: String(error?.message || error).slice(0, 240)
    };
    delete globalThis.__openhongguo;
    runtime = undefined;
    throw error;
  });
  return runtime;`;

let changed = false;
for (const [original, replacement, description] of [
  [requireLine, patchedRequire, "wasm_exec loader"],
  [loadRuntimeLine, patchedLoadRuntime, "Go runtime recovery"],
  [runtimeLine, patchedRuntime, "Go runtime diagnostics"],
  [runLine, patchedRun, "Go runtime exit monitor"],
  [wasmLine, patchedWasm, "WASM binary loader"],
  [instantiateLine, patchedInstantiate, "WASM instantiation result"],
  [runtimePromiseLine, patchedRuntimePromise, "failed Go runtime initialization reset"]
]) {
  if (source.includes(replacement)) continue;
  if (source.includes(original)) {
    source = source.replace(original, replacement);
    changed = true;
  } else {
    throw new Error("openhongguo " + description + " changed; refusing to patch an unknown SDK version.");
  }
}
if (changed) await writeFile(path, source, "utf8");
console.log(changed ? "Patched openhongguo WASM loader for Pages Functions." : "openhongguo WASM loader already patched.");
