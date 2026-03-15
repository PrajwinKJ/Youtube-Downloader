import yt_dlp, shutil, os
import os
import tempfile
import urllib.parse
from fastapi import FastAPI
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from fastapi.staticfiles import StaticFiles

secret_cookie="/etc/secrets/cookies.txt"
local_cookie="/tmp/cookies.txt"

if os.path.exists(secret_cookie):
    shutil.copy(secret_cookie,local_cookie)

app = FastAPI()


class Data(BaseModel):
    url: str
    format: str
    quality: str


def _stream_and_delete(path: str, chunk_size: int = 256 * 1024):
    """Yield file in chunks, then delete it from the temp dir."""
    try:
        with open(path, "rb") as f:
            while chunk := f.read(chunk_size):
                yield chunk
    finally:
        try:
            os.remove(path)
            os.rmdir(os.path.dirname(path))
        except OSError:
            pass


@app.post("/download")
def download(data: Data):
    quality_map = {
        "best":  "bestvideo+bestaudio/best",
        "2160":  "bestvideo[height<=2160]+bestaudio/best[height<=2160]",
        "1440":  "bestvideo[height<=1440]+bestaudio/best[height<=1440]",
        "1080":  "bestvideo[height<=1080]+bestaudio/best[height<=1080]",
        "720":   "bestvideo[height<=720]+bestaudio/best[height<=720]",
        "480":   "bestvideo[height<=480]+bestaudio/best[height<=480]",
        "360":   "bestvideo[height<=360]+bestaudio/best[height<=360]",
        "240":   "bestvideo[height<=240]+bestaudio/best[height<=240]",
    }

    fmt = quality_map.get(data.quality, "bestvideo+bestaudio/best")
    tmpdir = tempfile.mkdtemp()

    ydl_opts = {
    "format": fmt,
    "outtmpl": os.path.join(tmpdir, "%(title)s.%(ext)s"),
    "merge_output_format": "mp4",
    "cookiefile":local_cookie,
    "quiet": True,
    "extractor_args": {
        "youtube": {
            "player_client": ["web", "default", "ios"]
        }
    },
    "http_headers": {
        "User-Agent": "Mozilla/5.0"
    }
}


    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(data.url, download=True)
            title = info.get("title", "video")

        files = os.listdir(tmpdir)
        if not files:
            return JSONResponse(status_code=500, content={"success": False, "message": "Download produced no file."})

        filepath = os.path.join(tmpdir, files[0])
        safe_title = urllib.parse.quote(title)

        return StreamingResponse(
            _stream_and_delete(filepath),
            media_type="video/mp4",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{safe_title}.mp4",
                "Content-Length": str(os.path.getsize(filepath)),
                "X-Video-Title": safe_title,
            },
        )

    except Exception as e:
        return JSONResponse(status_code=500, content={"success": False, "message": str(e)})


app.mount("/", StaticFiles(directory=os.path.dirname(__file__), html=True), name="static")