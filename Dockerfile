FROM python:3.11-slim

# Install ffmpeg (needed by yt-dlp to merge video+audio)
RUN apt-get update && apt-get install -y ffmpeg

# Prevent Python from buffering logs (helps debugging on Render)
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Copy dependency file first (improves Docker caching)
COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the project
COPY . .

# Render expects the service to listen on port 10000
EXPOSE 10000

CMD ["uvicorn","main:app","--host","0.0.0.0","--port","10000"]
