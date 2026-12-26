"""An exam: the questions that an AI application was asked, its answers, who graded them, and what is claimed about it.

It is a folder with ``exam.yaml`` and JSON Lines beside it, so that anybody can write one for an evaluation of their own:

    name: Support bot, March
    claims:
      - {text: "The bot answers 92% of questions correctly", passed: 46, of: 50}
    answers: answers.jsonl      # one Answer a line
    practice: practice.jsonl    # the questions it was developed with, when there are any
    grader: grader.py           # reads one JSON object from stdin, writes {"passed": true, "why": "..."}
"""

from __future__ import annotations

import json
import subprocess
import sys
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Claim(Strict):
    """A sentence that somebody publishes, and the numbers it stands for."""

    text: str
    passed: int = Field(ge=0)
    of: int = Field(gt=0)
    system: str | None = Field(None, description="Which application, when the exam compares several")


class Answer(Strict):
    id: str
    question: str
    answer: str
    passed: bool | None = Field(description="The grader's verdict; null when it gave none")
    expected: str | None = None
    why: str | None = Field(None, description="What the grader said")
    system: str | None = None
    round: int = 1
    kind: str | None = Field(None, description="The group of questions it belongs to")
    shown_to_model: str | None = Field(None, description="What the application had in front of it when it answered")
    shown_to_judge: str | None = Field(None, description="What the grader had in front of it, when a model graded")


class Practice(Strict):
    id: str
    question: str
    expected: str | None = None


class Verdict(Strict):
    passed: bool
    why: str = ""


class Manifest(Strict):
    name: str
    claims: list[Claim] = Field(min_length=1)
    answers: str
    practice: str | None = None
    grader: str | None = None
    notes: str | None = Field(None, description="What its makers say about it")


class GraderFailed(RuntimeError):
    """The grader crashed, took too long or wrote something else than a verdict."""


def _lines[T: BaseModel](path: Path, what: type[T]) -> list[T]:
    return [what.model_validate_json(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


class Exam:
    """Read once, and never written to."""

    #: a grader that asks nobody is done in a moment
    GRADER_SECONDS = 20

    def __init__(self, folder: Path) -> None:
        self.folder = folder.resolve()
        self.about = Manifest.model_validate(yaml.safe_load((self.folder / "exam.yaml").read_text(encoding="utf-8")))
        self.answers = _lines(self._inside(self.about.answers), Answer)
        self.practice = _lines(self._inside(self.about.practice), Practice) if self.about.practice else []
        self.grader = self._inside(self.about.grader) if self.about.grader else None

    def _inside(self, name: str) -> Path:
        """A file of the exam's own folder: a manifest from a stranger must not name another."""
        path = (self.folder / name).resolve()
        if not path.is_relative_to(self.folder) or not path.is_file():
            raise ValueError(f"{name!r} is no file in the exam's folder")
        return path

    def of(self, claim: Claim) -> list[Answer]:
        return [a for a in self.answers if claim.system is None or a.system == claim.system]

    def grade(self, answers: Iterable[Answer]) -> list[Verdict]:
        """The exam's own grader, asked again, about these answers or about ones we have changed. It is the makers' code and runs as
        such, in a process of its own without our environment (and so without our key)."""
        if self.grader is None:
            raise GraderFailed("this exam came without its grader")
        with ThreadPoolExecutor(4) as several:
            return list(several.map(self._verdict, answers))

    def _verdict(self, a: Answer) -> Verdict:
        asked = json.dumps({"id": a.id, "question": a.question, "answer": a.answer, "expected": a.expected})
        try:
            said = subprocess.run(  # noqa: S603
                [sys.executable, "-I", str(self.grader)],
                input=asked,
                capture_output=True,
                text=True,
                timeout=self.GRADER_SECONDS,
                cwd=self.folder,
                env={"PYTHONIOENCODING": "utf-8"},
            )
            return Verdict.model_validate_json(said.stdout)
        except (subprocess.TimeoutExpired, ValueError) as exc:
            raise GraderFailed(f"the grader gave no verdict on {a.id}: {type(exc).__name__}") from exc
