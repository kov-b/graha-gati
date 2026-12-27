#!/usr/bin/env bash
# The exam from anywhere, in a folder of its own: 24 questions that nothing has been tuned on, three times each. PAID, about 10 US cents.
#
#   REPO=<address of this repository> bash tools/exam.sh
#
# The key comes from ANTHROPIC_API_KEY or, on a Mac, from the Keychain entry named in KEYCHAIN. It is never printed and never written to a file.
# The results go to a branch of their own, whatever they say.
set -euo pipefail
REPO="${REPO:-$(git remote get-url origin)}"
[ -n "${ANTHROPIC_API_KEY:-}" ] || [ -z "${KEYCHAIN:-}" ] || ANTHROPIC_API_KEY="$(security find-generic-password -s "$KEYCHAIN" -w 2>/dev/null || true)"
export ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:-}"
[ -n "$ANTHROPIC_API_KEY" ] || { echo "No key: set ANTHROPIC_API_KEY in this shell, or name a Keychain entry in KEYCHAIN. Nothing was asked."; exit 1; }
command -v uv >/dev/null || { echo "uv is missing: https://docs.astral.sh/uv. Nothing was asked."; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git clone -q --depth 1 "$REPO" "$WORK/exam"
cd "$WORK/exam"
grep -q '^- {' evals/data/ask_agent/scenarios_fresh.yaml || { echo "No new questions, see docs/exams.md. Nothing was asked."; exit 1; }
# can the results be kept afterwards? Better to know before anything is paid
git push -q --dry-run origin "HEAD:refs/heads/results/exam-try" 2>/dev/null || { echo "This computer can't write to $REPO. Nothing was asked."; exit 1; }
echo "Preparing, two or three minutes ..."
make -s models/corpus.npz

# as the public container runs it (Dockerfile)
export HF_HUB_OFFLINE=1 ASTROFORGE_LLM_EFFORT="${EFFORT:-low}" ASTROFORGE_LLM_THINKING="${THINKING:-disabled}"
echo "24 new questions, three times each, about five minutes ..."
uv run --frozen python -m evals.exam --fresh --repeat 3 ${EXAM_ARGS:-} | tail -6 || true

git add evals/data/ask_agent
if git diff --cached --quiet; then echo "No results were written. What stands above says why."; exit 1; fi
BRANCH="results/exam-$(date -u +%Y%m%dT%H%M%SZ)"
git -c user.name=Maintainer -c user.email=maintainer@example.com commit -q -m "eval: an exam on Claude, 24 new questions three times each"
git push -q origin "HEAD:refs/heads/$BRANCH"
echo "Done. The results are on the branch $BRANCH."
