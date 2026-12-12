import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { sendTelemetryEvent, transcribeAudio } from "../api.js";
import { createBrowserSpeechTranscriber } from "../browserSpeechTranscriber.js";
import { createAnswerRecorder, transcriptionBlob, WavRecorder } from "../recorder.js";
import { recordingIsClearlySilent } from "../utils/audioSilence.js";
import { transcriptionRecovery } from "../utils/errors.js";
import { usePagehideCleanup, useRecordingTimer } from "./useBrowserEffects.js";

// Recording pipeline (kept from V3, proven on iOS / Android / WeChat):
//   recorder (MediaRecorder → WAV fallback)
//   + browser SpeechRecognition fast path (not on iOS)
//   → silence check → trust check → server transcription fallback.
// V4 changes: no "review before send" step, live caption callback,
// auto-stop at `maxSeconds`, and the last recording can be played back.

function recordTranscriptionDiagnostic(details) {
  if (typeof window === "undefined") return;
  const diagnostic = { at: new Date().toISOString(), ...details };
  window.__victoriaLastTranscription = diagnostic;
  window.__victoriaTranscriptionHistory = [...(window.__victoriaTranscriptionHistory || []), diagnostic].slice(-10);
  sendTelemetryEvent("transcription", diagnostic);
}

function countTranscriptWords(text) {
  return (text.match(/[A-Za-z']+/g) || []).length;
}

export function shouldTrustBrowserTranscript(text, duration) {
  const words = countTranscriptWords(text);
  if (!text.trim() || words === 0) return false;
  if (duration >= 2.5 && words < 3) return false;
  if (duration >= 5 && words < 5) return false;
  return true;
}

async function startPreferredRecorder(attempt) {
  const signal = attempt.controller.signal;
  attempt.recorder = createAnswerRecorder({ targetSampleRate: 16000 });
  try {
    await attempt.recorder.start(signal);
  } catch (error) {
    attempt.recorder.cleanup();
    if (signal.aborted || attempt.recorder.kind !== "media" || !String(error?.message || "").includes("compressed audio")) {
      throw error;
    }
    attempt.recorder = new WavRecorder({ targetSampleRate: 16000 });
    await attempt.recorder.start(signal);
    recordTranscriptionDiagnostic({ stage: "recorder-fallback", from: "media", to: "wav", reason: error.message });
  }
}

async function serverTranscribe(result, source, signal) {
  const started = Date.now();
  const upload = result.uploadBlob || result.blob;
  const transcription = await transcribeAudio(upload, signal);
  if (signal.aborted) return "";
  const text = (transcription.text || "").trim();
  if (!text) throw new Error("No clear speech was detected.");
  recordTranscriptionDiagnostic({
    stage: "transcription-completed", source, serverTotalMs: Date.now() - started,
    stt_duration_ms: transcription.stt_duration_ms || transcription.elapsed_ms || null,
    recorderType: result.recorderType || "unknown", blobSize: upload.size, duration: result.duration,
  });
  return text;
}

export function useAnswerRecording({ session, retakeTurnId, onTranscribed, onError, maxSeconds = 0 }) {
  const [phase, setPhase] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const [liveCaption, setLiveCaption] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [lastRecordingUrl, setLastRecordingUrl] = useState("");
  const active = useRef(null);
  const playbackUrl = useRef("");
  const startedAtRef = useRef(0);
  const recording = phase === "recording";
  useRecordingTimer(recording, startedAtRef, setElapsed);

  const discard = useCallback(() => {
    const attempt = active.current;
    active.current = null;
    if (attempt) {
      attempt.controller.abort();
      attempt.speech?.cancel();
      attempt.recorder?.cleanup();
    }
    if (playbackUrl.current) URL.revokeObjectURL(playbackUrl.current);
    playbackUrl.current = "";
  }, []);

  const resetRecording = useCallback(() => {
    discard();
    setLastRecordingUrl("");
    setCanRetry(false);
    setPhase("idle");
    setElapsed(0);
    setLiveCaption("");
  }, [discard]);

  // Each submitted question gets a new session object. A retake has its own owner.
  useLayoutEffect(() => {
    resetRecording();
    return discard;
  }, [session, retakeTurnId, discard, resetRecording]);
  usePagehideCleanup(resetRecording);

  const fail = (attempt, error, stage) => {
    if (attempt.controller.signal.aborted) return;
    attempt.speech?.cancel();
    attempt.recorder?.cleanup();
    attempt.phase = "idle";
    setPhase("idle");
    recordTranscriptionDiagnostic({ stage: "transcription-failed", source: stage, error: String(error?.message || error) });
    const recovery = transcriptionRecovery(error);
    const retry = Boolean(attempt.result?.blob && recovery.retryAudio);
    setCanRetry(retry);
    onError({ ...recovery, canRetry: retry });
  };

  async function start() {
    if (!session || (active.current && active.current.phase !== "idle")) return false;
    resetRecording();
    const attempt = { controller: new AbortController(), phase: "starting", deliver: onTranscribed };
    const { signal } = attempt.controller;
    active.current = attempt;
    setPhase("starting");
    try {
      await startPreferredRecorder(attempt);
      if (signal.aborted) {
        attempt.recorder.cleanup();
        return false;
      }
      attempt.speech = createBrowserSpeechTranscriber({
        language: "en-US", onUpdate: (text) => { if (!signal.aborted) setLiveCaption(text); },
      });
      let speechStatus = "unsupported";
      if (attempt.speech) {
        try {
          await attempt.speech.start();
          speechStatus = "started";
        } catch {
          attempt.speech.cancel();
          attempt.speech = null;
          speechStatus = "start-failed";
        }
      }
      if (signal.aborted) return false;
      startedAtRef.current = Date.now();
      attempt.phase = "recording";
      setPhase("recording");
      recordTranscriptionDiagnostic({ stage: "recording-started", recorderType: attempt.recorder.kind, browserSpeech: speechStatus });
      return true;
    } catch (error) {
      fail(attempt, error, "start");
      return false;
    }
  }

  async function deliver(attempt, text) {
    if (attempt.controller.signal.aborted) return;
    attempt.phase = "idle";
    setPhase("idle");
    setCanRetry(false);
    await attempt.deliver(text, attempt.result.duration);
  }

  async function stop() {
    const attempt = active.current;
    if (attempt?.phase === "starting") {
      resetRecording();
      return;
    }
    if (attempt?.phase !== "recording") return;
    const { signal } = attempt.controller;
    attempt.phase = "transcribing";
    setPhase("transcribing");
    const startedAt = Date.now();
    try {
      const [result, browserText] = await Promise.all([
        attempt.recorder.stop(), attempt.speech?.stop({ graceMs: 900 }),
      ]);
      if (signal.aborted) return;
      setElapsed(0);
      if (!result?.blob || result.blob.size < 1024 || !Number.isFinite(result.duration)) {
        throw new Error("Recording is too short.");
      }
      attempt.result = result;
      playbackUrl.current = URL.createObjectURL(result.blob);
      setLastRecordingUrl(playbackUrl.current);
      const fastText = (browserText || "").trim();
      const useBrowser = shouldTrustBrowserTranscript(fastText, result.duration);
      const silent = await recordingIsClearlySilent(result.blob, decoded => {
        if (!useBrowser && !signal.aborted) result.uploadBlob = transcriptionBlob(result.blob, decoded);
      });
      if (signal.aborted) return;
      if (silent) {
        recordTranscriptionDiagnostic({ stage: "recording-clearly-silent", duration: result.duration });
        throw new Error("Clearly silent recording.");
      }
      if (useBrowser) {
        recordTranscriptionDiagnostic({
          stage: "transcription-completed", source: "browser", stt_duration_ms: Date.now() - startedAt,
          recorderType: result.recorderType || "unknown", blobSize: result.blob.size, duration: result.duration,
        });
        await deliver(attempt, fastText);
      } else {
        if (fastText) recordTranscriptionDiagnostic({
          stage: "browser-transcript-rejected", browserWords: countTranscriptWords(fastText), duration: result.duration,
        });
        await deliver(attempt, await serverTranscribe(result, "server", signal));
      }
    } catch (error) {
      fail(attempt, error, "server");
    }
  }

  async function retryLast() {
    const attempt = active.current;
    if (!attempt?.result || attempt.phase !== "idle") return;
    attempt.phase = "transcribing";
    setPhase("transcribing");
    try {
      await deliver(attempt, await serverTranscribe(attempt.result, "server-retry", attempt.controller.signal));
    } catch (error) {
      fail(attempt, error, "server-retry");
    }
  }

  useEffect(() => {
    if (recording && maxSeconds > 0 && elapsed >= maxSeconds) void stop();
  });

  return { getRecording: () => active.current?.result?.blob, canRetry, elapsed, lastRecordingUrl, liveCaption, recording, resetRecording,
    starting: phase === "starting", transcribing: phase === "transcribing", start, stop, retryLast };
}
