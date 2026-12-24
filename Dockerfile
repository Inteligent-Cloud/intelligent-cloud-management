FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -r -u 10001 appuser
COPY app.py reports.py wsgi.py ./
COPY static ./static
USER appuser
EXPOSE 8080
CMD ["gunicorn","--preload","--workers","2","--threads","4","--bind","0.0.0.0:8080","wsgi:application"]
