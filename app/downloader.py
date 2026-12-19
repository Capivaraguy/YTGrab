from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any, Optional
from urllib.parse import parse_qs, urlparse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BUNDLE_ROOT = Path(getattr(sys, "_MEIPASS", PROJECT_ROOT))
DEFAULT_DOWNLOAD_DIR = Path.home() / "Downloads"
if getattr(sys, "frozen", False):
    local_app_data = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    APP_DATA_DIR = local_app_data / "YTGrab"
else:
    APP_DATA_DIR = PROJECT_ROOT
BIN_DIR = BUNDLE_ROOT / "bin"
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0


def resolve_tool(name: str) -> str:
    """Resolve a project-bundled tool, active venv tool, or system PATH tool."""
    exe_name = f"{name}.exe" if os.name == "nt" and not name.endswith(".exe") else name
    bundled = BIN_DIR / exe_name

    # Bundled yt-dlp is a standalone executable. A copied Windows venv can
    # leave behind a console launcher whose embedded Python path points at the
    # source project, so prefer this copy's bundled downloader when available.
    if name == "yt-dlp" and bundled.exists():
        return str(bundled)

    venv_bin = Path(sys.executable).resolve().parent / exe_name
    if venv_bin.exists():
        return str(venv_bin)
    if bundled.exists():
        return str(bundled)
    found = shutil.which(name) or shutil.which(exe_name)
    if found:
        return found
    raise FileNotFoundError(f"Required tool '{name}' not found in {venv_bin.parent}, {BIN_DIR}, or PATH.")


def classify_url(url: str) -> dict[str, Any]:
    """Classify a YouTube or YouTube Music URL into video, playlist, or music."""
    parsed = urlparse(url.strip())
    host = (parsed.netloc or "").lower()
    qs = parse_qs(parsed.query)
    is_music = "music.youtube.com" in host
    has_list = "list" in qs and bool(qs["list"][0])
    has_video = "v" in qs and bool(qs["v"][0])
    is_playlist_path = "/playlist" in (parsed.path or "").lower()

    if is_playlist_path or (has_list and not has_video):
        kind = "playlist"
    elif is_music:
        kind = "music"
    else:
        kind = "video"

    return {
        "kind": kind,
        "is_music": is_music,
        "has_list": has_list,
        "has_video": has_video,
        "list_id": qs.get("list", [None])[0],
        "video_id": qs.get("v", [None])[0],
    }


def _parse_time_to_seconds(value: str) -> Optional[float]:
    """Parse HH:MM:SS, MM:SS, '1m 30s', '5 seconds', or seconds string into float seconds."""
    text = (value or "").strip().lower()
    if not text:
        return None
    if re.fullmatch(r"\d+(\.\d+)?", text):
        return float(text)

    # Support natural-language units like "5s", "5 seconds", "1m 30s", "1h 2m 3s"
    unit_matches = re.findall(
        r"(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b",
        text,
    )
    if unit_matches and re.sub(
        r"(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b|[\s,]+",
        "",
        text,
    ) == "":
        total = 0.0
        for num_str, unit in unit_matches:
            val = float(num_str)
            if unit.startswith("h"):
                total += val * 3600
            elif unit.startswith("m"):
                total += val * 60
            else:
                total += val
        return total

    parts = text.split(":")
    if len(parts) not in (2, 3):
        raise ValueError(f"Invalid time format '{value}'. Use HH:MM:SS, MM:SS, or seconds.")
    try:
        nums = [float(p) for p in parts]
    except ValueError as exc:
        raise ValueError(f"Invalid time format '{value}'.") from exc
    if len(nums) == 2:
        return nums[0] * 60 + nums[1]
    return nums[0] * 3600 + nums[1] * 60 + nums[2]


