import { part1Total, questionsFor } from "./sessionView.js";

// Decide what an early end does from the current mode and submitted answers.
// The identity introduction is not an IELTS question.
export function endSessionPlan(trainingMode, session, { withRecap = true } = {}) {
  const answers = session?.candidate_answers || [];
  const answerCount = trainingMode === "mock"
    ? questionsFor(answers).length
    : answers.filter((answer) => answer.phase !== "identity").length;
  const part1 = part1Total(session);
  const part3 = session?.part3_target_count || 4;
  const type = session?.practice_type || "full";
  const expected = type === "part1" ? part1 : type === "part2" ? 2 : type === "part3" ? part3 : part1 + 2 + part3;
  return {
    answerCount,
    totalQuestions: Math.max(answerCount, expected),
    action: withRecap && trainingMode === "practice" && answerCount > 0 ? "recap" : "home",
  };
}
