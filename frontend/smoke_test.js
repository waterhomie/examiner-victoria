// V4 frontend smoke test: pure logic only (reducer, view helpers, API error
// mapping). Run with `pnpm test:smoke`. No browser and no network needed.
import assert from "node:assert/strict";
import "./speech_playback_test.js";
import "./audio_silence_test.js";
import { readFileSync } from "node:fs";

import { fetchRuntimeDiagnostics, healthCheck, sendAnswer, sendTelemetryEvent, synthesizeSpeech, TTS_TIMEOUT_MS } from "./src/api.js";
import { browserSpeechTranscriptionIsSupported } from "./src/browserSpeechTranscriber.js";
import { createAnswerRecorder } from "./src/recorder.js";
import { STORAGE_KEY } from "./src/config/appConfig.js";
import {
  answerFailed,
  answerSending,
  answerSucceeded,
  cueCardShown,
  goHome,
  nextQuestion,
  patch,
  restored,
  retakeDone,
  retakeStarted,
  reportFailed,
  reportRequested,
  sessionStarted,
  sessionStarting,
} from "./src/state/actions.js";
import { appReducer } from "./src/state/appReducer.js";
import { initialState, SCREENS } from "./src/state/initialState.js";
import { ERROR_KINDS, friendlyError, INVALID_ANSWER_MESSAGE, transcriptionRecovery, VOICE_UNAVAILABLE_MESSAGE } from "./src/utils/errors.js";
import { endSessionPlan } from "./src/utils/endSession.js";
import { previewLevels } from "./src/utils/audioSilence.js";
import { shouldReview, compareRetake, phraseRange, hasMarks, topFix, transcriptSegments, verdictChips } from "./src/utils/feedbackView.js";
import { parseReport } from "./src/utils/reportView.js";
import { buildSessionSnapshot, loadSavedSession, saveSessionSnapshot } from "./src/utils/sessionStorage.js";
import { analyzeUserAgent, buildDiagnosticCopyText } from "./src/utils/runtimeDiagnostics.js";
import { reviewSwipeStep } from "./src/hooks/useReviewSwipe.js";
import { displayQuestion, parseCueCard, reviewHistoryFor, progressFor, progressReviewDisabled, questionsFor, reviewableTurnsForProgress, speakableText, stripMarkdown } from "./src/utils/sessionView.js";

function setNavigator(value) {
  Object.defineProperty(globalThis, "navigator", { value, configurable: true });
}

function installWindow() {
  globalThis.window = { clearTimeout, setTimeout, innerHeight: 667, innerWidth: 375, SpeechRecognition: function SpeechRecognition() {} };
}

function session(overrides = {}) {
  return {
    session_id: "s-1",
    phase: "part1",
    practice_mode: true,
    practice_type: "part1",
    test_active: true,
    current_question: "Do you like music?",
    part1_queue: ["Do you like music?", "When do you listen?", "Who taught you?", "Do you sing?"],
    part1_index: 1,
    messages: [{ role: "assistant", content: "Do you like music?", phase: "part1" }],
    candidate_answers: [],
    answer_stats: [],
    ...overrides,
  };
}

const PRACTICE_FEEDBACK = {
  mode: "practice",
  coaching: true,
  available: true,
  kind: "relevant",
  correction: { sentence: 'Say "I really like" instead of "I very like".', quote: "I very like", replacement: "I really like", quote_in_answer: true },
  tip: null,
  natural_version: null,
  edits: [],
  hesitations: [{ kind: "filler", text: "um", word_index: 0 }],
  hesitation_count: 1,
  word_count: 6,
  duration: 4,
  words_per_minute: 90,
  pace: "good",
};

