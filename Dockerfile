# The public service in one image: the page, Ask, Your year ahead and the MCP tools. No database, no accounts, nothing kept.
#   docker build -t graha-gati .
#   docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati       then http://localhost:8080

# ---------- the page ----------
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS page
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY web ./
# the engine's tables; and the numbers on the page come from the result files and from the code itself
COPY engine/src/astrology_core/data /src/engine/src/astrology_core/data
COPY api/src/astroforge_api/ai /src/api/src/astroforge_api/ai
COPY evals/data /src/evals/data
# the About page takes the exam auditor's numbers from its results
COPY exam-auditor/benchmark /src/exam-auditor/benchmark
RUN npm run build

# ---------- the service ----------
FROM python:3.13-slim@sha256:e48f59cdba69a3cbd9ed2cf0f348d90d45a8d350d98134cf1070bc106ee9ed90 AS service
COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv UV_NO_CACHE=1
WORKDIR /src
COPY pyproject.toml uv.lock ./
COPY engine/pyproject.toml engine/
COPY api/pyproject.toml api/
COPY mcp-server/pyproject.toml mcp-server/
COPY exam-auditor/pyproject.toml exam-auditor/
RUN uv sync --frozen --no-dev --package graha-mcp --no-install-workspace
COPY engine/src engine/src
COPY api/src api/src
COPY mcp-server/src mcp-server/src
RUN uv sync --frozen --no-dev --package graha-mcp --no-editable
# the texts Claude can search, and the small model that searches them (each text's licence is checked again)
COPY library library
ENV HF_HUB_DISABLE_XET=1
RUN /app/.venv/bin/python -c "from astroforge_api.rag.embeddings import download; download('/models/rag')" \
    && /app/.venv/bin/python -m astroforge_api.rag.memory build --root /src --sources /src/library/sources.yaml \
        --models /models/rag --out /models/corpus.npz

FROM python:3.13-slim@sha256:e48f59cdba69a3cbd9ed2cf0f348d90d45a8d350d98134cf1070bc106ee9ed90
RUN python -m pip uninstall --yes --quiet pip && rm -rf /usr/local/lib/python3.13/ensurepip \
    && useradd --create-home --uid 10001 --shell /usr/sbin/nologin graha
WORKDIR /app
COPY --from=service /app/.venv /app/.venv
COPY --from=service /models /models
COPY --from=page /src/web/dist /app/site
COPY LICENSE NOTICE /app/
# MALLOC_ARENA_MAX: threads share their memory pools; the machine it runs on has 512 MB
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HF_HUB_OFFLINE=1 PORT=8080 \
    MALLOC_ARENA_MAX=2 \
    ASTROFORGE_ENVIRONMENT=production ASTROFORGE_DEMO_SITE=/app/site \
    ASTROFORGE_RAG_MODEL_DIR=/models/rag ASTROFORGE_RAG_INDEX=/models/corpus.npz \
    ASTROFORGE_ASK_TOOLS=true ASTROFORGE_ASK_GROUNDED=true ASTROFORGE_YEAR_AHEAD=true ASTROFORGE_LLM_PROVIDER=anthropic ASTROFORGE_LLM_MODEL=claude-haiku-5-5 \
    ASTROFORGE_LLM_EFFORT=low ASTROFORGE_LLM_THINKING=disabled \
    ASTROFORGE_LLM_PRICE_INPUT_PER_MTOK=0.10 ASTROFORGE_LLM_PRICE_OUTPUT_PER_MTOK=0.50
USER graha
EXPOSE 8080
STOPSIGNAL SIGTERM
CMD ["sh", "-c", "exec uvicorn --factory astroforge_api.public_app:create_app --host 0.0.0.0 --port \"$PORT\" --no-access-log --timeout-graceful-shutdown 10"]
