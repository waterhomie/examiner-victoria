// Pure view helpers for the V4 screens. No React, no network.

const PART_HEADING = /^\s*\*\*Part\s+\d[^*]*\*\*\s*/i;

export function stripMarkdown(text) {
  return String(text || "")
    .replace(PART_HEADING, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .trim();
}

// The backend completion copy ends with "Tap **Score** ..." from the old chat
// UI. V4 has its own button, so the sentence is hidden and not spoken.
export function withoutTapHint(text) {
  return String(text || "").replace(/\s*Tap \*\*[^*]+\*\*[^.]*\.?\s*$/i, "").trim();
}

export function displayQuestion(session) {
  if (!session) return "";
  if (session.phase === "part2_long" && session.cue_card?.prompt) {
    const question = stripMarkdown(session.current_question);
    if (/^please continue/i.test(question)) return question;
    return parseCueCard(session.cue_card.prompt).title;
  }
  return stripMarkdown(withoutTapHint(session.current_question));
}

export function speakableText(text) {
  return stripMarkdown(withoutTapHint(text))
    .replace(/\n+-\s*/g, ". ")
    .replace(/\s*\n+\s*/g, " ")
    .trim();
}

// The backend rejects TTS text over TTS_MAX_TEXT_CHARS (default 300). Long
// Part 2 prompts are cut at a sentence end; the full card is on screen anyway.
export const MAX_SPOKEN_CHARS = 280;

export function fitForSpeech(text, limit = MAX_SPOKEN_CHARS) {
  const clean = String(text || "").trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 40 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "");
}

export function parseCueCard(prompt) {
  const lines = String(prompt || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const title = lines[0] || "";
  const bullets = lines.filter((line) => line.startsWith("-")).map((line) => line.replace(/^-\s*/, ""));
  return { title, bullets };
}

export function isPart2LongTurn(session) {
  return session?.phase === "part2_long";
}

export function isSessionComplete(session) {
  return Boolean(session) && (session.phase === "complete" || session.test_active === false);
}

export function partLabel(phase) {
  if (phase === "part2_long" || phase === "part2_followup") return "Part 2";
  if (phase === "part3") return "Part 3";
  if (phase === "complete") return "Done";
  return "Part 1";
}

// Mock opens with a work/study question outside the follow-up queue.
// Until it is populated, expect two personal questions and the selected topic.
export function part1Total(session) {
  const queued = session?.part1_queue?.length;
  if (session?.practice_mode !== false) return queued || 4;
  return 1 + (queued || 2 + (session.part1_secondary_questions?.length || 3));
}

// A long turn and its continuation are two submissions for one question.
// Use the answered phase, since the live session may already be in the next part.
export function questionsFor(turns) {
  const questions = [];
  for (const turn of turns) {
    if (turn.phase === "identity") continue;
    const previous = questions.at(-1);
    if (turn.phase === "part2_long" && previous?.turns[0].phase === "part2_long") {
      previous.turns.push(turn);
      continue;
    }
    const part = partLabel(turn.phase);
    const index = turn.phase === "part2_followup" ? 2 : previous?.part === part ? previous.index + 1 : 1;
    questions.push({ part, index, turns: [turn] });
  }
  return questions;
}

export function progressFor(session) {
  if (!session) return { label: "", total: 0, current: 0 };
  const phase = session.phase;
  if (phase === "identity") return { label: "Introduction", total: 0, current: 0 };
  if (phase === "part1") {
    const total = part1Total(session);
    const offset = session.practice_mode === false ? 1 : 0;
    const current = Math.min(total, Math.max(1, (session.part1_index || 0) + offset));
    return { label: "Part 1", total, current };
  }
  if (phase === "part2_long") return { label: "Part 2", total: 2, current: 1 };
  if (phase === "part2_followup") return { label: "Part 2", total: 2, current: 2 };
  if (phase === "part3") {
    const total = Math.max(1, session.part3_target_count || 4);
    const current = Math.min(total, (session.part3_index || 0) + 1);
    return { label: "Part 3", total, current };
  }
  return { label: "Done", total: 0, current: 0 };
}

// Map completed dots in the current part to saved coaching turns. Nothing in
// this view helper changes the session or requests feedback.
export function progressReviewDisabled({ recording, transcribing, busy, retake, marking }) {
  return Boolean(recording || transcribing || busy === "sending" || busy === "marking" || retake || marking);
}

export function reviewableTurnsForProgress({ session, turns = [], trainingMode }) {
  if (!session || trainingMode !== "practice") return {};
  const { label, current } = progressFor(session);
  const reviewable = {};
  if (session.phase !== "part3") {
    for (const question of questionsFor(turns)) {
      if (question.part !== label || question.index >= current) continue;
      const coached = question.turns.filter((turn) => turn.feedback?.coaching);
      if (coached.length) reviewable[question.index] = coached;
    }
  } else {
    // Older sessions may include unscored clarification turns. Match scored history in order.
    const part3Turns = turns.filter((turn) => turn.phase === "part3" && turn.feedback?.coaching);
    const history = session.part3_history || [];
    let cursor = 0;
    history.forEach((item, index) => {
      const match = part3Turns.findIndex((turn, turnIndex) => turnIndex >= cursor && turn.answer === item.answer);
      if (match >= 0) {
        if (index + 1 < current) reviewable[index + 1] = [part3Turns[match]];
        cursor = match + 1;
      }
    });
  }
  return reviewable;
}

// Dots restart at each part, but swiping can go back across part boundaries.
// Reuse the dot mapping for the active part (including Part 3 clarifications).
export function reviewHistoryFor({ session, turns = [], trainingMode }, reviewable) {
  if (!session || trainingMode !== "practice" || isSessionComplete(session)) return [];
  const { label } = progressFor(session);
  const history = [];
  for (const question of questionsFor(turns)) {
    if (question.part === label) break;
    const coached = question.turns.filter(turn => turn.feedback?.coaching);
    if (coached.length) history.push({ ...question, turns: coached });
  }
  for (const [index, group] of Object.entries(reviewable)) {
    history.push({ part: label, index: Number(index), turns: group });
  }
  return history;
}

export function countWords(text) {
  return (String(text || "").match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) || []).length;
}

export function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
