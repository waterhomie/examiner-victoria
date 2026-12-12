import { SCREENS } from "../state/initialState.js";

export function buildSessionSnapshot({
  session, turns, trainingMode, practiceType, report, screen, activeTurnId,
  marking, busy, pendingAnswer, draftText, retake, sheet, nextSpeech, prepEndsAt, part2Started, prepPending,
}) {
  // Once Send is clicked, keep the text until the server reply is saved.
  const inFlight = busy === "sending" && marking?.transcript
    ? { answer: marking.transcript, source: marking.source, duration: marking.duration }
    : null;
  const reviewing = screen === SCREENS.REVIEW || screen === SCREENS.RETAKE;
  return {
    session, turns, trainingMode, practiceType, report, nextSpeech, prepEndsAt, part2Started, prepPending, retake,
    atRecap: screen === SCREENS.RECAP,
    reviewTurnId: retake?.turnId || (reviewing ? activeTurnId : null),
    pendingAnswer: inFlight || pendingAnswer,
    draftText,
    draftOpen: sheet === "type",
  };
}

function restoreScoredHistory(snapshot) {
  const session = snapshot?.session;
  if (!Array.isArray(session?.candidate_answers)) return snapshot;
  const requests = new Set();
  const messages = session.messages || [];
  for (let i = 1; i < messages.length; i++) {
    const user = messages[i - 1];
    const reply = messages[i];
    if (user.phase === "part3" && user.role === "user" && reply.role === "assistant"
      && /^No problem\. Let me ask it more simply:/m.test(reply.content)) requests.add(user.content);
  }
  for (const item of session.part3_history || []) requests.delete(item.answer);
  const excluded = (turn) => turn.phase === "part3" && requests.has(turn.answer);
  const answers = session.candidate_answers;
  if (!answers.some(excluded)) return snapshot;
  session.candidate_answers = answers.filter((turn) => !excluded(turn));
  session.answer_stats = (session.answer_stats || []).filter((_, i) => !answers[i] || !excluded(answers[i]));
  snapshot.turns = (snapshot.turns || []).filter((turn) => !excluded(turn));
  if (snapshot.report) {
    snapshot.report = "";
    snapshot.atRecap = true;
  }
  return snapshot;
}

export function loadSavedSession(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? restoreScoredHistory(JSON.parse(raw)) : null;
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