function assertProductMetadata() {
  const indexHtml = readFileSync("./index.html", "utf8");
  const manifest = JSON.parse(readFileSync("./public/manifest.webmanifest", "utf8"));
  assert.match(indexHtml, /<title>Say It Again · IELTS Speaking Practice<\/title>/);
  assert.equal(manifest.name, "Say It Again");
  assert.equal(STORAGE_KEY, "examiner-victoria-v4-state");
  // The V4 UI is English only; no Chinese UI copy except WeChat menu names.
  const app = readFileSync("./src/App.jsx", "utf8");
  assert.doesNotMatch(app, /[一-鿿]/);
  const tokens = readFileSync("./src/styles/tokens.css", "utf8");
  for (const color of ["#0E1424", "#F7F5F0", "#E8663A", "#D63F27", "#B42328", "#0A7552", "#8A5600", "#4B4BD8"]) {
    assert.ok(tokens.includes(color), `token ${color} must stay in the palette`);
  }
}

function assertSessionView() {
  assert.equal(stripMarkdown("**Part 1 - Introduction and Interview**\n\nGood afternoon."), "Good afternoon.");
  assert.equal(speakableText("Thank you. That is the end of Part 1 practice. Tap **Score** to view your report."), "Thank you. That is the end of Part 1 practice.");
  const card = parseCueCard("Describe a building.\n\nYou should say:\n- what it is\n- where it is");
  assert.equal(card.title, "Describe a building.");
  assert.deepEqual(card.bullets, ["what it is", "where it is"]);
  assert.deepEqual(progressFor(session()), { label: "Part 1", total: 4, current: 1 });
  assert.equal(progressFor(session({ phase: "part3", part3_target_count: 4, part3_index: 2 })).current, 3);
  const mock = session({ practice_mode: false, part1_index: 0, part1_queue: [], part1_secondary_questions: ["a", "b", "c"] });
  assert.equal(progressFor({ ...mock, phase: "identity" }).total, 0);
  assert.deepEqual(progressFor(mock), { label: "Part 1", total: 6, current: 1 });
  const queued = { ...mock, part1_queue: ["personal1", "personal2", ...mock.part1_secondary_questions] };
  for (const index of [1, 2, 3, 4, 5]) {
    const progress = progressFor({ ...queued, part1_index: index });
    assert.equal(progress.current, index + 1);
    assert.equal(progress.total, endSessionPlan("mock", queued).totalQuestions);
  }
  const longTurn = session({ phase: "part2_long", current_question: "**Part 2 - Long Turn**\n\nDescribe a building.", cue_card: { prompt: "Describe a building.\n\nYou should say:\n- what it is" } });
  assert.equal(displayQuestion(longTurn), "Describe a building.");
  assert.match(displayQuestion({ ...longTurn, current_question: "Please continue - you still have time." }), /^Please continue/);
}

