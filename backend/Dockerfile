FROM python:3.12-slim

WORKDIR /app

# Install system deps (wget for healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends wget \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 --ingroup appgroup appuser

USER appuser

# Run Alembic migrations then start Uvicorn
CMD ["sh", "-c", "until alembic upgrade head; do echo 'Migration failed, retrying in 5s...'; sleep 5; done && uvicorn main:app --host 0.0.0.0 --port 8000 --workers 2"]
