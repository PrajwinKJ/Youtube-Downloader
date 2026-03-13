import yt_dlp
from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.staticfiles import StaticFiles
import os


app=FastAPI()

class Data(BaseModel):
    url: str
    format: str
    quality:str 



@app.post("/download")
def download(data: Data):
    quality_map = {
            "best": "bestvideo+bestaudio/best",
            "2160": "bestvideo[height<=2160]+bestaudio/best[height<=2160]",
            "1440": "bestvideo[height<=1440]+bestaudio/best[height<=1440]",
            "1080": "bestvideo[height<=1080]+bestaudio/best[height<=1080]",
            "720":  "bestvideo[height<=720]+bestaudio/best[height<=720]",
            "480":  "bestvideo[height<=480]+bestaudio/best[height<=480]",
            "360":  "bestvideo[height<=360]+bestaudio/best[height<=360]",
            "240":  "bestvideo[height<=240]+bestaudio/best[height<=240]",
    }
    fmt = quality_map.get(data.quality, "bestvideo+bestaudio/best")

    opts = {
        "format": fmt,
        "outtmpl": os.path.join(os.path.expanduser("~/Downloads"), "%(title)s [%(id)s].%(ext)s"),
    }

    with yt_dlp.YoutubeDL(opts) as ydl:
        try:
            file = ydl.extract_info(url=data.url, download=True)
            return {
                "success": True,
                "title": file["title"]
            }
        except Exception as e:
            return {
                "success": False,
                "message": str(e)
            }

app.mount("/", StaticFiles(directory=os.path.dirname(__file__), html=True), name="static")