function assertProgressReview() {
  assert.equal(reviewSwipeStep(90, 5, 300), 1);
  assert.equal(reviewSwipeStep(-90, 5, 300), -1);
  assert.equal(reviewSwipeStep(75, 120, 300), 0);
  assert.equal(reviewSwipeStep(25, 5, 300), 0);
  assert.equal(reviewSwipeStep(90, 5, 1200), 0);
  const savedTurn = { id: "q1", phase: "part1", answer: "I like music.", feedback: { coaching: true } };
  const currentSession = session({ part1_index: 2 });
  assert.deepEqual(reviewableTurnsForProgress({ session: currentSession, turns: [savedTurn], trainingMode: "practice" })[1], [savedTurn]);
  const longTurns = ["main", "continuation"].map((id) => ({ ...savedTurn, id, phase: "part2_long" }));
  const submitted = [savedTurn, ...longTurns, { phase: "part2_followup" }, { phase: "part3" }];
  const grouped = questionsFor([{ phase: "identity" }, ...submitted]);
  assert.deepEqual(grouped.map(({ part, index }) => [part, index]),
    [["Part 1", 1], ["Part 2", 1], ["Part 2", 2], ["Part 3", 1]]);
  assert.deepEqual(grouped[1].turns, longTurns);
  const part2 = session({ practice_type: "part2", practice_mode: false, candidate_answers: longTurns });
  assert.deepEqual(endSessionPlan("mock", part2), { answerCount: 1, totalQuestions: 2, action: "home" });
  assert.equal(endSessionPlan("practice", { ...part2, practice_mode: true }).answerCount, 2);
  const followup = { session: session({ phase: "part2_followup" }), turns: [savedTurn, ...longTurns], trainingMode: "practice" };
  assert.deepEqual(reviewableTurnsForProgress(followup)[1], longTurns);
  const history = state => reviewHistoryFor(state, reviewableTurnsForProgress(state));
  const previous = state => history(state).at(-1) ?? null;
  const q2 = { ...followup, session: currentSession, turns: [savedTurn] };
  assert.deepEqual(previous(q2), { part: "Part 1", index: 1, turns: [savedTurn] });
  assert.equal(previous({ ...q2, trainingMode: "mock" }), null);
  assert.equal(previous({ ...q2, turns: [{ ...savedTurn, feedback: { coaching: false } }] }), null);
  const firstLong = { ...q2, session: session({ phase: "part2_long" }) };
  assert.deepEqual(previous(firstLong), previous(q2));
  assert.deepEqual(history({ ...firstLong, turns: [savedTurn, ...longTurns] }), history(q2));
  assert.equal(history(followup).length, 2);
  assert.deepEqual(previous(followup).turns, longTurns);
  const discussion = { ...q2, session: session({ phase: "part3", part3_index: 1, part3_history: [savedTurn] }),
    turns: [{ ...savedTurn, phase: "part3", answer: "Sorry?" }, { ...savedTurn, phase: "part3" }] };
  assert.equal(previous(discussion).turns[0].answer, savedTurn.answer);
  assert.deepEqual(reviewableTurnsForProgress({ session: currentSession, turns: [savedTurn], trainingMode: "mock" }), {});
  assert.equal(progressReviewDisabled({ recording: true, transcribing: false, busy: "", retake: null }), true);
}

