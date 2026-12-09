"""Lightweight sanity checks for the Examiner Victoria backend question bank.

Run with:
    python validate_question_bank.py
"""

from collections import Counter
from importlib import import_module
from pathlib import Path

from backend.question_bank import (
    EXTRA_CUE_CARDS,
    PART1_SECONDARY_TOPICS,
    PART1_STUDY_QUESTIONS,
    PART1_WORK_QUESTIONS,
    PDF_CUE_CARDS,
    PDF_PART1_SECONDARY_TOPICS,
)

from backend.question_bank_service import SEASON_CARDS, SEASON_TOPICS, get_practice_options

APP_BUILT_IN_CUE_CARD_COUNT = 3
APP_BUILT_IN_PART3_REFERENCE_COUNT = 12
PROJECT_ROOT = Path(__file__).resolve().parent


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def main():
    catalog_module = import_module("backend.question_bank.catalog")
    pdf_recall_module = import_module("backend.question_bank.pdf_recall")
    require(
        catalog_module.EXTRA_CUE_CARDS is EXTRA_CUE_CARDS,
        "The package catalog export is not stable.",
    )
    require(
        pdf_recall_module.PDF_CUE_CARDS is PDF_CUE_CARDS,
        "The package PDF recall export is not stable.",
    )
    require(
        PART1_SECONDARY_TOPICS is PDF_PART1_SECONDARY_TOPICS,
        "Part 1 secondary topic exports are inconsistent.",
    )
    require(
        not (PROJECT_ROOT / "question_bank.py").exists(),
        "The legacy root question_bank.py module must not exist.",
    )
    require(
        not (PROJECT_ROOT / "pdf_recall_question_bank.py").exists(),
        "The legacy root pdf_recall_question_bank.py module must not exist.",
    )

    part1_secondary_count = sum(
        len(topic.get("questions", [])) for topic in PART1_SECONDARY_TOPICS
    )
    part1_total_count = (
        part1_secondary_count
        + len(PART1_STUDY_QUESTIONS)
        + len(PART1_WORK_QUESTIONS)
    )

    require(PART1_SECONDARY_TOPICS, "Part 1 secondary topics are empty.")
    require(EXTRA_CUE_CARDS, "Part 2 cue cards are empty.")

    for topic in PART1_SECONDARY_TOPICS:
        require(topic.get("name"), "A Part 1 topic is missing its name.")
        require(topic.get("questions"), f"Part 1 topic {topic.get('name')} has no questions.")

    titles = [card.get("title") for card in EXTRA_CUE_CARDS]
    duplicate_titles = [
        title for title, count in Counter(titles).items() if title and count > 1
    ]
    require(not duplicate_titles, f"Duplicate cue-card titles found: {duplicate_titles}")

    for index, card in enumerate(EXTRA_CUE_CARDS, start=1):
        label = card.get("title") or f"card #{index}"
        require(card.get("title"), f"{label} is missing title.")
        require(card.get("prompt"), f"{label} is missing prompt.")
        require(card.get("follow_up"), f"{label} is missing follow_up.")
        require(card.get("part3"), f"{label} has no Part 3 questions.")
        require(
            len(card.get("part3", [])) >= 4,
            f"{label} should have at least 4 Part 3 questions.",
        )

    seasonal = get_practice_options()["seasons"][0]
    for key in ("part1_topics", "cue_cards"):
        options = seasonal[key]
        require(options and all(item["category"] for item in options), f"Missing seasonal {key} or category")
        ids = [item["id"] for item in options]
        require(all(ids) and len(ids) == len(set(ids)), f"Duplicate or empty seasonal {key} ID")
    for topic in SEASON_TOPICS:
        questions = topic["questions"]
        minimum = 4 if topic["season_status"] == "new" else 1
        require(len(questions) >= minimum and len(set(questions)) == len(questions),
                f"Invalid seasonal Part 1 topic: {topic['name']}")
    for card in SEASON_CARDS:
        require(all(card.get(key) for key in ("title", "prompt", "follow_up")), "Incomplete seasonal cue card")
        questions = card["part3"]
        require(len(questions) >= 4 and len(set(questions)) == len(questions),
                f"Invalid seasonal Part 3 questions: {card['title']}")
    print("Question bank sanity check passed.")
    print(f"Sep-Dec 2026: {len(SEASON_TOPICS)} Part 1 topics, {len(SEASON_CARDS)} Part 2 cue cards.")
    print(f"Part 1 topics: {len(PART1_SECONDARY_TOPICS) + 2}")
    print(f"Part 1 questions: {part1_total_count}")
    print(f"Part 2 bank cue cards: {len(EXTRA_CUE_CARDS)}")
    print(
        "Part 2 app total cue cards: "
        f"{len(EXTRA_CUE_CARDS) + APP_BUILT_IN_CUE_CARD_COUNT}"
    )
    print(
        "Part 3 reference questions: "
        f"{sum(len(card['part3']) for card in EXTRA_CUE_CARDS) + APP_BUILT_IN_PART3_REFERENCE_COUNT}"
    )


if __name__ == "__main__":
    main()