def _format_seconds(seconds: Optional[float]) -> str:
    if seconds is None:
        return ""
    total = int(round(seconds))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    if h > 0:
        return f"{h:02d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def inspect_url(url: str, force_playlist: bool = False) -> dict[str, Any]:
    """Extract metadata for a YouTube/YouTube Music video, track, or playlist."""
    ytdlp = resolve_tool("yt-dlp")
    info = classify_url(url)

    # If URL has both v= and list=, inspect single video unless user requests playlist
    if force_playlist and not info["has_list"]:
        raise RuntimeError("This link is not of a playlist (no playlist ID found in the URL).")
    load_playlist = info["kind"] == "playlist" or (force_playlist and info["has_list"])
    target_url = url
    if load_playlist and info["list_id"] and not info["kind"] == "playlist":
        host = "music.youtube.com" if info["is_music"] else "www.youtube.com"
        target_url = f"https://{host}/playlist?list={info['list_id']}"

    cmd = [ytdlp, "--dump-single-json", "--no-warnings", "--remote-components", "ejs:github"]
    if load_playlist:
        cmd.extend(["--flat-playlist", "--ignore-errors"])
    else:
        cmd.extend(["--no-playlist"])
    cmd.append(target_url)

    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=45,
        creationflags=NO_WINDOW,
    )
    if not proc.stdout.strip():
        raise RuntimeError(proc.stderr.strip() or f"yt-dlp failed (exit code {proc.returncode}).")

    data = json.loads(proc.stdout)

    try:
        dtype = data.get("_type")
        is_playlist_result = load_playlist or dtype == "playlist"
    except (AttributeError, TypeError) as exc:
        raise RuntimeError(
            f"This link is not of a playlist or the playlist is unavailable. (Python error: {exc})"
        ) from exc

    if is_playlist_result:
        raw_entries = data.get("entries") or []
        entries = []
        for idx, entry in enumerate(raw_entries, start=1):
            if not entry:
                continue
            vid = entry.get("id") or ""
            entry_title = entry.get("title") or ""
            if not vid or entry_title in ("[Private video]", "[Deleted video]"):
                continue
            entry_url = entry.get("url") or f"https://www.youtube.com/watch?v={vid}"
            if entry_url and not entry_url.startswith("http"):
                entry_url = f"https://www.youtube.com/watch?v={entry_url}"
            thumbs = entry.get("thumbnails") or []
            thumb = entry.get("thumbnail") or (thumbs[-1]["url"] if thumbs else "")
            dur = entry.get("duration")
            entries.append(
                {
                    "index": idx,
                    "id": vid,
                    "title": entry_title or f"Track {idx}",
                    "url": entry_url,
                    "duration": dur,
                    "duration_str": _format_seconds(dur),
                    "uploader": entry.get("uploader") or entry.get("channel") or "",
                    "thumbnail": thumb,
                }
            )
        thumbs = data.get("thumbnails") or []
        playlist_thumb = data.get("thumbnail") or (
            thumbs[-1]["url"] if thumbs else (entries[0]["thumbnail"] if entries else "")
        )
        return {
            "type": "playlist",
            "is_music": info["is_music"],
            "has_list": True,
            "url": target_url,
            "original_url": url,
            "id": data.get("id") or info["list_id"] or "",
            "title": data.get("title") or "YouTube Playlist",
            "uploader": data.get("uploader") or data.get("channel") or "",
            "thumbnail": playlist_thumb,
            "count": len(entries),
            "entries": entries,
        }

    # Single video / music track
    formats = data.get("formats") or []
    heights = sorted(
        {
            int(f["height"])
            for f in formats
            if f.get("height") and f.get("vcodec") not in (None, "none")
        },
        reverse=True,
    )
    resolutions = [
        {"value": str(h), "label": f"{h}p" + (" (4K)" if h >= 2160 else " (2K)" if h == 1440 else "")}
        for h in heights
    ]

    duration = data.get("duration")
    return {
        "type": "music" if info["is_music"] else "video",
        "is_music": info["is_music"],
        "has_list": info["has_list"],
        "list_id": info["list_id"],
        "url": data.get("webpage_url") or url,
        "original_url": url,
        "id": data.get("id") or "",
        "title": data.get("title") or "Untitled",
        "uploader": data.get("uploader") or data.get("channel") or data.get("artist") or "",
        "duration": duration,
        "duration_str": data.get("duration_string") or _format_seconds(duration),
        "thumbnail": data.get("thumbnail") or "",
        "resolutions": resolutions,
        "view_count": data.get("view_count"),
    }


