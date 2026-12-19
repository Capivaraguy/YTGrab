from __future__ import annotations

import json
import os
import subprocess
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.downloader import (
    APP_DATA_DIR,
    BUNDLE_ROOT,
    DEFAULT_DOWNLOAD_DIR,
    DownloadManager,
    DownloadRequest,
    PlaylistItemInfo,
    inspect_url,
    resolve_tool,
)

STATIC_DIR = BUNDLE_ROOT / "app" / "static"
USERSCRIPT_FILE = BUNDLE_ROOT / "userscript" / "ytgrab.user.js"
EXTENSION_FILE = BUNDLE_ROOT / "ytgrab-firefox.xpi"
CONFIG_FILE = APP_DATA_DIR / "config.json"


def load_settings() -> dict[str, Any]:
    defaults: dict[str, Any] = {
        "video_dir": str(DEFAULT_DOWNLOAD_DIR),
        "playlist_dir": str(DEFAULT_DOWNLOAD_DIR),
        "playlist_audio_dir": str(DEFAULT_DOWNLOAD_DIR),
        "music_dir": str(DEFAULT_DOWNLOAD_DIR),
        "video_quality": "best",
        "video_container": "mp4",
        "audio_format": "opus",
        "audio_bitrate": "320",
        "embed_metadata": True,
        "embed_thumbnail": True,
    }
    if CONFIG_FILE.exists():
        try:
            saved = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            for key in ("video_dir", "playlist_dir", "playlist_audio_dir", "music_dir", "video_quality", "video_container", "audio_format", "audio_bitrate"):
                val = (saved.get(key) or "").strip() if isinstance(saved.get(key), str) else ""
                if val:
                    defaults[key] = val
            for bkey in ("embed_metadata", "embed_thumbnail"):
                if isinstance(saved.get(bkey), bool):
                    defaults[bkey] = saved[bkey]
        except Exception:
            pass
    return defaults


def save_settings(data: dict[str, Any]) -> dict[str, Any]:
    current = load_settings()
    for key in ("video_dir", "playlist_dir", "playlist_audio_dir", "music_dir"):
        if key in data:
            val = (str(data[key]) or "").strip()
            current[key] = val or str(DEFAULT_DOWNLOAD_DIR)
    for key in ("video_quality", "video_container", "audio_format", "audio_bitrate"):
        if key in data and data[key] is not None:
            val = str(data[key]).strip()
            if val:
                current[key] = val
    for bkey in ("embed_metadata", "embed_thumbnail"):
        if bkey in data and isinstance(data[bkey], bool):
            current[bkey] = data[bkey]
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(current, indent=2), encoding="utf-8")
    return current

app = FastAPI(title="YTGrab", version="1.0.0")

