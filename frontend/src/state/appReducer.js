import { PART2_PREP_SECONDS, SAVED_TURNS_LIMIT } from "../config/appConfig.js";
import { ERROR_KINDS } from "../utils/errors.js";
import { shouldReview } from "../utils/feedbackView.js";
import { isSessionComplete } from "../utils/sessionView.js";
import { ACTIONS } from "./actions.js";
import { initialState, SCREENS } from "./initialState.js";

const SESSION_RESET = {
  session: null,
  turns: [],
  activeTurnId: null,
  marking: null,
  retake: null,
  pendingAnswer: null,
  draftText: "",
  nextSpeech: "",
  report: "",
  reportStatus: "idle",
  prepEndsAt: null,
  prepPending: false,
  part2Started: false,
  clockTick: 0,
  busy: "",
  error: null,
  voiceIssue: "",
  sheet: "",
};

export function appReducer(state = initialState, action) {
  switch (action.type) {
    case ACTIONS.PATCH:
      return { ...state, ...action.values };

    case ACTIONS.RESTORED: {
      const snapshot = action.snapshot || {};
      if (!snapshot.session) return state;
      const turns = Array.isArray(snapshot.turns) ? snapshot.turns : [];
      const review = turns.find((turn) => turn.id === snapshot.reviewTurnId && shouldReview(snapshot.trainingMode || state.trainingMode, turn));
      const retake = review && snapshot.retake?.turnId === review.id ? snapshot.retake : null;
      const pendingAnswer = snapshot.pendingAnswer?.answer ? snapshot.pendingAnswer : null;
      const draftText = (!snapshot.retake || retake) && typeof snapshot.draftText === "string" ? snapshot.draftText : "";
      const atRecap = Boolean(snapshot.report || snapshot.atRecap || (!review && isSessionComplete(snapshot.session)));
      let screen = review ? SCREENS.REVIEW : SCREENS.EXAM;
      if (retake) screen = retake.text ? SCREENS.RETAKE : SCREENS.EXAM;
      if (atRecap) screen = SCREENS.RECAP;
      const preparing = snapshot.session.phase === "part2_long" && !snapshot.part2Started
        && Number.isFinite(snapshot.prepEndsAt) && snapshot.prepEndsAt > action.now;
      return {
        ...state,
        ...SESSION_RESET,
        trainingMode: snapshot.trainingMode || state.trainingMode,
        practiceType: snapshot.practiceType || state.practiceType,
        questionBankSeason: snapshot.session.question_bank_season || "may-aug",
        session: snapshot.session,
        turns,
        activeTurnId: review?.id || null,
        retake: atRecap ? null : retake,
        nextSpeech: snapshot.nextSpeech || "",
        draftText,
        pendingAnswer,
        error: pendingAnswer ? { kind: ERROR_KINDS.SUBMISSION_INTERRUPTED } : null,
        sheet: !pendingAnswer && screen === SCREENS.EXAM && (!snapshot.retake || retake) && snapshot.draftOpen ? "type" : "",
        report: snapshot.report || "",
        reportStatus: snapshot.report ? "ready" : atRecap ? "failed" : "idle",
        prepEndsAt: preparing ? snapshot.prepEndsAt : null,
        prepPending: snapshot.session.phase === "part2_long" && snapshot.prepPending === true && !snapshot.part2Started,
        part2Started: Boolean(snapshot.part2Started),
        clockTick: action.now,
        screen,
      };
    }

    case ACTIONS.HOME:
      return { ...state, ...SESSION_RESET, screen: SCREENS.HOME };

    case ACTIONS.SESSION_STARTING:
      return { ...state, ...SESSION_RESET, busy: "starting" };

    case ACTIONS.SESSION_STARTED:
      return {
        ...state,
        busy: "",
        session: action.session,
        screen: SCREENS.EXAM,
        prepPending: action.session.phase === "part2_long",
        prepEndsAt: null,
        part2Started: false,
      };

    case ACTIONS.CUE_CARD_SHOWN:
      if (!state.prepPending || state.session?.phase !== "part2_long" || state.retake) return state;
      return { ...state, prepPending: false, prepEndsAt: action.now + PART2_PREP_SECONDS * 1000, clockTick: action.now };

    case ACTIONS.SESSION_FAILED:
      return { ...state, busy: "", error: action.error };

    case ACTIONS.ANSWER_SENDING:
      return {
        ...state,
        busy: "sending",
        error: null,
        pendingAnswer: null,
        marking: action.marking,
        screen: state.trainingMode === "practice" ? SCREENS.MARKING : state.screen,
      };

    case ACTIONS.ANSWER_SUCCEEDED: {
      const { data, turn } = action;
      const clarification = turn.phase === "part3" && turn.feedback?.kind === "clarification";
      const turns = clarification ? state.turns : [...state.turns, turn].slice(-SAVED_TURNS_LIMIT);
      const coaching = shouldReview(state.trainingMode, turn);
      const startPrep = Boolean(data.start_prep_timer) || (data.session?.phase === "part2_long" && state.session?.phase !== "part2_long");
      const complete = isSessionComplete(data.session);
      let screen = state.screen;
      if (coaching) screen = SCREENS.REVIEW;
      else if (complete) screen = SCREENS.RECAP;
      else screen = SCREENS.EXAM;
      return {
        ...state,
        busy: "",
        session: data.session,
        turns,
        draftText: "",
        activeTurnId: clarification ? state.activeTurnId : turn.id,
        nextSpeech: data.spoken_text || "",
        marking: null,
        prepPending: startPrep || (data.session?.phase === "part2_long" && state.prepPending),
        prepEndsAt: !startPrep && data.session?.phase === "part2_long" ? state.prepEndsAt : null,
        part2Started: startPrep ? false : state.part2Started,
        screen,
      };
    }

    case ACTIONS.ANSWER_FAILED:
      return {
        ...state,
        busy: "",
        error: action.error,
        pendingAnswer: action.pendingAnswer,
        marking: action.pendingAnswer ? state.marking : null,
        screen: action.pendingAnswer && state.screen === SCREENS.MARKING ? SCREENS.MARKING : SCREENS.EXAM,
      };

    case ACTIONS.NEXT_QUESTION:
      return {
        ...state,
        retake: null,
        marking: null,
        error: null,
        screen: isSessionComplete(state.session) ? SCREENS.RECAP : SCREENS.EXAM,
      };

    case ACTIONS.RETAKE_STARTED:
      return { ...state, draftText: "", retake: { turnId: action.turnId, text: "", duration: null }, screen: SCREENS.EXAM, error: null };

    case ACTIONS.RETAKE_DONE: {
      const attempt = { text: action.text, duration: action.duration, source: action.source };
      const turns = state.turns.map((turn) => (turn.id === action.turnId
        ? { ...turn, attemptCount: (turn.attemptCount ?? turn.retakes?.length ?? 0) + 1, retakes: [...(turn.retakes || []), attempt].slice(-3) }
        : turn));
      return {
        ...state,
        turns,
        draftText: "",
        retake: { turnId: action.turnId, ...attempt },
        screen: SCREENS.RETAKE,
      };
    }

    case ACTIONS.REPORT_REQUESTED:
      return { ...state, busy: "report", error: null, reportStatus: "loading", screen: SCREENS.RECAP };

    case ACTIONS.REPORT_SUCCEEDED:
      return { ...state, busy: "", report: action.report, reportStatus: "ready" };

    case ACTIONS.REPORT_FAILED:
      return { ...state, busy: "", reportStatus: "failed", error: action.error, screen: action.returnScreen || state.screen };

    case ACTIONS.ERROR:
      return { ...state, error: action.error };

    default:
      return state;
  }
}
