from __future__ import annotations

import os
import subprocess
import sys
import time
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
        with urllib.request.urlopen(f"{APP_URL}/api/health", timeout=0.6) as response:
            return response.status == 200
    except Exception:
        return False


def start_server() -> bool:
    if IS_FROZEN:
        command = [sys.executable, SERVER_MODE]
    else:
        venv_python = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
        python = str(venv_python if venv_python.exists() else Path(sys.executable))
        command = [python, "-m", "uvicorn", "app.server:app", "--host", "127.0.0.1", "--port", "8766", "--log-level", "warning"]

    creationflags = 0
    if os.name == "nt":
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen(command, cwd=str(PROJECT_ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=creationflags)

    for _ in range(60):
        if is_server_up():
            return True
        time.sleep(0.25)
    return False


def main() -> None:
    if len(sys.argv) > 1 and sys.argv[1].strip() == SERVER_MODE:
        import uvicorn
        uvicorn.run("app.server:app", host="127.0.0.1", port=8766, log_level="warning", access_log=False)
        return

    if not is_server_up() and not start_server():
        message = "YTGrab could not start its local service. Try launching it again."
        if os.name == "nt":
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, message, "YTGrab could not start", 0x10)
        else:
            print(message, file=sys.stderr)
        return

    target = sys.argv[1].strip() if len(sys.argv) > 1 else ""
    app_url = APP_URL + ("/?url=" + urllib.parse.quote(target, safe="") if target.startswith(("https://", "http://")) else "/")
    webbrowser.open(app_url, new=2)


if __name__ == "__main__":
    main()
