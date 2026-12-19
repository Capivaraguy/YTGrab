from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

IS_FROZEN = getattr(sys, "frozen", False)
PROJECT_ROOT = Path(sys.executable).resolve().parent if IS_FROZEN else Path(__file__).resolve().parent
APP_URL = "http://127.0.0.1:8766"
SERVER_MODE = "--ytgrab-server"


def is_server_up() -> bool:
    try:
        with urllib.request.urlopen(f"{APP_URL}/api/health", timeout=0.6) as resp:
            return resp.status == 200
    except Exception:
        return False


def start_server_detached() -> None:
    if IS_FROZEN:
        command = [sys.executable, SERVER_MODE]
    else:
        venv_pythonw = PROJECT_ROOT / ".venv" / "Scripts" / "pythonw.exe"
        venv_python = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
        exe = str(venv_pythonw if venv_pythonw.exists() else venv_python)
        command = [exe, "-m", "uvicorn", "app.server:app", "--host", "127.0.0.1", "--port", "8766"]

    creationflags = 0
    if os.name == "nt":
        creationflags = (
            getattr(subprocess, "CREATE_NO_WINDOW", 0)
            | subprocess.DETACHED_PROCESS
            | subprocess.CREATE_NEW_PROCESS_GROUP
        )

    subprocess.Popen(
        command,
        cwd=str(PROJECT_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=creationflags,
    )

    for _ in range(40):
        if is_server_up():
            return
        time.sleep(0.25)


def extract_target_url(argv: list[str]) -> str:
    if len(argv) < 2:
        return ""
    raw = argv[1].strip()
    if raw.startswith("ytgrab://"):
        parsed = urllib.parse.urlparse(raw)
        qs = urllib.parse.parse_qs(parsed.query)
        return qs.get("url", [""])[0]
    return raw


def open_in_browser(url: str) -> None:
    webbrowser.open(url)


def main() -> None:
    raw_arg = sys.argv[1].strip() if len(sys.argv) > 1 else ""
    if raw_arg == SERVER_MODE:
        import uvicorn

        uvicorn.run("app.server:app", host="127.0.0.1", port=8766, log_level="warning", access_log=False)
        return

    if IS_FROZEN and os.name == "nt":
        register_protocol_handler()

    if not is_server_up():
        start_server_detached()

    if raw_arg.startswith("ytgrab://start-silent"):
        return

    target = extract_target_url(sys.argv)
    if target:
        dest = f"{APP_URL}/?url={urllib.parse.quote(target, safe='')}"
    else:
        dest = f"{APP_URL}/"

    open_in_browser(dest)


def register_protocol_handler() -> None:
    """Register ytgrab:// for the current Windows user when running the packaged app."""
    import winreg

    base = r"Software\Classes\ytgrab"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base) as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:YTGrab Protocol")
        winreg.SetValueEx(key, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base + r"\shell\open\command") as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{sys.executable}" "%1"')


if __name__ == "__main__":
    main()
