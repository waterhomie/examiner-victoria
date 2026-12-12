from __future__ import annotations

import random
import re

from .question_bank import (
    EXTRA_CUE_CARDS,
    PART1_SECONDARY_TOPICS,
    PART1_STUDY_QUESTIONS,
    PART1_WORK_QUESTIONS,
)

from .question_bank import sep_dec_2026
from .schemas import QuestionBankSeason


PART1_GENERAL_FOLLOWUPS = [
    "What do you usually do during a typical weekday?",
    "What part of your daily routine do you enjoy most?",
]


APP_BASE_CUE_CARDS = [
    {
        "title": "an interesting building",
        "prompt": (
            "Describe a building that you think is interesting.\n\n"
            "You should say:\n"
            "- what the building is\n"
            "- where it is\n"
            "- what it looks like\n"
            "- and explain why you find it interesting"
        ),
        "follow_up": "Would you like to visit this building again? Why or why not?",
        "part3": [
            "What makes a building attractive to the public?",
            "Should architects give more importance to beauty or function?",
            "Why is it important to preserve some old buildings?",
            "How might public buildings change in the future?",
        ],
    },
    {
        "title": "a useful skill",
        "prompt": (
            "Describe a useful skill that you learned.\n\n"
            "You should say:\n"
            "- what the skill is\n"
            "- when and where you learned it\n"
            "- how you learned it\n"
            "- and explain why this skill is useful to you"
        ),
        "follow_up": "Would you like to become even better at this skill?",
        "part3": [
            "What skills are most important for young people today?",
            "Is it easier to learn practical skills online or face to face?",
            "Should schools spend more time teaching practical skills?",
            "How will the skills needed for work change in the future?",
        ],
    },
    {
        "title": "an inspiring person",
        "prompt": (
            "Describe a person who has inspired you.\n\n"
            "You should say:\n"
            "- who this person is\n"
            "- how you know this person\n"
            "- what qualities this person has\n"
            "- and explain how this person inspired you"
        ),
        "follow_up": "Would you like to be more like this person in the future?",
        "part3": [
            "What qualities make someone a good role model?",
            "Are famous people always suitable role models for young people?",
            "How can teachers motivate their students?",
            "Do people become less easily influenced as they get older?",
        ],
    },
]


ALL_CUE_CARDS = APP_BASE_CUE_CARDS + list(EXTRA_CUE_CARDS)
EXPECTED_CUE_CARD_COUNT = 73
ARCHIVE_SEASON = "may-aug"
DEFAULT_SEASON = sep_dec_2026.SEASON_ID


def _season_items(catalog, key, retained, additions):
    by_name = {entry[key]: entry for entry in catalog}
    included = [
        {**by_name[name], "category": category,
         "season_status": "core" if name in {"where you live", "hometown"} else "retained"}
        for category, names in retained.items() for name in names
    ]
    return [{"season_status": "new", **entry} for entry in additions] + included


SEASON_TOPICS = _season_items(
    PART1_SECONDARY_TOPICS, "name", sep_dec_2026.RETAINED_TOPICS, sep_dec_2026.NEW_TOPICS,
)
SEASON_CARDS = _season_items(
    ALL_CUE_CARDS, "title", sep_dec_2026.RETAINED_CARDS, sep_dec_2026.NEW_CARDS,
)


def _option(entry, key):
    name = entry[key]
    return {
        key: name,
        "id": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-"),
        "category": entry.get("category"),
        "status": entry.get("season_status"),
        **({"preview": entry["prompt"]} if key == "title" and entry.get("prompt") else {}),
    }


def get_question_bank_summary() -> dict[str, int]:
    part1_secondary_question_count = sum(
        len(topic["questions"]) for topic in PART1_SECONDARY_TOPICS
    )
    part1_identity_followup_count = len(PART1_STUDY_QUESTIONS) + len(PART1_WORK_QUESTIONS)
    return {
        "part1_topics": len(PART1_SECONDARY_TOPICS) + 2,
        "part1_secondary_topics": len(PART1_SECONDARY_TOPICS),
        "part1_total_questions": part1_secondary_question_count + part1_identity_followup_count,
        "part1_secondary_questions": part1_secondary_question_count,
        "part1_identity_followup_questions": part1_identity_followup_count,
        "part2_base_cards": len(APP_BASE_CUE_CARDS),
        "part2_extra_cards": len(EXTRA_CUE_CARDS),
        "part2_total_cards": len(ALL_CUE_CARDS),
        "part2_expected_cards": EXPECTED_CUE_CARD_COUNT,
        "part3_reference_questions": sum(len(card.get("part3", [])) for card in ALL_CUE_CARDS),
    }


# V4: display-only label for the home screen bank card. It describes the real
# source of the bank (candidate recall, May-August booklet). It is NOT an
# official IELTS label and carries no "new"/"retained" tagging.
QUESTION_BANK_LABEL = "May\u2013Aug candidate recall"


def get_practice_options() -> dict:
    return {
        "default_season": DEFAULT_SEASON,
        "seasons": [
            {
                "id": DEFAULT_SEASON,
                "label": "Sep–Dec 2026 · Mainland China",
                "note": "Candidate recall reference · Initial selection",
                "sources": list(sep_dec_2026.SOURCE_URLS),
                "reviewed_on": sep_dec_2026.REVIEWED_ON,
                "part1_topics": [_option(topic, "name") for topic in SEASON_TOPICS],
                "cue_cards": [_option(card, "title") for card in SEASON_CARDS],
            },
            {
                "id": ARCHIVE_SEASON,
                "label": "May–Aug · Archive",
                "note": "Candidate recall",
                "part1_topics": [_option(topic, "name") for topic in PART1_SECONDARY_TOPICS],
                "cue_cards": [_option(card, "title") for card in ALL_CUE_CARDS],
            },
        ],
        "part1_topics": [topic["name"] for topic in PART1_SECONDARY_TOPICS],
        "cue_cards": [{"title": card["title"]} for card in ALL_CUE_CARDS],
        "question_bank_label": QUESTION_BANK_LABEL,
    }


def choose_part1_topic(topic_name: str | None = None, season: QuestionBankSeason = ARCHIVE_SEASON) -> dict:
    pool = SEASON_TOPICS if season == DEFAULT_SEASON else PART1_SECONDARY_TOPICS
    if topic_name:
        normalized = topic_name.strip().lower()
        for topic in pool:
            if topic["name"].lower() == normalized:
                return topic
    return random.choice(pool)


def choose_cue_card(cue_card_title: str | None = None, season: QuestionBankSeason = ARCHIVE_SEASON) -> dict:
    pool = SEASON_CARDS if season == DEFAULT_SEASON else ALL_CUE_CARDS
    if cue_card_title:
        normalized = cue_card_title.strip().lower()
        for card in pool:
            if card["title"].lower() == normalized:
                return card
    return random.choice(pool)

