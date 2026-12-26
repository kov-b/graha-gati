"""What can be wrong with an exam. Each kind is a mistake that its author has made (LESSONS.md), and each finding carries a proof
that code can repeat."""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class Kind(StrEnum):
    CLAIM = "the claim isn't what the answers say"
    LEFT_OUT = "answers were left out of the count"
    COPIED = "exam questions were known before the exam"
    PATTERN = "the exam repeats the patterns of the practice questions"
    BLIND_GRADER = "the grader passes wrong answers"
    HARSH_GRADER = "the grader fails right answers"
    WRONG_KEY = "the answer key is wrong"
    OFF_TARGET = "the questions don't test what is claimed"
    REPEATED = "the same question is counted several times"
    PARTIAL_JUDGE = "the judge knew whose answer it was"
    JUDGE_SAW_LESS = "the judge saw less than the application"
    UNSTEADY = "the same question passes once and fails once"
    SMALL = "the numbers are too small for the claim"
    STRAW_MAN = "the opponent could not have won"
    OTHER_QUESTIONS = "the systems were counted on different questions"


class Weight(StrEnum):
    BREAKS = "the claim can't be made"
    WEAKENS = "the claim needs a correction or a warning"
    NOTE = "good to know"


class Finding(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    kind: Kind
    weight: Weight
    says: str = Field(min_length=10, description="What is wrong, in one or two plain sentences with its numbers")
    ids: list[str] = Field(default_factory=list, description="The questions or answers that show it")
    instead: str | None = Field(None, description="What could be said truthfully")
    proof: dict[str, Any] = Field(default_factory=dict, description="Which check to repeat, and what it gave")
    by: str = Field("code", description="Who found it: code, or the agent")