def _sanitize_filename_part(text: str) -> str:
    """Make a literal filename component portable and escape yt-dlp '%'."""
    cleaned = re.sub(r'[\x00-\x1f\\/:*?"<>|]+', "_", (text or "").strip())
    cleaned = cleaned.rstrip(" .")
    if not cleaned or cleaned in (".", ".."):
        cleaned = "Playlist"
    if re.match(r"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$", cleaned, re.IGNORECASE):
        cleaned = f"_{cleaned}"
    return cleaned.replace("%", "%%") or "Playlist"


@dataclass
class PlaylistItemInfo:
    index: int
    title: str
    url: str


@dataclass
class DownloadRequest:
    url: str
    mode: str = "video"  # "video" | "audio"
    title: str = ""
    quality: str = "best"  # "best", "2160", "1440", "1080", "720", "480", "360"
    video_container: str = "mp4"  # "mp4", "mkv", "webm"
    audio_format: str = "opus"  # "opus", "m4a", "mp3"
    audio_bitrate: str = "320"  # "320", "256", "192", "128", "0"
    start_time: str = ""
    end_time: str = ""
    is_playlist: bool = False
    playlist_items: list[int] = field(default_factory=list)
    playlist_items_info: list[PlaylistItemInfo] = field(default_factory=list)
    playlist_title: str = ""
    playlist_index: Optional[int] = None
    embed_metadata: bool = True
    embed_thumbnail: bool = True
    output_dir: str = ""


