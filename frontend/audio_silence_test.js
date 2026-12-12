import { transcriptionBlob } from "./src/recorder.js";
import assert from "node:assert/strict";
import { isClearlySilentAudio, recordingIsClearlySilent } from "./src/utils/audioSilence.js";

function buffer(samples) {
  return { numberOfChannels: 1, length: samples.length, getChannelData: () => samples };
}

assert.equal(isClearlySilentAudio(buffer(new Float32Array(16000))), true);
assert.equal(isClearlySilentAudio(buffer(new Float32Array(16000).fill(0.0001))), true);
assert.equal(isClearlySilentAudio(buffer(new Float32Array(16000).fill(0.004))), false);
assert.equal(isClearlySilentAudio(buffer(Float32Array.from([0, Number.NaN]))), false);
assert.equal(isClearlySilentAudio(null), false);

globalThis.window = {};
assert.equal(await recordingIsClearlySilent({ arrayBuffer: async () => new ArrayBuffer(1) }), false);
let closed = 0;
window.AudioContext = class {
  state = "running";
  async decodeAudioData() { return buffer(new Float32Array(16000)); }
  async close() { closed += 1; }
};
assert.equal(await recordingIsClearlySilent({ arrayBuffer: async () => new ArrayBuffer(1) }), true);
assert.equal(closed, 1);
window.AudioContext = class {
  state = "running";
  async decodeAudioData() { throw new Error("unsupported codec"); }
  async close() { closed += 1; }
};
assert.equal(await recordingIsClearlySilent({ arrayBuffer: async () => new ArrayBuffer(1) }), false);
assert.equal(closed, 2);

// A WebM without duration metadata needs a seekable upload, not a renamed file.
const webm = new Blob(["test"], { type: "audio/webm;codecs=opus" });
const decoded = { ...buffer(new Float32Array(48000).fill(0.15)), sampleRate: 48000 };
window.AudioContext = class {
  async decodeAudioData() { return decoded; }
  async close() { closed += 1; }
};
let upload;
assert.equal(await recordingIsClearlySilent(webm, audio => { upload = transcriptionBlob(webm, audio); }), false);
assert.equal(upload.type, "audio/wav");
const header = new DataView(await upload.arrayBuffer());
assert.equal(header.getUint32(24, true), 16000);
assert.equal(header.getUint32(40, true), 32000);
assert.equal(header.byteLength, 32044);
assert.ok(header.getInt16(44, true) > 0);
assert.equal(transcriptionBlob(webm, null), webm);
assert.equal(transcriptionBlob(upload, decoded), upload);

console.log("Conservative audio silence checks passed.");
