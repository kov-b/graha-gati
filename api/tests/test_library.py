"""The classical texts: only allowed licences get in, a passage's id survives a rebuild, long sections split at sentence ends, passages of
their time are marked or held back, the search finds what is meant, and an answer can only cite what was found for it."""

from __future__ import annotations

import re
from itertools import pairwise
from pathlib import Path

import pytest

from astroforge_api.rag import chunking, citations, licences, review, sources
from astroforge_api.rag.loaders import LOADERS
from astroforge_api.rag.memory import MemoryIndex

ROOT = Path(__file__).resolve().parents[2]
INDEX, MODELS = ROOT / "models" / "corpus.npz", ROOT / "models" / "rag"


def test_only_allowed_licences_get_in_and_the_others_are_named(tmp_path):
    path = tmp_path / "sources.yaml"
    path.write_text("""
sources:
  - {id: ok, title: A book, author: A. Author, edition: First, year: 1885, licence: public-domain, language: en, loader: markdown, path: doc.md}
  - {id: none, title: T, author: A, language: en, loader: markdown, path: doc.md}
  - {id: proprietary, title: T, author: A, licence: all-rights-reserved, language: en, loader: markdown, path: doc.md}
  - {id: undated, title: T, author: A, licence: public-domain, language: en, loader: markdown, path: doc.md}
""")
    accepted, refused = sources.read(path)
    assert [s.id for s in accepted] == ["ok"]
    assert {r.id: r.reason for r in refused} == {
        "none": "no licence given",
        "proprietary": "licence 'all-rights-reserved' is not on the allow-list",
        "undated": "a public-domain source must give its edition's year",
    }


def test_our_own_sources_are_all_accepted_and_their_passages_have_an_id_each():
    accepted, refused = sources.read(ROOT / "library" / "sources.yaml")
    assert refused == [] and {s.id: s.licence for s in accepted} == {
        "grahagati-glossary": "owner", "brihat-jataka-1885": "public-domain", "brihat-samhita-1884": "public-domain"}  # fmt: skip
    ids = [c.id for s in accepted for sec in LOADERS[s.loader](ROOT / s.path)
           for c in chunking.chunk(s.id, sec.chapter, sec.verse, sec.heading, sec.text, s.metadata())]  # fmt: skip
    assert len(ids) == len(set(ids)) == 3381


def test_review_flags_are_pointers_not_filters():
    assert review.flags("A person born in this yoga will be a Brahmin and will die young.") == ["caste", "death"]
    assert review.flags("Saturn in the 10th house gives steady work.") == []


def test_a_chapter_on_death_or_the_length_of_life_is_flagged_whole():
    for chapter in ("Chapter 6: On Balarishta or Early Death", "Chapter 25: On Death",
                    "Chapter 7: On Ayurdaya or the Determination of the Length of Life"):  # fmt: skip
        assert review.chapter_flags(chapter) == ["death"], chapter
    assert review.chapter_flags("Chapter 8: On Planetary Divisions and Sub-divisions of Life Known as Dasas") == []
    assert review.chapter_flags("Part 1, Chapter 46: On Portents") == []


def test_long_sections_split_at_sentences_with_an_overlap():
    sentence = "Saturn " + "slowly " * 20 + "teaches."
    parts = chunking.chunk("s", "c", "1", "h", " ".join([sentence] * 30), {})
    assert len(parts) > 1 and all(p.words <= chunking.MAX_WORDS for p in parts)
    for a, b in pairwise(parts):
        assert b.text.startswith(a.text.rsplit(". ", 1)[-1].rstrip("."))  # the overlap: the last sentence again
    assert len({p.id for p in parts}) == len(parts)


def test_cleaning():
    assert chunking.clean("  Sun\u0007  in\n\nLeo  ") == "Sun in Leo"
    assert chunking.clean("") == "" and chunking.chunk("s", "c", "1", "h", "   ", {}) == []


def test_the_allow_list_explains_each_licence():
    assert licences.check("owner") is None and licences.check("CC-BY-4.0") is None
    assert all(len(why) > 20 for why in licences.ALLOWED.values())


@pytest.mark.parametrize("book", ["brihat-jataka-1885", "brihat-samhita-1884"])
def test_a_proofread_stanzas_heading_is_its_printed_number(book):
    """Ask cites the heading, so a number fixed while proofreading ("68." for a printed "63.") fixes the heading."""
    md = (ROOT / "library" / "texts" / f"{book}.md").read_text()
    pairs = re.findall(r"^## Stanza (\d+)\n\n(\d+)\.", md, re.MULTILINE)
    assert len(pairs) > 400
    assert [(h, n) for h, n in pairs if h != n] == []


def test_citations_to_anything_not_retrieved_are_removed():
    answer = "Saturn teaches patience [c:aaaaaa111111]. Jupiter expands [c:bbbbbb222222] and [c:cccccc333333]."
    clean, invalid = citations.validate(answer, {"aaaaaa111111", "cccccc333333"})
    assert invalid == ["bbbbbb222222"]
    assert clean == "Saturn teaches patience [c:aaaaaa111111]. Jupiter expands and [c:cccccc333333]."
    assert citations.validate("No citations.", set()) == ("No citations.", [])
    # written like a citation but malformed: invented too
    # a mark Claude really left where it had found nothing: a reader saw it
    assert citations.validate("Slow work [c:search pending].", {"aaaaaa111111"}) == ("Slow work.", ["search pending"])
    clean, invalid = citations.validate("Saturn [c:7] and [C:aaaaaa111111] and [c: aaaaaa111111].", {"aaaaaa111111"})
    assert clean == "Saturn and and." and invalid == ["7", "aaaaaa111111", "aaaaaa111111"]


@pytest.fixture(scope="module")
def index():
    if not INDEX.exists() or not MODELS.exists():
        pytest.skip("the search has not been prepared (make setup)")
    return MemoryIndex.load(INDEX)


def test_the_search_finds_meaning_and_not_only_words(index):
    assert "sadesati" in [h.verse for h in index.search(None, "Elinati Shani Ardhashtama", k=5)]  # by its words
    found = index.search(MODELS, "Is my seven and a half year Saturn period starting?", k=5)
    assert "sadesati" in [h.verse for h in found]
    assert max(sum(h.source == s for h in found) for s in index.sources) <= 3  # no source crowds the others out


def test_what_is_held_back_is_never_found_and_the_rest_comes_with_a_note(index):
    assert review.blocked() == ["death", "ocr"]
    assert not any({"death", "ocr"} & set(h.review) for h in index.hits)
    noted = [h for h in index.search(None, "Brahmins", k=8) if "caste" in h.review]
    assert noted and "historical" in (review.note_for(noted[0].review) or "")
