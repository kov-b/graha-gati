"""The blind comparison reads every answer, or says how many it hasn't (``evals/compare_versions.py``)."""

from __future__ import annotations

import json

from evals.compare_versions import read_all

PART = [{"row": n} for n in range(12, 24)]


def read(rows):
    return [{"row": r["row"], "reply": "yes"} for r in rows]


def test_what_a_reader_leaves_out_goes_to_the_next(tmp_path):
    """31 December: 1 of 12 came back, and the result was made from it."""
    asked = []

    def reader(some):
        asked.append([r["row"] for r in some])
        return read(some[:1] if len(asked) == 1 else some)

    said = read_all(tmp_path, 1, PART, reader)
    assert sorted(said) == [r["row"] for r in PART] and asked == [[*range(12, 24)], [*range(13, 24)]]
    assert len(json.loads((tmp_path / "01.json").read_text())) == 1  # the first reading stays as it was


def test_a_kept_reading_is_not_paid_twice(tmp_path):
    (tmp_path / "01.json").write_text(json.dumps(read(PART)))
    assert len(read_all(tmp_path, 1, PART, lambda some: 1 / 0)) == 12


def test_without_money_it_stops_and_what_is_missing_stays_missing(tmp_path):
    (tmp_path / "01.json").write_text(json.dumps(read(PART[:1])))
    assert sorted(read_all(tmp_path, 1, PART, lambda some: None)) == [12]