function assertFeedbackView() {
  const answer = "Um I very like pop music.";
  const segments = transcriptSegments(answer, PRACTICE_FEEDBACK);
  assert.ok(segments.some((s) => s.type === "del" && s.text === "I very like"));
  assert.ok(segments.some((s) => s.type === "ins" && s.text === "I really like"));
  assert.ok(segments.some((s) => s.type === "filler"));
  assert.equal(hasMarks(PRACTICE_FEEDBACK), true);
  const fix = topFix(PRACTICE_FEEDBACK);
  assert.equal(fix.label, "Top fix");
  assert.equal(fix.to, "I really like");
  const explained = topFix({ coaching: true, correction: {
    quote: "Trailers has", replacement: "Trailers have",
    sentence: 'Change “Trailers has” to “Trailers have” because “trailers” is plural.',
  } });
  assert.equal(explained.reason, '“trailers” is plural.');
  assert.equal(explained.listen, "Trailers have");
  const tipOnly = topFix({ ...PRACTICE_FEEDBACK, correction: null, tip: "Give one reason." });
  assert.equal(tipOnly.label, "Next step");
  assert.equal(topFix({ ...PRACTICE_FEEDBACK, coaching: false }), null, "mock answers never show a fix");
  const chips = verdictChips(PRACTICE_FEEDBACK).map((chip) => chip.text);
  assert.ok(chips.includes("On topic"));
  assert.ok(chips.some((text) => text.startsWith("Pace")));
  assert.ok(chips.includes("1 hesitation"));
  // Diff edits from the backend render in order.
  const diff = transcriptSegments("I go there yesterday.", { edits: [
    { op: "equal", text: "I" }, { op: "replace", text: "go", replacement: "went" }, { op: "equal", text: "there yesterday ." },
  ] });
  assert.deepEqual(diff.filter((s) => s.type !== "text").map((s) => `${s.type}:${s.text}`), ["del:go", "ins:went"]);
  const formatted = transcriptSegments("A noodle.", { edits: [
    { op: "insert", text: "It ’ s" }, { op: "equal", text: "a noodle" },
    { op: "insert", text: ", but I don ’ t like it ." },
  ] });
  assert.equal(formatted.map((segment) => segment.text).join(""), "It’s a noodle, but I don’t like it.");
  assert.deepEqual(formatted.filter((segment) => segment.type === "ins").map((segment) => segment.text),
    ["It’s", ", but I don’t like it."]);
  // Retake compares locally and never invents improvements.
  const turn = { answer, source: "audio", duration: 4, feedback: PRACTICE_FEEDBACK };
  assert.deepEqual(previewLevels([0, 0, 0.5, 1], 2), [3, 27]);
  assert.deepEqual(phraseRange("I don’t  mind.", "don't mind"), [2, 13]);
  assert.equal(phraseRange("likelihood", "like"), null);
  const rephrased = compareRetake(turn, { text: "Jazz is my favourite.", source: "text" });
  assert.equal(rephrased.headline, "You used different wording");
  assert.equal(rephrased.rows[0].improved, false);
  assert.equal(shouldReview("mock", turn), false);
  assert.equal(shouldReview("practice", turn), true);
  assert.equal(shouldReview("practice", { phase: "part3", feedback: { coaching: true, kind: "clarification" } }), false);
  const better = compareRetake(turn, { text: "I really like pop music.", source: "audio", duration: 3 });
  assert.equal(better.rows[0].improved, true);
  assert.match(better.headline, /used the suggested phrase/);
  assert.ok(better.rows.some((row) => row.key === "hesitations"));
  const repeated = compareRetake(turn, { text: answer + " " + answer, source: "text" });
  assert.deepEqual(repeated.rows.map((row) => row.key), ["fix", "length"]);
  assert.ok(repeated.rows.every((row) => !row.improved));
  assert.match(repeated.headline, /original phrase/);
  const checkPhrase = (quote, replacement, text) => compareRetake({
    ...turn, feedback: { coaching: true, correction: { quote, replacement } },
  }, { source: "text", text }).rows[0].improved;
  assert.equal(checkPhrase("are tend to", "tend to", "They are tend to buy it."), false);
  assert.equal(checkPhrase("I play", "I play chess", "I play chess."), true);
  assert.equal(checkPhrase("I play", "I play chess", "I play chess. I play."), false);
}

function assertReportParsing() {
  const report = [
    "## Overall band estimate", "Around 6.0 based on short answers.",
    "## Skill breakdown",
    "- **Fluency and Coherence:** answers are short.",
    "- **Lexical Resource:** some repetition.",
    "- **Grammar:** mostly accurate.",
    "## Three recurring spoken-language problems", "1. Short answers.", "2. Vague words.", "3. Tense slips.",
    "## Corrected examples", "> Original: I very like it.", "> Better: I really like it.",
    "## Next-session practice tasks", "1. Add one reason.", "2. Add an example.",
    "---", "## Session learning summary", "**Next-session focus:** Extend short answers with a clear reason.",
  ].join("\n");
  const parsed = parseReport(report);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.oneThing, "Extend short answers with a clear reason.");
  assert.deepEqual(parsed.criteria.map((c) => c.title), ["Fluency", "Vocabulary", "Grammar", "Pronunciation"]);
  assert.equal(parsed.criteria[3].comment, "Can't be judged from text.");
  assert.equal(parsed.examples[0].better, "I really like it.");
  assert.equal(parsed.tasks.length, 2);
  assert.deepEqual(parsed.problems, ["Short answers.", "Vague words.", "Tense slips."]);
  const examples = parseReport([
    "## Corrected examples", "> **Original:** It is not available.", "> **Better:** It isn't available.",
    "> Original: not available in rule-based fallback.", "> Better: generate a model report.",
    "## Session learning summary", "**Evidence used:** 1 scored answers, 12 words.",
  ].join("\n"));
  assert.deepEqual(examples.examples, [{ original: "It is not available.", better: "It isn't available." }]);
  assert.equal(examples.evidence, "1 scored answer, 12 words.");
  assert.equal(parseReport("plain text").ok, false);
}

