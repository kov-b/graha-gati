# Graha Gati. `make` lists the targets.
UV := uv
RUN := $(UV) run --frozen
MODELS := models/rag
INDEX := models/corpus.npz
# how Claude is set on the live site (Dockerfile), so that a paid test measures what visitors get
LIVE := ASTROFORGE_LLM_EFFORT=low ASTROFORGE_LLM_THINKING=disabled ASTROFORGE_ASK_GROUNDED=true
.DEFAULT_GOAL := help
.PHONY: help setup check page gate run exam example audit

help:
	@grep -hE '^[a-z]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-8s %s\n", $$1, $$2}'

setup: $(INDEX) ## everything that check and run need: packages, the small search model (90 MB), the search index
	cd web && npm ci --no-audit --no-fund

$(INDEX): library/sources.yaml library/glossary.json $(wildcard library/texts/*)
	$(UV) sync --frozen
	HF_HUB_DISABLE_XET=1 $(RUN) python -c "from astroforge_api.rag.embeddings import download; download('$(MODELS)')"
	$(RUN) python -m astroforge_api.rag.memory build --root . --sources library/sources.yaml --models $(MODELS) --out $(INDEX)

check: page ## what the automatic checks run: style, types, tests, the page and the gate. Free: no key, no model, no database
	$(RUN) ruff check .
	$(RUN) ruff format --check .
	$(RUN) mypy
	$(RUN) pytest -q
	cd web && npm run check && npm test
	$(MAKE) gate

page: ## build the page into web/dist
	cd web && npm run build

gate: $(if $(CLAUDE),$(INDEX)) ## may a change of a prompt, a rule, the model or the search ship? Free. CLAUDE=1 also asks Claude (paid), ACCEPT=1 makes this run the baseline
	$(if $(CLAUDE),$(LIVE)) $(RUN) python -m evals.gate $(if $(CLAUDE),--claude --record) $(if $(ACCEPT),--record --accept)

run: page ## the service at http://localhost:8080. With ANTHROPIC_API_KEY Claude answers (paid), without it a stand-in
	ASTROFORGE_LLM_PROVIDER=$(if $(ANTHROPIC_API_KEY),anthropic,fake) ASTROFORGE_LLM_MODEL=claude-haiku-5-5 \
	$(LIVE) ASTROFORGE_ASK_TOOLS=true ASTROFORGE_YEAR_AHEAD=true \
	ASTROFORGE_DEMO_SITE=web/dist ASTROFORGE_RAG_MODEL_DIR=$(MODELS) ASTROFORGE_RAG_INDEX=$(INDEX) HF_HUB_OFFLINE=1 \
	$(RUN) uvicorn --factory astroforge_api.public_app:create_app --port 8080 --no-access-log

exam: $(INDEX) ## PAID, about 10 US cents: ask Claude the questions of the exam and keep the result. It needs new questions: docs/exams.md. KARAKAS=1: 8 questions, 1 cent
	$(LIVE) $(RUN) python -m evals.exam $(if $(KARAKAS),--karakas,--fresh)

example: $(INDEX) ## PAID, less than 1 US cent: the answer that Astro AI shows as an example. FALSE="what is false in it" asks once more, three times at most
	$(LIVE) $(RUN) python -m evals.example_answer $(if $(FALSE),--false "$(FALSE)")

audit: ## can our own exam of 23 December be believed? The exam auditor's free checks (exam-auditor/README.md)
	$(RUN) exam-auditor check exam-auditor/cases/ours-23-december
