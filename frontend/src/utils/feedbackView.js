import { countWords } from "./sessionView.js";

// Turns the backend `feedback` payload (see backend/answer_feedback_service.py)
// into what the review, retake and recap screens render. Pure functions only.
//
// Honesty rules (from the V2.2 design review):
// - never invent a correction, category, or "not heard" mark the backend did not send;
// - pace and hesitations are descriptive (neutral colour), not judgements;
// - pronunciation is never scored from text.

const FILLERS = new Set(["um", "umm", "uh", "uhh", "er", "erm", "hmm", "ah", "eh"]);

const KIND_CHIPS = {
  relevant: { tone: "mint", text: "On topic" },
  off_topic: { tone: "rose", text: "Off topic" },
  insufficient: { tone: "amber", text: "Too short to judge" },
  transcript_uncertain: { tone: "amber", text: "Check the transcript" },
  clarification: { tone: "neutral", text: "You asked for help" },
  instruction: { tone: "neutral", text: "Not an answer yet" },
  system_copy: { tone: "amber", text: "Use your own words" },
};

const PACE_TEXT = {
  slow: "Pace: a bit slow",
  good: "Pace: natural",
  fast: "Pace: a bit fast",
};

export function shouldReview(mode, turn) {
  return mode === "practice" && Boolean(turn.feedback?.coaching)
    && !(turn.phase === "part3" && turn.feedback.kind === "clarification");
}

export function verdictChips(feedback) {
  if (!feedback) return [];
  const chips = [];
  const kindChip = feedback.coaching ? KIND_CHIPS[feedback.kind] : null;
  if (kindChip) chips.push({ ...kindChip, icon: feedback.kind === "relevant" ? "✓" : "" });
  if (feedback.pace) {
    const wpm = feedback.words_per_minute ? ` · ${Math.round(feedback.words_per_minute)} wpm` : "";
    chips.push({ tone: "neutral", text: `${PACE_TEXT[feedback.pace]}${wpm}` });
  }
  if (feedback.hesitations?.length !== undefined && feedback.pace) {
    const count = feedback.hesitation_count || 0;
    chips.push({ tone: "neutral", text: count === 1 ? "1 hesitation" : `${count} hesitations` });
  }
  return chips;
}

function splitWords(text) {
  return String(text || "").split(/(\s+)/).filter((part) => part.length > 0);
}