function assertReducerFlow() {
  let state = appReducer(initialState, patch({ trainingMode: "practice", practiceType: "part1" }));
  state = appReducer(state, sessionStarting());
  assert.equal(state.busy, "starting");
  state = appReducer(state, sessionStarted(session()));
  assert.equal(state.screen, SCREENS.EXAM);
  state = appReducer(state, answerSending({ question: "Do you like music?", phase: "part1", transcript: "I very like it.", source: "audio", duration: 4 }));
  assert.equal(state.screen, SCREENS.MARKING);
  assert.equal(state.marking.source, "audio");
  const next = session({ part1_index: 2, current_question: "When do you listen?" });
  const turn = { id: "t1", question: "Do you like music?", phase: "part1", answer: "I very like it.", source: "audio", duration: 4, feedback: PRACTICE_FEEDBACK, retakes: [] };
  state = appReducer(state, answerSucceeded({ session: next, spoken_text: "When do you listen?", feedback: PRACTICE_FEEDBACK }, turn));
  assert.equal(state.marking, null);
  assert.equal(state.nextSpeech, "When do you listen?");
  assert.equal(state.screen, SCREENS.REVIEW);
  const clarified = appReducer(state, answerSucceeded({ session: session({ phase: "part3" }), spoken_text: "A simpler question?" },
    { id: "clarify", phase: "part3", feedback: { coaching: false, kind: "clarification" } }));
  assert.equal(clarified.screen, SCREENS.EXAM);
  assert.equal(clarified.turns, state.turns);
  assert.equal(clarified.activeTurnId, state.activeTurnId);
  const beforeEarlyReport = state.session;
  state = appReducer(state, reportRequested());
  state = appReducer(state, reportFailed({ kind: ERROR_KINDS.GENERIC, message: "report unavailable" }, SCREENS.REVIEW));
  assert.equal(state.screen, SCREENS.REVIEW, "early report failure returns to the previous screen");
  assert.equal(state.session, beforeEarlyReport, "report failure keeps submitted answers");
  state = appReducer(state, retakeStarted("t1"));
  assert.equal(state.screen, SCREENS.EXAM);
  state = appReducer(state, retakeDone("t1", "I really like it.", null, "text"));
  assert.equal(state.screen, SCREENS.RETAKE);
  assert.equal(state.session.part1_index, 2, "retake must not advance the session");
  assert.equal(state.turns[0].retakes[0].source, "text");
  assert.equal(state.retake.source, "text");
  assert.equal(state.turns[0].attemptCount, 1);
  const third = appReducer(appReducer(state, retakeStarted("t1")), retakeDone("t1", "Jazz is great.", null, "text"));
  assert.equal(third.turns[0].attemptCount, 2);
  assert.equal(third.turns[0].answer, turn.answer);
  assert.equal(third.session, state.session);
  state = appReducer(state, nextQuestion());
  assert.equal(state.screen, SCREENS.EXAM);

  // Offline: the answer is kept for retry and the session is unchanged.
  const before = state.session;
  state = appReducer(state, answerSending({ question: "q", phase: "part1", transcript: "Hello there", source: "text", duration: null }));
  state = appReducer(state, answerFailed({ kind: ERROR_KINDS.OFFLINE, message: "offline" }, { answer: "Hello there", source: "text", duration: null }));
  assert.equal(state.session, before);
  assert.equal(state.pendingAnswer.answer, "Hello there");

  // Mock: no marking screen, straight to the next question.
  let mock = appReducer({ ...initialState, trainingMode: "mock" }, sessionStarted(session({ practice_mode: false, phase: "identity" })));
  mock = appReducer(mock, answerSending({ question: "q", phase: "identity", transcript: "Alex", source: "text", duration: null }));
  assert.equal(mock.screen, SCREENS.EXAM);
  mock = appReducer(mock, answerSucceeded({ session: session({ practice_mode: false }), spoken_text: "Do you work?" }, { id: "m1", feedback: { coaching: false } }));
  assert.equal(mock.screen, SCREENS.EXAM);
  mock = appReducer(mock, answerSucceeded({ session: session({ phase: "complete", test_active: false }), spoken_text: "Thank you." }, { id: "m2", feedback: { coaching: false } }));
  assert.equal(mock.screen, SCREENS.RECAP);

  // Part 2 prep starts when the long turn begins.
  const p2 = appReducer(initialState, sessionStarted(session({ phase: "part2_long" })));
  assert.equal(p2.prepEndsAt, null);
  assert.equal(p2.prepPending, true);
  const shown = { ...cueCardShown(), now: 10000 };
  const preparing = appReducer(p2, shown);
  assert.equal(preparing.prepEndsAt, 70000);
  assert.equal(appReducer(preparing, { ...shown, now: 50000 }), preparing);

  // Restore keeps the client-held session (incl. adaptive profile) untouched.
  const profile = { version: 1, state: "guided", observations: [], last_processed_answer_index: 3 };
  const saved = session({ learner_support_profile: profile });
  const restoredState = appReducer(initialState, restored({ session: saved, turns: [turn], trainingMode: "practice" }));
  assert.equal(restoredState.session.learner_support_profile, profile);
  assert.equal(restoredState.screen, SCREENS.EXAM);
  assert.equal(appReducer(restoredState, goHome()).session, null);
}