APP_ORIGINS = {
    "http://127.0.0.1:8766",
    "http://localhost:8766",
}
YOUTUBE_ORIGINS = {
    "https://www.youtube.com",
    "https://youtube.com",
    "https://music.youtube.com",
}

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        *APP_ORIGINS,
        *YOUTUBE_ORIGINS,
    ],
    allow_origin_regex=r"moz-extension://[a-zA-Z0-9-]+",
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def protect_local_api(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        host = request.headers.get("host", "").lower()
        if host not in {"127.0.0.1:8766", "localhost:8766"}:
            return JSONResponse({"detail": "Invalid local host."}, status_code=403)

        origin = request.headers.get("origin")
        if origin and origin not in APP_ORIGINS:
            integration_health_check = (
                request.url.path == "/api/health"
                and (origin in YOUTUBE_ORIGINS or origin.startswith("moz-extension://"))
                and request.method == "GET"
            )
            if not integration_health_check:
                return JSONResponse({"detail": "Cross-site API access is not allowed."}, status_code=403)

    return await call_next(request)

manager = DownloadManager()
pending_app_links: deque[Optional[str]] = deque(maxlen=32)
pending_app_links_lock = threading.Lock()


class PlaylistItemPayload(BaseModel):
    index: int
    title: str = ""
    url: str


class DownloadPayload(BaseModel):
    url: str
    mode: str = "video"
    title: str = ""
    quality: str = "best"
    video_container: str = "mp4"
    audio_format: str = "opus"
    audio_bitrate: str = "320"
    start_time: str = ""
    end_time: str = ""
    is_playlist: bool = False
    playlist_items: list[int] = Field(default_factory=list)
    playlist_items_info: list[PlaylistItemPayload] = Field(default_factory=list)
    playlist_title: str = ""
    embed_metadata: bool = True
    embed_thumbnail: bool = True
    output_dir: str = ""


class OpenFolderPayload(BaseModel):
    path: Optional[str] = None


class OpenLinkPayload(BaseModel):
    url: Optional[str] = None


class SettingsPayload(BaseModel):
    video_dir: Optional[str] = None
    playlist_dir: Optional[str] = None
    playlist_audio_dir: Optional[str] = None
    music_dir: Optional[str] = None
    video_quality: Optional[str] = None
    video_container: Optional[str] = None
    audio_format: Optional[str] = None
    audio_bitrate: Optional[str] = None
    embed_metadata: Optional[bool] = None
    embed_thumbnail: Optional[bool] = None


@app.get("/api/settings")
def api_get_settings() -> dict[str, Any]:
    return load_settings()


@app.put("/api/settings")
def api_put_settings(payload: SettingsPayload) -> dict[str, Any]:
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    return save_settings(updates)


@app.get("/api/health")
def health() -> dict:
    tools = {}
    for name in ("yt-dlp", "ffmpeg", "ffprobe"):
        try:
            tools[name] = resolve_tool(name)
        except FileNotFoundError:
            tools[name] = None
    return {
        "status": "ok",
        "tools": tools,
        "default_download_dir": str(DEFAULT_DOWNLOAD_DIR),
    }


@app.post("/api/open-link")
def api_open_link(payload: OpenLinkPayload) -> dict[str, bool]:
    url = (payload.url or "").strip()
    if url and (len(url) > 4096 or not url.startswith(("https://", "http://"))):
        raise HTTPException(status_code=400, detail="A valid web URL is required.")
    with pending_app_links_lock:
        pending_app_links.append(url or None)
    return {"ok": True}


@app.get("/api/pending-links")
def api_pending_links() -> dict[str, list[Optional[str]]]:
    with pending_app_links_lock:
        links = list(pending_app_links)
        pending_app_links.clear()
    return {"links": links}


@app.get("/api/inspect")
def api_inspect(
    url: str = Query(..., min_length=5),
    playlist: bool = Query(False),
) -> dict:
    try:
        return inspect_url(url, force_playlist=playlist)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/download")
def api_download(payload: DownloadPayload) -> dict:
    try:
        raw = payload.model_dump()
        items_info = [PlaylistItemInfo(**it) for it in raw.pop("playlist_items_info", [])]
        req = DownloadRequest(**raw, playlist_items_info=items_info)
        jobs = manager.start_download(req)
        return {"jobs": [j.to_dict() for j in jobs]}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/jobs")
def api_jobs() -> dict:
    return {"jobs": manager.list_jobs()}


@app.post("/api/jobs/{job_id}/cancel")
def api_cancel_job(job_id: str) -> dict:
    if not manager.cancel_job(job_id):
        raise HTTPException(status_code=404, detail="Job not found")
    return {"ok": True}


@app.post("/api/jobs/clear")
def api_clear_jobs() -> dict:
    return manager.clear_all()


@app.post("/api/shutdown")
def api_shutdown() -> dict:
    for job in manager.list_jobs():
        if job["status"] in ("queued", "downloading", "postprocessing"):
            manager.cancel_job(job["id"])

    def _exit_later() -> None:
        time.sleep(0.25)
        os._exit(0)

    threading.Thread(target=_exit_later, daemon=True).start()
    return {"ok": True}


@app.post("/api/open-folder")
def api_open_folder(payload: OpenFolderPayload) -> dict:
    target = Path(payload.path) if payload.path else DEFAULT_DOWNLOAD_DIR
    if not target.exists():
        target = DEFAULT_DOWNLOAD_DIR
        target.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        if target.is_file():
            subprocess.Popen(["explorer", "/select,", str(target)])
        else:
            os.startfile(str(target))  # type: ignore[attr-defined]
    return {"ok": True, "path": str(target)}


@app.get("/userscript/ytgrab.user.js")
def userscript_update() -> FileResponse:
    return FileResponse(
        str(USERSCRIPT_FILE),
        media_type="application/javascript",
        filename="ytgrab.user.js",
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
    )


@app.get("/firefox-extension/ytgrab-firefox.xpi")
def firefox_extension_download() -> FileResponse:
    if not EXTENSION_FILE.is_file():
        raise HTTPException(status_code=404, detail="Firefox extension package not found.")
    return FileResponse(
        str(EXTENSION_FILE),
        media_type="application/x-xpinstall",
        filename="ytgrab-firefox.xpi",
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
    )


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))