function fillerAware(text) {
  return splitWords(text).map((part) => {
    const bare = part.toLowerCase().replace(/[^a-z']/g, "");
    if (bare && FILLERS.has(bare)) return { type: "filler", text: part };
    return { type: "text", text: part };
  });
}

function cleanEditText(text) {
  // Older saved edits added spaces between every token, including punctuation.
  return text.replace(/\s+([,.!?;:])/g, "$1")
    .replace(/(\p{L})\s+(['’])\s+(?=(?:t|s|m|d|re|ve|ll)\b)/giu, "$1$2");
}

// Returns a flat list of segments: text | filler | del | ins | quote | fix.
export function transcriptSegments(answer, feedback) {
  const edits = feedback?.edits || [];
  if (edits.length) {
    const segments = [];
    edits.forEach((edit, index) => {
      const spacer = index > 0 ? [{ type: "text", text: " " }] : [];
      const text = cleanEditText(edit.text);
      if (edit.op === "equal") segments.push(...spacer, ...fillerAware(text));
      if (edit.op === "delete") segments.push(...spacer, { type: "del", text });
      if (edit.op === "insert") segments.push(...spacer, { type: "ins", text });
      if (edit.op === "replace") {
        segments.push(...spacer, { type: "del", text }, { type: "text", text: " " }, { type: "ins", text: cleanEditText(edit.replacement || "") });
      }
    });
    return tidyPunctuation(segments);
  }
  const correction = feedback?.correction;
  if (correction?.quote && correction.quote_in_answer) {
    const pattern = new RegExp(`(?<![\\w])${escapeRegExp(correction.quote)}(?![\\w])`, "i");
    const match = String(answer || "").match(pattern);
    if (match && match.index !== undefined) {
      const before = answer.slice(0, match.index);
      const after = answer.slice(match.index + match[0].length);
      return [
        ...fillerAware(before),
        { type: "del", text: match[0] },
        { type: "text", text: " " },
        { type: "ins", text: correction.replacement || "" },
        ...fillerAware(after),
      ];
    }
  }
  return fillerAware(answer);
}

function tidyPunctuation(segments) {
  // Closing punctuation can start a new edit and should still hug the previous word.
  const out = [];
  segments.forEach((segment) => {
    const previous = out[out.length - 1];
    if (/^[,.!?;:]/.test(segment.text) && previous?.type === "text" && previous.text === " ") {
      out.pop();
    }
    out.push(segment);
  });
  return out;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasMarks(feedback) {
  return Boolean(feedback?.edits?.some((edit) => edit.op !== "equal") || feedback?.correction?.quote_in_answer);
}

// The one thing shown open on the review screen.
export function topFix(feedback) {
  if (!feedback?.coaching) return null;
  const correction = feedback.correction;
  if (correction?.replacement) {
    return {
      label: "Top fix",
      from: correction.quote,
      to: correction.replacement,
      sentence: correction.sentence,
      listen: correction.replacement,
      reason: correction.sentence?.match(/["”]\s+because\s+(.+)$/i)?.[1]?.replace(/^[a-z]/, letter => letter.toUpperCase()),
    };
  }
  if (correction?.sentence) {
    return { label: "Top fix", sentence: correction.sentence, listen: null };
  }
  if (feedback.tip) {
    return { label: "Next step", sentence: feedback.tip, listen: null };
  }
  return null;
}

export function countHesitations(text) {
  const words = (String(text || "").match(/[A-Za-z']+/g) || []).map((word) => word.toLowerCase());
  let count = 0;
  words.forEach((word, index) => {
    if (FILLERS.has(word)) count += 1;
    else if (index > 0 && word === words[index - 1] && !["very", "really", "so"].includes(word)) count += 1;
  });
  return count;
}

// Retake: compared locally with the first try. The session is NOT advanced
// and nothing is sent to the coaching model.
export function compareRetake(turn, retake) {
  const rows = [];
  let headline = "Compare your two answers";
  const fix = topFix(turn.feedback);
  if (fix?.to) {
    const normalize = (value) => String(value).replace(/’/g, "'").replace(/\s+/g, " ").trim();
    const phrase = (value) => new RegExp(`(?<![\\w])${escapeRegExp(normalize(value))}(?![\\w])`, "gi");
    const answer = normalize(retake.text);
    const replacements = [...answer.matchAll(phrase(fix.to))];
    const used = replacements.length > 0;
    // An expansion can contain the entire original phrase, e.g. "I play" → "I play chess".
    const originals = fix.from ? [...answer.matchAll(phrase(fix.from))] : [];
    const stillOld = originals.some((old) => !replacements.some((replacement) =>
      replacement.index <= old.index && replacement.index + replacement[0].length >= old.index + old[0].length));
    const unchanged = normalize(turn.answer).toLowerCase() === answer.toLowerCase();
    headline = stillOld ? "The original phrase is still there"
      : used ? "You used the suggested phrase" : unchanged ? "Compare your two answers" : "You used different wording";
    rows.push({
      key: "fix", label: "Top fix", first: fix.from || "—",
      second: stillOld ? fix.from : used ? fix.to : unchanged ? "Same wording" : "Different wording",
      improved: used && !stillOld,
    });
  }
  rows.push({
    key: "length", label: "Length",
    first: lengthText({ words: turn.feedback?.word_count ?? countWords(turn.answer), duration: turn.duration }),
    second: lengthText({ words: countWords(retake.text), duration: retake.duration }),
  });
  if (turn.source === "audio" && retake.source === "audio") {
    const first = turn.feedback?.hesitation_count ?? countHesitations(turn.answer);
    const second = countHesitations(retake.text);
    rows.push({ key: "hesitations", label: "Hesitations", first, second });
  }
  return { rows, headline };
}

// Preserve the actual transcript, including original punctuation and contractions.
export function phraseRange(text, phrase) {
  if (!phrase?.trim()) return null;
  const tokens = phrase.trim().replace(/’/g, "'").split(/\s+/).map(escapeRegExp);
  const pattern = new RegExp("(?<![\\w])" + tokens.join("\\s+") + "(?![\\w])", "i");
  const match = text.replace(/’/g, "'").match(pattern);
  return match ? [match.index, match.index + match[0].length] : null;
}

function lengthText({ words, duration }) {
  return duration ? `${words} words · ${Math.round(duration)}s` : `${words} words`;
}
