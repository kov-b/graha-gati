"""The exams and the gate: how good are the answers, and is a change allowed? docs/exams.md tells their history."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "evals" / "data"
#: a made-up person's chart, as the page sends it
CHART = ROOT / "api" / "tests" / "fixtures" / "ask_context_positions.txt"
#: the model that searches the classical texts, and the index built with it (``make setup``)
MODELS = ROOT / "models" / "rag"
INDEX = ROOT / "models" / "corpus.npz"