function assertRefreshRecovery() {
  installWindow();
  const values = new Map();
  window.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const reload = (state) => {
    saveSessionSnapshot(STORAGE_KEY, buildSessionSnapshot(state));
    return appReducer(initialState, restored(loadSavedSession(STORAGE_KEY)));
  };
  const started = appReducer(initialState, sessionStarted(session()));
  const p2 = appReducer(initialState, sessionStarted(session({ phase: "part2_long" })));
  assert.equal(reload(p2).prepPending, true);
  const preparing = appReducer(p2, cueCardShown());
  assert.equal(reload(preparing).prepEndsAt, preparing.prepEndsAt);
  assert.equal(reload(preparing).prepPending, false);
  assert.equal(reload({ ...p2, prepEndsAt: Date.now() - 1 }).prepEndsAt, null);
  assert.equal(reload({ ...p2, part2Started: true }).prepEndsAt, null);
  for (const savedSession of [started.session, session({ phase: "complete", test_active: false })]) {
    const recap = { ...started, session: savedSession, screen: SCREENS.RECAP };
    assert.equal(reload(recap).reportStatus, "failed", "an interrupted recap offers a retry");
    const ready = reload({ ...recap, report: "Saved report" });
    assert.equal(ready.screen, SCREENS.RECAP);
    assert.equal(ready.report, "Saved report");
  }
  const draftText = "A half-written answer";
  const request = "Could you repeat the question?";
  const legacyTurn = { id: "repeat", phase: "part3", answer: request };
  const genuine = { id: "normal", phase: "part3", answer: "Music connects us." };
  const legacy = { ...started, turns: [legacyTurn, genuine], session: session({
    phase: "part3", messages: [{ role: "user", phase: "part3", content: request },
      { role: "assistant", content: "No problem. Let me ask it more simply: Why music?" }],
    candidate_answers: [legacyTurn, genuine], answer_stats: [{ word_count: 5 }, { word_count: 3 }],
    part3_history: [{ answer: genuine.answer }],
  }) };
  const migrated = reload(legacy);
  assert.deepEqual(migrated.turns, [genuine]);
  assert.deepEqual(migrated.session.answer_stats, [{ word_count: 3 }]);
  assert.equal(endSessionPlan("practice", migrated.session).answerCount, 1);
  assert.equal(migrated.session.messages.length, 2);
  const outdatedReport = reload({ ...legacy, screen: SCREENS.RECAP, report: "Previously generated band" });
  assert.equal(outdatedReport.report, "");
  assert.equal(outdatedReport.reportStatus, "failed");
  const drafting = appReducer(started, patch({ draftText, sheet: "type" }));
  const restoredDraft = reload(drafting);
  assert.equal(restoredDraft.draftText, draftText);
  assert.equal(restoredDraft.sheet, "type");
  assert.equal(restoredDraft.pendingAnswer, null);

  const sending = appReducer(drafting, answerSending({
    question: "Do you like music?", phase: "part1", transcript: draftText, source: "text", duration: null,
  }));
  const interrupted = reload(sending);
  assert.deepEqual(interrupted.pendingAnswer, { answer: draftText, source: "text", duration: null });
  assert.equal(interrupted.error.kind, ERROR_KINDS.SUBMISSION_INTERRUPTED);
  assert.equal(interrupted.session.part1_index, 1);

  const turn = { id: "saved-review", answer: draftText, feedback: PRACTICE_FEEDBACK };
  const saved = appReducer(sending, answerSucceeded({
    session: session({ part1_index: 2 }), spoken_text: "When do you listen?",
  }, turn));
  const restoredReview = reload(saved);
  assert.equal(restoredReview.screen, SCREENS.REVIEW, "saved feedback survives refresh during audio prefetch");
  assert.equal(restoredReview.activeTurnId, turn.id);
  assert.equal(restoredReview.turns[0].answer, draftText);
  assert.equal(restoredReview.pendingAnswer, null);
  assert.equal(restoredReview.draftText, "");
  for (const current of [saved.session, session({ phase: "complete", test_active: false })]) {
    const retaking = appReducer({ ...saved, session: current }, retakeStarted(turn.id));
    const resumed = reload({ ...retaking, draftText: "Trying again", sheet: "type" });
    assert.equal(resumed.screen, SCREENS.EXAM);
    assert.equal(resumed.retake.turnId, turn.id);
    assert.equal(resumed.draftText, "Trying again");
    assert.equal(resumed.sheet, "type");
    assert.equal(reload(appReducer(resumed, retakeDone(turn.id, "Done", null, "text"))).screen, SCREENS.RETAKE);
  }
  assert.equal(appReducer(restoredReview, nextQuestion()).screen, SCREENS.EXAM);
}