@dataclass
class DownloadJob:
    id: str
    url: str
    title: str
    mode: str
    status: str = "queued"  # queued | downloading | postprocessing | completed | error | cancelled
    progress: float = 0.0
    speed: str = ""
    eta: str = ""
    output_dir: str = ""
    filepath: str = ""
    error: str = ""
    playlist_title: str = ""
    playlist_index: Optional[int] = None
    created_at: float = field(default_factory=time.time)
    logs: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class DownloadManager:
    """Manages yt-dlp + ffmpeg download jobs with live progress tracking."""

    def __init__(self) -> None:
        self._jobs: dict[str, DownloadJob] = {}
        self._procs: dict[str, subprocess.Popen[str]] = {}
        self._lock = threading.Lock()
        self._playlist_executor = ThreadPoolExecutor(
            max_workers=2, thread_name_prefix="ytgrab-playlist"
        )
        DEFAULT_DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._lock:
            jobs = sorted(self._jobs.values(), key=lambda j: j.created_at, reverse=True)
            return [j.to_dict() for j in jobs]

    def get_job(self, job_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            return job.to_dict() if job else None

    def cancel_job(self, job_id: str) -> bool:
        with self._lock:
            proc = self._procs.get(job_id)
            job = self._jobs.get(job_id)
            if not job:
                return False
            if proc and proc.poll() is None:
                proc.terminate()
            job.status = "cancelled"
            return True

    def clear_all(self) -> dict[str, int]:
        active_statuses = {"queued", "downloading", "postprocessing"}
        with self._lock:
            to_remove = [
                jid for jid, job in self._jobs.items() if job.status not in active_statuses
            ]
            for jid in to_remove:
                self._jobs.pop(jid, None)
            return {"cleared": len(to_remove), "remaining": len(self._jobs)}

    def start_download(self, req: DownloadRequest) -> list[DownloadJob]:
        out_dir = Path(req.output_dir.strip()) if req.output_dir.strip() else DEFAULT_DOWNLOAD_DIR
        out_dir.mkdir(parents=True, exist_ok=True)

        if req.is_playlist and req.playlist_items_info:
            base_ts = time.time()
            jobs: list[DownloadJob] = []
            total = len(req.playlist_items_info)
            for pos, item in enumerate(req.playlist_items_info):
                job_id = uuid.uuid4().hex[:10]
                item_req = DownloadRequest(
                    url=item.url,
                    mode=req.mode,
                    title=item.title,
                    quality=req.quality,
                    video_container=req.video_container,
                    audio_format=req.audio_format,
                    audio_bitrate=req.audio_bitrate,
                    is_playlist=False,
                    playlist_title=req.playlist_title,
                    playlist_index=item.index,
                    embed_metadata=req.embed_metadata,
                    embed_thumbnail=req.embed_thumbnail,
                    output_dir=req.output_dir,
                )
                job = DownloadJob(
                    id=job_id,
                    url=item.url,
                    title=item.title or item.url,
                    mode=req.mode,
                    status="queued",
                    output_dir=str(out_dir),
                    playlist_title=req.playlist_title,
                    playlist_index=item.index,
                    created_at=base_ts + (total - pos) * 0.001,
                )
                with self._lock:
                    self._jobs[job_id] = job
                self._playlist_executor.submit(self._run_job, job, item_req, out_dir)
                jobs.append(job)
            return jobs

        job_id = uuid.uuid4().hex[:10]
        job = DownloadJob(
            id=job_id,
            url=req.url,
            title=req.title or req.url,
            mode=req.mode,
            status="queued",
            output_dir=str(out_dir),
            playlist_title=req.playlist_title if req.is_playlist else "",
        )
        with self._lock:
            self._jobs[job_id] = job

        thread = threading.Thread(
            target=self._run_job,
            args=(job, req, out_dir),
            daemon=True,
        )
        thread.start()
        return [job]

    def _build_command(
        self,
        req: DownloadRequest,
        out_dir: Path,
        *,
        safe_fallback: bool = False,
    ) -> list[str]:
        ytdlp = resolve_tool("yt-dlp")
        ffmpeg_dir = str(Path(resolve_tool("ffmpeg")).parent)

        cmd = [
            ytdlp,
            "--ffmpeg-location",
            ffmpeg_dir,
            "--remote-components",
            "ejs:github",
            "--newline",
            "--no-warnings",
            "--progress-template",
            "download:YTGRAB_PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.status)s",
            "--print",
            "after_move:YTGRAB_FILE|%(filepath)s",
        ]
        # Apply the same portable title rules on every OS. On Windows this also
        # prevents characters such as ':' from being interpreted as NTFS streams.
        cmd.extend(["--windows-filenames", "--trim-filenames", "180"])

        if req.is_playlist:
            if req.playlist_items:
                items_str = ",".join(str(i) for i in sorted(set(req.playlist_items)))
                cmd.extend(["--playlist-items", items_str])
            template = str(
                out_dir
                / "%(playlist_title,title)s - %(playlist_index)02d - %(channel,uploader)s - %(title)s.%(ext)s"
            )
            cmd.extend(["-o", template])
        elif req.playlist_index is not None:
            cmd.append("--no-playlist")
            pl_safe = _sanitize_filename_part(req.playlist_title)
            idx_str = f"{req.playlist_index:02d}"
            template = str(
                out_dir / f"{pl_safe} - {idx_str} - %(channel,uploader)s - %(title)s.%(ext)s"
            )
            cmd.extend(["-o", template])
        elif req.mode == "audio":
            cmd.append("--no-playlist")
            cmd.extend(["-o", str(out_dir / "%(artist,creator,channel,uploader)s - %(title)s.%(ext)s")])
        else:
            cmd.append("--no-playlist")
            cmd.extend(["-o", str(out_dir / "%(channel,uploader)s - %(title)s.%(ext)s")])

        # Section cutting
        start_s = _parse_time_to_seconds(req.start_time)
        end_s = _parse_time_to_seconds(req.end_time)
        if start_s is not None and end_s is not None and end_s <= start_s:
            raise ValueError("End time must be greater than Start time.")
        if start_s is not None or end_s is not None:
            s_part = str(start_s if start_s is not None else 0)
            e_part = str(end_s) if end_s is not None else "inf"
            cmd.extend(["--download-sections", f"*{s_part}-{e_part}", "--force-keyframes-at-cuts"])

        if req.mode == "audio":
            cmd.extend(["-x", "--audio-format", req.audio_format])
            bitrate = "0" if safe_fallback else req.audio_bitrate
            if req.audio_format in ("mp3", "m4a", "opus"):
                q_val = f"{bitrate}K" if bitrate != "0" else "0"
                cmd.extend(["--audio-quality", q_val])
            if req.embed_metadata and not safe_fallback:
                cmd.append("--embed-metadata")
            if req.embed_thumbnail and not safe_fallback and req.audio_format in ("mp3", "m4a", "opus"):
                cmd.append("--embed-thumbnail")
        else:
            # Video mode
            container = "mkv" if safe_fallback else req.video_container
            if req.quality and req.quality != "best" and not safe_fallback:
                if container == "mp4":
                    fmt = (
                        f"bestvideo[height<={req.quality}]+bestaudio[ext=m4a]/"
                        f"bestvideo[height<={req.quality}]+bestaudio/"
                        f"best[height<={req.quality}]/best"
                    )
                else:
                    fmt = (
                        f"bestvideo[height<={req.quality}]+bestaudio/"
                        f"best[height<={req.quality}]/best"
                    )
            else:
                if container == "mp4":
                    fmt = "bestvideo+bestaudio[ext=m4a]/bestvideo+bestaudio/best"
                else:
                    fmt = "bestvideo+bestaudio/best"
            cmd.extend(["-f", fmt, "--merge-output-format", container])
            if req.embed_metadata and not safe_fallback:
                cmd.append("--embed-metadata")

        cmd.append(req.url)
        return cmd

    def _exec_ytdlp(self, job: DownloadJob, cmd: list[str]) -> int:
        job.status = "downloading"
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
            creationflags=NO_WINDOW,
        )
        with self._lock:
            self._procs[job.id] = proc

        assert proc.stdout is not None
        for raw_line in proc.stdout:
            line = raw_line.strip()
            if not line:
                continue
            if line.startswith("YTGRAB_PROG|"):
                parts = line.split("|", 4)
                if len(parts) == 5:
                    pct_str = parts[1].strip().replace("%", "")
                    try:
                        job.progress = min(100.0, max(0.0, float(pct_str)))
                    except ValueError:
                        pass
                    job.speed = parts[2].strip()
                    job.eta = parts[3].strip()
                    p_status = parts[4].strip()
                    if p_status == "downloading":
                        job.status = "downloading"
                    elif p_status == "finished":
                        job.status = "postprocessing"
                        job.progress = 99.0
                continue
            if line.startswith("YTGRAB_FILE|"):
                job.filepath = line.split("|", 1)[1].strip()
                continue

            if "[ExtractAudio]" in line or "[Merger]" in line or "[Metadata]" in line:
                job.status = "postprocessing"

            job.logs.append(line)
            if len(job.logs) > 80:
                job.logs = job.logs[-80:]

        return proc.wait()

    def _run_job(
        self,
        job: DownloadJob,
        req: DownloadRequest,
        out_dir: Path,
    ) -> None:
        try:
            if job.status == "cancelled":
                return

            cmd = self._build_command(req, out_dir, safe_fallback=False)
            rc = self._exec_ytdlp(job, cmd)
            if job.status == "cancelled":
                return

            # Failsafe: if chosen format/bitrate/container/thumbnail failed, retry with safe defaults
            if rc != 0:
                job.logs.append("[YTGrab Failsafe] Chosen options failed; retrying with safe fallback...")
                job.progress = 0.0
                fallback_cmd = self._build_command(req, out_dir, safe_fallback=True)
                rc = self._exec_ytdlp(job, fallback_cmd)
                if job.status == "cancelled":
                    return

            if rc == 0:
                job.status = "completed"
                job.progress = 100.0
                job.eta = "00:00"
            else:
                job.status = "error"
                job.error = job.logs[-1] if job.logs else f"yt-dlp exited with code {rc}"
        except Exception as exc:
            if job.status != "cancelled":
                job.status = "error"
                job.error = str(exc)
        finally:
            with self._lock:
                self._procs.pop(job.id, None)
