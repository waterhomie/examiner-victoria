import { SCREENS } from "../state/initialState.js";

export function buildSessionSnapshot({
  session, turns, trainingMode, practiceType, report, screen, activeTurnId,
  marking, busy, pendingAnswer, draftText, retake, sheet, nextSpeech,
}) {
  // Once Send is clicked, keep the text until the server reply is saved.
  const inFlight = busy === "sending" && marking?.transcript
    ? { answer: marking.transcript, source: marking.source, duration: marking.duration }
    : null;
  const reviewing = screen === SCREENS.REVIEW || screen === SCREENS.RETAKE
    || (screen === SCREENS.MARKING && (marking?.step === "audio" || marking?.step === "ready"));
  return {
    session, turns, trainingMode, practiceType, report, nextSpeech,
    reviewTurnId: reviewing ? activeTurnId : null,
    pendingAnswer: inFlight || pendingAnswer,
    draftText: retake ? "" : draftText,
    draftOpen: !retake && Boolean(draftText) && sheet === "type",
  };
}

export function loadSavedSession(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    clearSavedSession(storageKey);
    return null;
  }
}


export function saveSessionSnapshot(storageKey, snapshot) {
  try {
    if (!snapshot?.session) {
      window.localStorage.removeItem(storageKey);
      return;
    }
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        ...snapshot,
      }),
    );
  } catch (_) {
    // Storage can be blocked in private mode or embedded mobile WebViews.
    // The app should still work; it will just skip refresh recovery.
  }
}


export function clearSavedSession(storageKey) {
  try {
    window.localStorage.removeItem(storageKey);
  } catch (_) {
    // Ignore storage failures in restricted/private browsing contexts.
  }
}