function assertEarlyEndPlans() {
  assert.equal(endSessionPlan("practice", session()).action, "home", "zero answers do not request a report");
  const answered = session({ candidate_answers: [{ phase: "part1" }] });
  assert.deepEqual(endSessionPlan("practice", answered),
    { answerCount: 1, totalQuestions: 4, action: "recap" });
  assert.equal(endSessionPlan("practice", answered, { withRecap: false }).action, "home");
  const mock = session({ practice_mode: false, practice_type: "full", part1_queue: ["q2", "q3", "q4"], part3_target_count: 4,
    candidate_answers: [{ phase: "identity" }, { phase: "part1" }] });
  assert.deepEqual(endSessionPlan("mock", mock), { answerCount: 1, totalQuestions: 10, action: "home" });
}

async function assertApiErrorMapping() {
  installWindow();
  setNavigator({ maxTouchPoints: 0, onLine: true, platform: "Win32", userAgent: "Node" });
  globalThis.fetch = async () => {
    const error = new Error("aborted");
    error.name = "AbortError";
    throw error;
  };
  await assert.rejects(healthCheck(), /timed out/);
  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  await assert.rejects(healthCheck(), /not reachable/);
  globalThis.fetch = async () => ({ ok: false, status: 422, statusText: "Unprocessable Entity", json: async () => ({ detail: INVALID_ANSWER_MESSAGE }) });
  await assert.rejects(sendAnswer({ session: session(), answer: "... 123 ...", source: "text", duration: null }), { message: INVALID_ANSWER_MESSAGE });
  assert.equal(transcriptionRecovery(new Error("Clearly silent recording.")).kind, ERROR_KINDS.SILENT);
  assert.equal(transcriptionRecovery(new Error("Microphone permission denied")).kind, ERROR_KINDS.MIC);
  assert.equal(transcriptionRecovery(Object.assign(new Error("Audio transcription is temporarily unavailable"), { status: 502 })).retryAudio, true);
  assert.equal(transcriptionRecovery(new Error("Clara's server is not reachable")).kind, ERROR_KINDS.CONNECTION);
  assert.equal(transcriptionRecovery(new Error("Request timed out")).kind, ERROR_KINDS.TIMEOUT);
  setNavigator({ onLine: false });
  assert.equal(transcriptionRecovery(new Error("Failed to fetch")).kind, ERROR_KINDS.OFFLINE);
  setNavigator({ onLine: true });
  assert.equal(transcriptionRecovery(Object.assign(new Error("Too many requests"), { status: 429 })).retryAudio, false);
  assert.equal(friendlyError(new Error(INVALID_ANSWER_MESSAGE), "fallback"), INVALID_ANSWER_MESSAGE);

  assert.equal(TTS_TIMEOUT_MS, 12000);
  globalThis.fetch = async () => {
    const error = new Error("aborted");
    error.name = "AbortError";
    throw error;
  };
  await assert.rejects(synthesizeSpeech("Hello", "s-1"), /can't speak right now/);
  assert.equal(friendlyError(new Error(VOICE_UNAVAILABLE_MESSAGE), "fallback"), VOICE_UNAVAILABLE_MESSAGE);

  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/api\/diagnostics\/runtime$/);
    return { ok: true, json: async () => ({ status: "ok" }) };
  };
  assert.equal((await fetchRuntimeDiagnostics()).status, "ok");

  setNavigator({ maxTouchPoints: 1, onLine: true, platform: "iPhone", sendBeacon: () => false, userAgent: "Node" });
  globalThis.fetch = () => Promise.reject(new Error("telemetry down"));
  assert.doesNotThrow(() => sendTelemetryEvent("smoke-test", { durationMs: 1 }));
}

