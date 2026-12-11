const API_BASE = import.meta.env?.VITE_API_BASE || "";
const DEFAULT_TIMEOUT_MS = 30000;
export const TTS_TIMEOUT_MS = 12000;
const TTS_TIMEOUT_MESSAGE = "Clara can't speak right now. The question is shown as text.";

function telemetryUrl() {
  return `${API_BASE}/api/telemetry`;
}

function audioFilenameForBlob(blob) {
  const type = (blob?.type || "").toLowerCase();
  if (type.includes("mp4") || type.includes("aac")) return "answer.m4a";
  if (type.includes("webm")) return "answer.webm";
  if (type.includes("ogg")) return "answer.ogg";
  if (type.includes("mpeg") || type.includes("mp3")) return "answer.mp3";
  return "answer.wav";
}

async function request(path, options = {}) {
  const { timeoutMessage, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...fetchOptions } = options;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        ...(fetchOptions.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(fetchOptions.headers || {}),
      },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error?.name === "AbortError") {
      const timeoutError = new Error(timeoutMessage || "Request timed out. Please try again.");
      timeoutError.name = "TimeoutError";
      throw timeoutError;
    }
    throw new Error("Clara's server is not reachable. Please check the backend service and VITE_API_BASE.");
  } finally {
    signal?.removeEventListener("abort", cancel);
    window.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (data.detail) {
        message = JSON.stringify(data.detail);
      }
    } catch (_) {
      // Some endpoints return plain text or binary.
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response;
}

export async function healthCheck() {
  const response = await request("/api/health", { timeoutMs: 8000 });
  return response.json();
}

export async function fetchPracticeOptions() {
  const response = await request("/api/practice-options", { timeoutMs: 8000 });
  return response.json();
}


export async function fetchRuntimeDiagnostics() {
  const response = await request("/api/diagnostics/runtime", { timeoutMs: 8000 });
  return response.json();
}
export async function startSession(settings) {
  const response = await request("/api/sessions", {
    method: "POST",
    body: JSON.stringify(settings),
  });
  return response.json();
}

export async function sendAnswer({ session, answer, source, duration }) {
  const response = await request("/api/answer", {
    method: "POST",
    body: JSON.stringify({ session, answer, source, duration }),
  });
  return response.json();
}

export async function transcribeAudio(blob, signal) {
  const form = new FormData();
  form.append("file", blob, audioFilenameForBlob(blob));
  const response = await request("/api/transcribe", {
    method: "POST",
    body: form,
    signal,
    timeoutMs: 90000,
  });
  return response.json();
}

export async function synthesizeSpeech(text, sessionId = "") {
  const response = await request("/api/tts", {
    method: "POST",
    body: JSON.stringify({ text, session_id: sessionId || undefined }),
    timeoutMs: TTS_TIMEOUT_MS,
    timeoutMessage: TTS_TIMEOUT_MESSAGE,
  });
  return response.blob();
}

export async function buildReport(session) {
  const response = await request("/api/report", {
    method: "POST",
    body: JSON.stringify({ session }),
    timeoutMs: 90000,
    timeoutMessage: "Your recap took longer than expected. Your answers are saved. Please try again.",
  });
  return response.json();
}

export function sendTelemetryEvent(event, details = {}) {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({
    event,
    details: {
      ...details,
      online: navigator.onLine,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      platform: navigator.platform || "",
      touchPoints: navigator.maxTouchPoints || 0,
    },
  });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(telemetryUrl(), blob)) return;
    }
  } catch (_) {
    // Telemetry must never affect the speaking flow.
  }

  fetch(telemetryUrl(), {
    method: "POST",
    body: payload,
    keepalive: true,
    headers: { "Content-Type": "application/json" },
  }).catch(() => {});
}
