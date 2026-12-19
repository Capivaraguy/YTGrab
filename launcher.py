from __future__ import annotations

import ctypes
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

IS_FROZEN = getattr(sys, "frozen", False)
PROJECT_ROOT = Path(sys.executable).resolve().parent if IS_FROZEN else Path(__file__).resolve().parent
APP_URL = "http://127.0.0.1:8766"
SERVER_MODE = "--ytgrab-server"
INSTANCE_MUTEX = r"Local\YTGrab.DesktopApp"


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
        venv_python = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
        exe = str(venv_python if venv_python.exists() else Path(sys.executable))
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

    for _ in range(60):
        if is_server_up():
            return
        time.sleep(0.25)


def extract_target_url(argv: list[str]) -> str:
    if len(argv) < 2:
        return ""
    raw = argv[1].strip()
    if raw.startswith("ytgrab://"):
        parsed = urllib.parse.urlparse(raw)
        return urllib.parse.parse_qs(parsed.query).get("url", [""])[0]
    return raw


def acquire_instance_mutex():
    if os.name != "nt":
        return True

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = ctypes.c_void_p
    kernel32.CreateMutexW.argtypes = (ctypes.c_void_p, ctypes.c_bool, ctypes.c_wchar_p)
    ctypes.set_last_error(0)
    handle = kernel32.CreateMutexW(None, False, INSTANCE_MUTEX)
    if not handle:
        raise OSError(ctypes.get_last_error(), "Could not create the YTGrab instance lock.")
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        kernel32.CloseHandle(handle)
        return None
    return handle


def hand_off_to_running_app(url: str) -> None:
    payload = json.dumps({"url": url or None}).encode("utf-8")
    request = urllib.request.Request(
        f"{APP_URL}/api/open-link",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    for _ in range(20):
        try:
            with urllib.request.urlopen(request, timeout=1.5) as response:
                if response.status == 200:
                    return
        except Exception:
            time.sleep(0.25)


class DesktopBridge:
    def __init__(self) -> None:
        self.window = None

    def focus_window(self) -> None:
        if self.window is not None:
            self.window.restore()
            self.window.show()

    def close_app(self) -> None:
        if self.window is not None:
            self.window.destroy()


def initialize_desktop_window(window, initial_url: str) -> None:
    """Start the local service off the GUI thread, then load the app in-window."""
    if not is_server_up():
        start_server_detached()
    try:
        if is_server_up():
            window.load_url(initial_url)
        else:
            window.load_html(
                "<main style='font:16px Segoe UI, sans-serif;max-width:600px;margin:12vh auto;color:#222'>"
                "<h1>YTGrab couldn't start</h1>"
                "<p>The local download service did not start. Close this window and try again.</p></main>"
            )
    except Exception:
        # The user may have closed the window while the service was starting.
        pass


def stop_server() -> None:
    request = urllib.request.Request(f"{APP_URL}/api/shutdown", data=b"{}", method="POST")
    try:
        urllib.request.urlopen(request, timeout=1.0).close()
    except Exception:
        pass


def register_protocol_handler() -> None:
    """Register ytgrab:// for the current Windows user when running the packaged app."""
    import winreg

    base = r"Software\Classes\ytgrab"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base) as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:YTGrab Protocol")
        winreg.SetValueEx(key, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base + r"\shell\open\command") as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{sys.executable}" "%1"')


def main() -> None:
    raw_arg = sys.argv[1].strip() if len(sys.argv) > 1 else ""
    if raw_arg == SERVER_MODE:
        import uvicorn

        uvicorn.run("app.server:app", host="127.0.0.1", port=8766, log_level="warning", access_log=False)
        return

    target = extract_target_url(sys.argv)
    mutex = acquire_instance_mutex()
    if mutex is None:
        hand_off_to_running_app(target)
        return

    if IS_FROZEN and os.name == "nt":
        register_protocol_handler()

    try:
        import webview

        bridge = DesktopBridge()
        initial_url = f"{APP_URL}/"
        if target:
            initial_url += f"?url={urllib.parse.quote(target, safe='')}"
        bridge.window = webview.create_window(
            "YTGrab",
            html=(
                "<main style='font:16px Segoe UI, sans-serif;max-width:600px;margin:12vh auto;color:#222'>"
                "<h1>Starting YTGrab…</h1><p>Opening the desktop app.</p></main>"
            ),
            js_api=bridge,
            width=1120,
            height=820,
            min_size=(760, 600),
            text_select=True,
        )
        webview.start(initialize_desktop_window, (bridge.window, initial_url), gui="edgechromium", debug=False)
    except Exception as exc:
        stop_server()
        if not IS_FROZEN:
            raise
        ctypes.windll.user32.MessageBoxW(None, str(exc), "YTGrab could not start", 0x10)
    finally:
        stop_server()
        if os.name == "nt" and mutex:
            ctypes.WinDLL("kernel32", use_last_error=True).CloseHandle(mutex)


if __name__ == "__main__":
    main()
