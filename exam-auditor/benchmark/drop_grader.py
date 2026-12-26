"""The exact match of DROP as lm-eval 0.3.0 computed it (EleutherAI, MIT licence): normalisation and comparison are theirs, word for word.
Only what is needed to run it alone was put around it."""

import json
import re
import string
import sys

_ARTICLES = re.compile(r"\b(a|an|the)\b", re.UNICODE)


def _is_number(text):
    try:
        float(text)
        return True
    except ValueError:
        return False


def _remove_articles(text):
    return _ARTICLES.sub(" ", text)


def _white_space_fix(text):
    return " ".join(text.split())


def _remove_punc(text):
    exclude = set(string.punctuation)
    if not _is_number(text):
        return "".join(ch for ch in text if ch not in exclude)
    else:
        return text


def _fix_number(text):
    return str(float(text)) if _is_number(text) else text


def _tokenize(text):
    return re.split(" |-", text)


def _normalize(answer):
    tokens = [
        _white_space_fix(_remove_articles(_fix_number(_remove_punc(token.lower())))) for token in _tokenize(answer)
    ]
    tokens = [token for token in tokens if token.strip()]
    normalized = " ".join(tokens).strip()
    return normalized  # noqa: RET504


def exact_match(answer, golds):
    predicted = [_normalize(answer)]
    best = False
    for gold in golds:
        wanted = [_normalize(span) for span in gold]
        if gold[0].strip():
            best = best or (set(predicted) == set(wanted) and len(predicted) == len(wanted))
    return best


if __name__ == "__main__":
    a = json.load(sys.stdin)
    print(
        json.dumps(
            {
                "passed": exact_match(a["answer"], json.loads(a["expected"])),
                "why": f"compared {_normalize(a['answer'])[:80]!r}",
            }
        )
    )
