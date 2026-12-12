import { probeDirectMediaMetadata, runClearKeyEmeMatrix } from "./cenc-probe.js?v=0.1.64";

function bytesToBase64URL(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function buildClearKeyResponse(message, keyHex) {
  if (typeof keyHex !== "string" || !/^[0-9a-fA-F]{32}$/.test(keyHex)) {
    throw new TypeError("CENC key must be 16 bytes in hexadecimal form.");
  }
  let request;
  try {
    const text = typeof message === "string" ? message : new TextDecoder().decode(message);
    request = JSON.parse(text);
  } catch {
    throw new Error("浏览器的 ClearKey 请求不是有效 JSON。");
  }
  if (!request || !Array.isArray(request.kids) || request.kids.length === 0) {
    throw new Error("浏览器没有提供可用的 CENC KID。");
  }
  const key = new Uint8Array(keyHex.match(/../g).map((part) => parseInt(part, 16)));
  const keys = request.kids.map((kid) => ({ kty: "oct", kid: String(kid), k: bytesToBase64URL(key) }));
  return new TextEncoder().encode(JSON.stringify({ keys, type: "temporary" }));
}

export function buildKeyIdsInitData(kidsHex) {
  if (!Array.isArray(kidsHex)) throw new TypeError("CENC KIDs must be provided as an array.");
  const normalized = [...new Set(kidsHex.map((value) => String(value || "").toLowerCase()).filter((value) => /^[0-9a-f]{32}$/.test(value)))];
  if (!normalized.length) throw new TypeError("A valid 16-byte default KID is required for keyids init data.");
  const kids = normalized.map((kid) => {
    const bytes = new Uint8Array(kid.match(/../g).map((part) => parseInt(part, 16)));
    return bytesToBase64URL(bytes);
  });
  return new TextEncoder().encode(JSON.stringify({ kids }));
}

function readUint32BE(bytes, offset) {
  return (((bytes[offset] << 24) >>> 0) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
}
function asciiAt(bytes, offset, length = 4) {
  if (offset < 0 || offset + length > bytes.length) return "";
  return Array.from(bytes.subarray(offset, offset + length), (value) => String.fromCharCode(value)).join("");
}
export function summarizeIsoBmff(bytes) {
  const topLevelBoxTypes = [];
  const topLevelBoxes = [];
  let offset = 0;
  for (let count = 0; count < 12 && offset + 8 <= bytes.length; count++) {
    const size = readUint32BE(bytes, offset);
    const type = asciiAt(bytes, offset + 4, 4);
    if (type.length !== 4 || !Array.from(type).every((value) => value.charCodeAt(0) >= 32 && value.charCodeAt(0) <= 126)) break;
    topLevelBoxTypes.push(type);
    topLevelBoxes.push(type + ":" + (size === 1 ? "extended" : size === 0 ? "to-eof" : String(size)));
    if (size === 0 || size === 1 || size < 8 || offset + size > bytes.length) break;
    offset += size;
  }
  const majorBrand = topLevelBoxTypes[0] === "ftyp" ? asciiAt(bytes, 8, 4) : "";
  const markerNames = ["ftyp","moov","mdat","moof","styp","sidx","sinf","schm","tenc","pssh","encv","enca"];
  const boxMarkersSeen = markerNames.filter((name) => {
    const needle = Array.from(name, (value) => value.charCodeAt(0));
    for (let start = 0; start <= bytes.length - needle.length; start++) {
      let match = true;
      for (let index = 0; index < needle.length; index++) if (bytes[start + index] !== needle[index]) { match = false; break; }
      if (match) return true;
    }
    return false;
  });
  const codecMarkers = ["avc1","avc3","hvc1","hev1","av01","vp09","mp4a","mp4v"];
  const codecMarkersSeen = codecMarkers.filter((name) => {
    const needle = Array.from(name, (value) => value.charCodeAt(0));
    for (let start = 0; start <= bytes.length - needle.length; start++) {
      let match = true;
      for (let index = 0; index < needle.length; index++) if (bytes[start + index] !== needle[index]) { match = false; break; }
      if (match) return true;
    }
    return false;
  });
  return {
    sampleBytes: bytes.length,
    firstBoxType: topLevelBoxTypes[0] || "",
    majorBrand,
    topLevelBoxTypes: topLevelBoxTypes.join(","),
    topLevelBoxes: topLevelBoxes.join(","),
    boxMarkersSeen: boxMarkersSeen.join(","),
    codecMarkersSeen: codecMarkersSeen.join(","),
    isoBmffLikely: topLevelBoxTypes[0] === "ftyp" || topLevelBoxTypes[0] === "styp"
  };
}

const VIDEO_CODECS = {
  h264: ["avc1.42E01E", "avc1.4D401F", "avc1.640028"],
  avc: ["avc1.42E01E", "avc1.4D401F", "avc1.640028"],
  h265: ["hvc1.1.6.L93.B0", "hev1.1.6.L93.B0"],
  hevc: ["hvc1.1.6.L93.B0", "hev1.1.6.L93.B0"],
  bytevc1: ["hvc1.1.6.L93.B0", "hev1.1.6.L93.B0"],
  av1: ["av01.0.04M.08"],
  vp9: ["vp09.00.10.08"]
};

export function codecCapabilityBasis(codec) {
  const tokens = String(codec || "").trim().replace(/["']/g, "").split(/[,\s;]+/).filter(Boolean);
  if (tokens.some((token) => /^(avc1|avc3|hvc1|hev1|av01|vp09|mp4v|mp4a|ac-3|ec-3|ac-4|alac)\./i.test(token))) return "explicit-rfc6381";
  if (tokens.some((token) => VIDEO_CODECS[token.toLowerCase()] || token.toLowerCase() === "aac")) return "mapped-alias";
  return "fallback-default";
}
export function summarizeCodecSupport(video, configuration, mediaSourceCtor = null) {
  const summarize = (capabilities, method) => capabilities.map(({ contentType }) => {
    let result = "unavailable";
    try {
      if (method === "canPlayType") {
        if (video && typeof video.canPlayType === "function") result = String(video.canPlayType(contentType) || "unsupported");
      } else if (mediaSourceCtor && typeof mediaSourceCtor.isTypeSupported === "function") {
        result = String(mediaSourceCtor.isTypeSupported(contentType));
      }
    } catch (error) {
      result = "error:" + String(error && error.name || "Error");
    }
    return contentType + "=" + result;
  }).join("|");
  return {
    videoCanPlayType: summarize(configuration.videoCapabilities || [], "canPlayType"),
    audioCanPlayType: summarize(configuration.audioCapabilities || [], "canPlayType"),
    videoMediaSourceSupport: summarize(configuration.videoCapabilities || [], "mediaSource"),
    audioMediaSourceSupport: summarize(configuration.audioCapabilities || [], "mediaSource")
  };
}
const DEFAULT_VIDEO_CODECS = ["avc1.42E01E"];
const DEFAULT_AUDIO_CODECS = ["mp4a.40.2"];
export function buildClearKeyConfiguration(stream = {}, options = {}) {
  const rawCodec = String(stream && stream.codec || "").trim();
  const tokens = rawCodec.replace(/["']/g, "").split(/[,\s;]+/).filter(Boolean);
  const videoCodecs = [];
  const audioCodecs = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (/^(avc1|avc3|hvc1|hev1|av01|vp09|mp4v)\./i.test(token)) {
      videoCodecs.push(token);
    } else if (/^(mp4a|ac-3|ec-3|ac-4|alac)\./i.test(token)) {
      audioCodecs.push(token);
    } else if (VIDEO_CODECS[lower]) {
      videoCodecs.push(...VIDEO_CODECS[lower]);
    } else if (lower === "aac") {
      audioCodecs.push("mp4a.40.2");
    }
  }
  const uniqueVideo = [...new Set(videoCodecs.length ? videoCodecs : DEFAULT_VIDEO_CODECS)];
  const uniqueAudio = [...new Set(audioCodecs.length ? audioCodecs : DEFAULT_AUDIO_CODECS)];
  const audioProtectionState = String(options.audioProtectionState || stream.audioProtectionState || "unknown");
  const configuration = {
    initDataTypes: ["cenc", "keyids"],
    sessionTypes: ["temporary"],
    videoCapabilities: uniqueVideo.map((codec) => ({contentType: 'video/mp4; codecs="' + codec + '"'}))
  };
  // EME capabilities describe protected media. Do not register a known-clear AAC track as encrypted.
  // Unknown/protected tracks retain the conservative existing negotiation behavior.
  if (audioProtectionState !== "clear") {
    configuration.audioCapabilities = uniqueAudio.map((codec) => ({contentType: 'audio/mp4; codecs="' + codec + '"'}));
  }
  return configuration;
}
async function readBoundedPrefix(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== "function") return new Uint8Array(0);
  const reader=response.body.getReader();const chunks=[];let total=0;
  try {
    while(total<maxBytes){
      const part=await reader.read();if(part.done||!part.value)break;
      const value=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value);
      const count=Math.min(value.byteLength,maxBytes-total);
      if(count>0){chunks.push(value.subarray(0,count));total+=count;}
      if(count<value.byteLength)break;
    }
  } finally { try{await reader.cancel();}catch{} }
  const result=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
  return result;
}
export async function probeDirectMediaCors(mediaURL, options = {}) {
  const target=new URL(mediaURL);
  if(target.protocol!=="https:"||target.username||target.password)return {corsAccessible:false,failureClass:"unsafe-url"};
  const fetchImpl=typeof options.fetchImpl==="function"?options.fetchImpl:fetch;
  const requestedTimeout=Number(options.timeoutMs);
  const timeoutMs=Number.isFinite(requestedTimeout)?Math.min(8000,Math.max(500,requestedTimeout)):3500;
  const maxSampleBytes=64*1024;const controller=new AbortController();let timer=null;
  try{
    timer=setTimeout(()=>controller.abort(),timeoutMs);
    const response=await fetchImpl(target.href,{method:"GET",mode:"cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",headers:{Range:"bytes=0-65535"},signal:controller.signal});
    let responseHost=target.hostname;try{responseHost=new URL(response.url||target.href).hostname;}catch{}
    const contentRange=response.headers&&response.headers.get?String(response.headers.get("content-range")||""):"";
    const contentRangeMatch=contentRange.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
    const rangeStart=contentRangeMatch?Number(contentRangeMatch[1]):-1;
    const rangeEnd=contentRangeMatch?Number(contentRangeMatch[2]):-1;
    const totalBytes=contentRangeMatch?Number(contentRangeMatch[3]):0;
    const httpFailureClass=response.status===403?"upstream-forbidden":response.status>=400?"upstream-http-error":response.status>=200&&response.status<300?"http-ok":"unexpected-http-status";
    let sample=new Uint8Array(0);let sampleReadErrorName="";
    if(response.status===206){try{sample=await readBoundedPrefix(response,maxSampleBytes);}catch(error){sampleReadErrorName=String(error&&error.name||"Error");}}
    const mediaSummary=summarizeIsoBmff(sample);
    const rangeBoundsValid=!!contentRangeMatch&&rangeStart===0&&rangeEnd>=0&&rangeEnd<maxSampleBytes&&totalBytes>rangeEnd;
    const result={
      corsAccessible:true,httpStatus:response.status,httpFailureClass,responseHost,referrerPolicy:"no-referrer",responseType:String(response.type||""),
      contentType:response.headers&&response.headers.get?String(response.headers.get("content-type")||""):"",
      contentRange,contentRangeVisible:!!contentRange,
      contentLength:response.headers&&response.headers.get?String(response.headers.get("content-length")||""):"",
      acceptRanges:response.headers&&response.headers.get?String(response.headers.get("accept-ranges")||""):"",
      rangeHonored:response.status===206&&(!contentRange||rangeBoundsValid),rangeBoundsValid:contentRange?rangeBoundsValid:null,
      totalBytes:totalBytes>0?totalBytes:null,...mediaSummary
    };
    if(sampleReadErrorName)result.sampleReadErrorName=sampleReadErrorName;
    try{if(response.body&&typeof response.body.cancel==="function")await response.body.cancel();}catch{}
    return result;
  }catch(error){
    return {corsAccessible:false,failureClass:error&&error.name==="AbortError"?"timeout-or-aborted":error&&error.name==="TypeError"?"cors-or-network-failure":"probe-failed",errorName:String(error&&error.name||"Error")};
  }finally{if(timer!==null)clearTimeout(timer);controller.abort();}
}

const emeMatrixCache = new Map();

export async function startClearKeyPlayback(video, options) {
  const stream=options&&options.stream;const keyHex=options&&options.keyHex;
  const report=(detail)=>{try{if(typeof options.onDiagnostic==="function")options.onDiagnostic(detail);}catch{}};
  let stage="validate-options";let mediaKeys=null;let onEncrypted=null;let onWaitingForKey=null;let disposed=false;const sessions=new Set();const seenInitData=new Set();
  const reportStage=(name,state)=>report({type:"init-stage",stage:name,state});
  const runStage=async(name,operation)=>{stage=name;reportStage(name,"started");const value=await operation();reportStage(name,"completed");return value;};
  try{
    if(!video||!stream||!stream.url)throw new TypeError("播放元素或媒体地址缺失。");
    video.crossOrigin = "anonymous";
    if(typeof navigator==="undefined"||typeof navigator.requestMediaKeySystemAccess!=="function"){stage="check-eme-support";throw new Error("当前浏览器不支持 EME，无法播放受保护的视频。");}
    let metadata = null;
    try{metadata=await runStage("probe-initialization-metadata",()=>probeDirectMediaMetadata(stream.url,{timeoutMs:2500,maxMoovBytes:2*1024*1024}));}
    catch(error){metadata={ok:false,failureClass:"probe-exception",errorName:String(error&&error.name||"Error"),rangeRequests:0};}
    report({type:"media-metadata-probe",cacheHit:false,result:metadata});
    const actualVideoCodec=metadata&&metadata.ok&&metadata.hvcCValid?metadata.videoCodecString:"";
    const actualAudioCodec=metadata&&metadata.ok?metadata.audioCodecString:"";
    const actualAudioProtectionState=metadata&&metadata.ok?String(metadata.audioProtectionState||"unknown"):"unknown";
    const resolvedStream=actualVideoCodec?{...stream,codec:actualVideoCodec+(actualAudioCodec?","+actualAudioCodec:"")}:stream;
    if(actualVideoCodec)report({type:"codec-source-selected",source:"hvcC",videoCodec:actualVideoCodec,audioCodec:actualAudioCodec,videoScheme:metadata.videoScheme||""});
    const matrixKey=[metadata&&metadata.responseHost||"",actualVideoCodec||String(stream.codec||""),actualAudioCodec||"mp4a.40.2",actualAudioProtectionState].join("|");
    const fallbackConfiguration=buildClearKeyConfiguration(stream,{audioProtectionState:actualAudioProtectionState});
    const reportMatrixResults=(items,cacheHit)=>{
      for(const item of items)report({type:"eme-probe-case",...item,cacheHit});
      report({type:"eme-probe-summary",caseCount:items.length,passed:items.filter(x=>x.ok===true).length,rejected:items.filter(x=>x.ok===false).length,skipped:items.filter(x=>x.skipped).length,cacheHit});
    };
    const startMatrixDiagnostic=()=>{
      const cached=emeMatrixCache.get(matrixKey);
      if(cached){reportStage("eme-capability-matrix-cache","completed");reportMatrixResults(cached,true);return;}
      reportStage("eme-capability-matrix","started");
      runClearKeyEmeMatrix({navigatorImpl:navigator,videoCodec:actualVideoCodec,audioCodec:actualAudioCodec,audioProtectionState:actualAudioProtectionState,fallbackVideoCapabilities:fallbackConfiguration.videoCapabilities,fallbackAudioCapabilities:fallbackConfiguration.audioCapabilities}).then((items)=>{
        emeMatrixCache.set(matrixKey,items);
        if(disposed)return;
        reportMatrixResults(items,false);
        reportStage("eme-capability-matrix","completed");
      }).catch((error)=>{
        if(!disposed)report({type:"eme-probe-error",errorName:String(error&&error.name||"Error")});
      });
    };
    const emeConfiguration=buildClearKeyConfiguration(resolvedStream,{audioProtectionState:actualAudioProtectionState});
    const capabilityBasis=actualVideoCodec?"hvcC-derived":codecCapabilityBasis(stream.codec);
    const mediaSourceCtor=typeof MediaSource!=="undefined"?MediaSource:null;
    const codecSupport=summarizeCodecSupport(video,emeConfiguration,mediaSourceCtor);
    const audioProbeSupport=summarizeCodecSupport(video,buildClearKeyConfiguration(resolvedStream,{audioProtectionState:"protected"}),mediaSourceCtor);
    report({
      type:"eme-config",
      codec:String(resolvedStream.codec||"").slice(0,120),
      capabilityBasis,
      audioProtectionState:actualAudioProtectionState,
      audioCapabilityPolicy:actualAudioProtectionState==="clear"?"omit-clear-audio-track":"retain-capability-when-protected-or-unknown",
      videoCapabilities:emeConfiguration.videoCapabilities.map((item)=>item.contentType).join("|"),
      audioCapabilities:(emeConfiguration.audioCapabilities||[]).map((item)=>item.contentType).join("|")
    });
    report({type:"codec-support",codec:String(stream.codec||"").slice(0,80),capabilityBasis,audioProtectionState:actualAudioProtectionState,...codecSupport,
      audioTrackCanPlayType:audioProbeSupport.audioCanPlayType,
      audioTrackMediaSourceSupport:audioProbeSupport.audioMediaSourceSupport});
    const access=await runStage("requestMediaKeySystemAccess",()=>navigator.requestMediaKeySystemAccess("org.w3.clearkey",[emeConfiguration]));
    mediaKeys=await runStage("createMediaKeys",()=>access.createMediaKeys());
    await runStage("setMediaKeys",()=>video.setMediaKeys(mediaKeys));
    const kidCountFromMessage=(message)=>{
      try{
        const text=typeof message==="string"?message:new TextDecoder().decode(message);
        const request=JSON.parse(text);
        return Array.isArray(request&&request.kids)?request.kids.length:0;
      }catch{return null;}
    };
    const requestLicenseForInitData=async(initDataType,initData,source)=>{
      if(disposed)return false;
      const initDataBytes=new Uint8Array(initData||new ArrayBuffer(0));
      const initDataKey=String(initDataType||"")+":"+bytesToBase64URL(initDataBytes);
      if(seenInitData.has(initDataKey)){
        report({type:"encrypted-duplicate",initDataType,initDataBytes:initDataBytes.byteLength,source});
        return false;
      }
      seenInitData.add(initDataKey);
      const session=mediaKeys.createSession("temporary");sessions.add(session);
      session.addEventListener("keystatuseschange",()=>{
        if(disposed)return;
        const statusNames=[];
        for(const [,status] of session.keyStatuses){const name=String(status);if(!statusNames.includes(name))statusNames.push(name);}
        report({type:"eme-keystatuseschange",keyCount:session.keyStatuses.size,statusNames:statusNames.slice(0,8)});
      });
      session.addEventListener("message",(messageEvent)=>{
        if(disposed)return;
        const kidCount=kidCountFromMessage(messageEvent.message);
        report({type:"eme-message",messageType:String(messageEvent.messageType||""),kidCount,source});
        Promise.resolve().then(async()=>{
          const license=buildClearKeyResponse(messageEvent.message,keyHex);
          await session.update(license);
          report({type:"eme-license-updated",kidCount,source});
        }).catch((error)=>{
          report({type:"license-error",errorName:String(error&&error.name||"Error"),source});
          video.dispatchEvent(new CustomEvent("bxg-playback-error",{detail:String(error&&error.message?error.message:error)}));
        });
      });
      await session.generateRequest(initDataType,initData);
      report({type:"license-session-requested",initDataType,initDataBytes:initDataBytes.byteLength,source});
      return true;
    };
    const encrypted=async(event)=>{
      if(disposed)return;
      const initDataType=String(event.initDataType||"");
      const initData=event.initData?new Uint8Array(event.initData):new Uint8Array(0);
      report({type:"encrypted",initDataType,initDataBytes:initData.byteLength});
      await requestLicenseForInitData(initDataType,initData,"encrypted-event");
    };
    onEncrypted=(event)=>{encrypted(event).catch((error)=>{
      report({type:"encrypted-error",errorName:String(error&&error.name||"Error")});
      video.dispatchEvent(new CustomEvent("bxg-playback-error",{detail:String(error&&error.message?error.message:error)}));
    });};
    video.addEventListener("encrypted",onEncrypted);
    onWaitingForKey=()=>{if(!disposed)report({type:"waitingforkey"});};
    video.addEventListener("waitingforkey",onWaitingForKey);
    if(metadata&&metadata.ok&&metadata.hasPssh===false){
      const fallbackKids=[];
      const fallbackKidTracks=[];
      const addProtectedTrackKid=(track,kid,isProtected,tencValid)=>{
        const value=String(kid||"").toLowerCase();
        if(isProtected===1&&tencValid===true&&/^[0-9a-f]{32}$/.test(value)){
          if(!fallbackKids.includes(value))fallbackKids.push(value);
          if(!fallbackKidTracks.includes(track))fallbackKidTracks.push(track);
        }
      };
      addProtectedTrackKid("video",metadata.videoDefaultKid,metadata.defaultIsProtected,metadata.tencValid);
      addProtectedTrackKid("audio",metadata.audioDefaultKid,metadata.audioDefaultIsProtected,metadata.audioTencValid);
      if(fallbackKids.length){
        await runStage("synthesize-keyids-init-data",async()=>{
          await requestLicenseForInitData("keyids",buildKeyIdsInitData(fallbackKids),"tenc-default-kids");
        });
        report({
          type:"keyids-fallback",state:"requested",reason:"missing-pssh",kidCount:fallbackKids.length,
          kidTracks:fallbackKidTracks.join(","),
          videoAudioDefaultKidMatch:metadata.videoAudioDefaultKidMatch??null
        });
      }else{
        report({
          type:"keyids-fallback",state:"skipped",reason:"missing-protected-track-default-kids",kidCount:0,
          kidTracks:"",videoAudioDefaultKidMatch:metadata.videoAudioDefaultKidMatch??null
        });
      }
    }
    startMatrixDiagnostic();
    await runStage("assign-media-source",async()=>{video.src=stream.url;video.load();});
    if(options.playOnStart!==false){
      reportStage("initial-play","started");
      try{
        const playPromise=video.play();
        if(playPromise&&typeof playPromise.then==="function"){
          Promise.resolve(playPromise).then(()=>{
            if(!disposed)reportStage("initial-play","completed");
          }).catch((error)=>{
            if(disposed)return;
            report({type:"initial-play-error",errorName:String(error&&error.name||"Error")});
            if(!error||error.name!=="AbortError")video.dispatchEvent(new CustomEvent("bxg-playback-error",{detail:String(error&&error.message?error.message:error)}));
          });
        }else reportStage("initial-play","completed");
      }catch(error){
        report({type:"initial-play-error",errorName:String(error&&error.name||"Error")});
        if(!error||error.name!=="AbortError")video.dispatchEvent(new CustomEvent("bxg-playback-error",{detail:String(error&&error.message?error.message:error)}));
      }
    }
    return async()=>{
      disposed=true;if(onEncrypted)video.removeEventListener("encrypted",onEncrypted);
      if(onWaitingForKey)video.removeEventListener("waitingforkey",onWaitingForKey);
      seenInitData.clear();
      for(const session of sessions){try{await session.close();}catch{}}
      sessions.clear();try{await video.setMediaKeys(null);}catch{}
      video.pause();video.removeAttribute("src");video.load();
    };
  }catch(error){
    report({type:"init-error",stage,errorName:String(error&&error.name||"Error")});
    if(onEncrypted)video.removeEventListener("encrypted",onEncrypted);
    if(onWaitingForKey&&video)video.removeEventListener("waitingforkey",onWaitingForKey);
    seenInitData.clear();
    for(const session of sessions){try{await session.close();}catch{}}
    sessions.clear();if(mediaKeys&&video){try{await video.setMediaKeys(null);}catch{}}
    throw error;
  }
}

export async function startDirectPlayback(video, stream) {
  if (!video || !stream || !stream.url) throw new TypeError("播放元素或媒体地址缺失。");
  video.crossOrigin = "anonymous";
  video.src = stream.url;
  video.load();
  await video.play();
  return async () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}
