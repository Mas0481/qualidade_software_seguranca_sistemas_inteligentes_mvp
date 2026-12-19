# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ALUNO_DATA_DIR=/app/runtime
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --gid 10001 aluno \
    && useradd --uid 10001 --gid aluno --no-create-home aluno \
    && mkdir -p /app/runtime \
    && chown aluno:aluno /app/runtime
COPY backend/app/ ./backend/app/
COPY backend/test_report.py ./backend/test_report.py
COPY artifacts/ ./artifacts/
COPY data/data.csv ./data/data.csv
COPY notebooks/aluno_em_foco_final.ipynb ./notebooks/aluno_em_foco_final.ipynb
COPY --from=frontend /build/dist/ ./frontend/dist/
USER aluno
EXPOSE 8002
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8002/api/health', timeout=3)"
CMD ["python", "-m", "uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8002"]

FROM runtime AS validation
COPY backend/tests/ ./backend/tests/
COPY experiments/binary/ ./experiments/binary/
RUN python -m pytest backend/tests -q -p no:cacheprovider --basetemp=/tmp/aluno-tests --junitxml=/tmp/test-results.xml \
    && python backend/test_report.py /tmp/test-results.xml /tmp/test-report.json \
    && touch /tmp/model-verified

FROM runtime AS application
# A dependência desta etapa impede publicar a imagem final se os testes falharem.
COPY --from=validation /tmp/model-verified /app/model-verified

COPY --from=validation /tmp/test-report.json /app/reports/test-report.json
