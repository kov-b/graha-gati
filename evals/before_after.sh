#!/usr/bin/env bash
# PAID, about 22 US cents (DUMMY=1: free, a stand-in answers). Asks the questions of the next exam to an older version of the app and to this one,
# three times each, at the same time and about the same births, and keeps both runs. Whoever reads the answers isn't told which is which.
#
#     evals/before_after.sh COMMIT      COMMIT has the new questions already and the app as it was
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
before=$(git rev-parse --verify "${1:?which commit is the old version?}^{commit}")
[ -n "${DUMMY:-}" ] || [ -n "${ANTHROPIC_API_KEY:-}" ] || { echo "No key: set ANTHROPIC_API_KEY first. Nothing was asked."; exit 2; }
git diff --quiet HEAD -- || { echo "There are changes that are not committed. Nothing was asked."; exit 2; }
for f in evals/data/ask_agent/scenarios_fresh.yaml evals/year_ahead.py; do
  git diff --quiet "$before" HEAD -- "$f" || { echo "$f isn't the same in both versions. Nothing was asked."; exit 2; }
done
make models/corpus.npz >/dev/null

out="$PWD/evals/data/ask_agent/compared"
old=$(mktemp -d)/graha-gati
git worktree add -q --detach "$old" "$before"
trap 'git worktree remove --force "$old"' EXIT
mkdir -p "$out/before" "$out/after" "$old/models"
cp -R models/. "$old/models/"

ask() { # folder, where the run goes
  cd "$1"
  uv sync --frozen --quiet
  # exit 1 only says that not all of them passed
  ASTROFORGE_LLM_EFFORT=low ASTROFORGE_LLM_THINKING=disabled HF_HUB_OFFLINE=1 \
    uv run --frozen python -m evals.exam --fresh --repeat 3 --out "$2" ${DUMMY:+--dummy} >"$2/log.txt" 2>&1 || [ $? -eq 1 ]
}
echo "Asking 72 questions of each version. That takes 6 to 10 minutes; nothing is shown meanwhile."
(ask "$old" "$out/before") & a=$!
(ask "$PWD" "$out/after") & b=$!
failed=0; wait $a || failed=1; wait $b || failed=1
for v in before after; do echo "$v: $(tail -n 1 "$out/$v/log.txt")"; done
rm -f "$out"/*/log.txt
exit $failed