function assertBrowserGuards() {
  installWindow();
  setNavigator({ maxTouchPoints: 5, platform: "iPhone", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
  assert.equal(browserSpeechTranscriptionIsSupported(), false, "iOS uses the server transcription path");
  assert.equal(analyzeUserAgent("Mozilla/5.0 MicroMessenger/8.0", "iPhone", 5).isWeChat, true);
  const copy = buildDiagnosticCopyText({ environment: {}, recording: {}, api: { status: "ok", token: "secret-token" }, playback: {}, storage: {} });
  assert.doesNotMatch(copy, /secret-token/);
}

async function assertLateMicrophonePermission() {
  for (const platform of ["Win32", "iPhone"]) {
    installWindow();
    window.isSecureContext = true;
    window.MediaRecorder = class {};
    let grantPermission;
    setNavigator({ platform, userAgent: platform, mediaDevices: {
      getUserMedia: () => new Promise((resolve) => { grantPermission = resolve; }),
    } });
    const controller = new AbortController();
    const recorder = createAnswerRecorder();
    const starting = recorder.start(controller.signal);
    controller.abort();
    recorder.cleanup();
    let stopped = false;
    grantPermission({ getTracks: () => [{ stop: () => { stopped = true; } }] });
    await assert.rejects(starting, { name: "AbortError" });
    assert.equal(stopped, true, platform + " releases a late microphone stream");
    assert.equal(recorder.recording, false);
  }
}

await assertLateMicrophonePermission();
await assertApiErrorMapping();
assertProductMetadata();
assertSessionView();
assertProgressReview();
assertFeedbackView();
assertReportParsing();
assertReducerFlow();
assertRefreshRecovery();
assertEarlyEndPlans();
assertBrowserGuards();

console.log("Frontend smoke test passed");
