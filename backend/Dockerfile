FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./backend
COPY db ./db

EXPOSE 8000

CMD ["sh", "-c", "python db/seed.py && uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
