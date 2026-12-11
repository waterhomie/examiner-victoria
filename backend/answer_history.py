import re

from .schemas import AnswerStats, CandidateAnswer, ExamSession


def save_answer_stats(
    session: ExamSession,
    answer: str,
    source: str,
    duration: float | None,
    phase: str,
) -> None:
    word_count = len(re.findall(r"[A-Za-z']+", answer))
    words_per_minute = None
    if duration and duration >= 2:
        words_per_minute = round(word_count / (duration / 60), 1)
    session.answer_stats.append(
        AnswerStats(
            phase=phase,
            source=source,
            duration=duration,
            word_count=word_count,
            words_per_minute=words_per_minute,
        )
    )
    session.candidate_answers.append(
        CandidateAnswer(
            phase=phase,
            question=session.current_question,
            answer=answer,
            source=source,
            duration=duration,
        )
    )
