from __future__ import annotations

import os
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser

APP_URL = "http://127.0.0.1:8766"


def is_server_up() -> bool:
    try:
        with urllib.request.urlopen(f"{APP_URL}/api/health", timeout=0.6) as response:
            return response.status == 200
    except Exception:
        return False


def serve(server_errors: list[Exception]) -> None:
    try:
        from app.downloader import APP_DATA_DIR

        APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
        server_log = open(APP_DATA_DIR / "server.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = server_log
        sys.stderr = server_log
        from app.server import STATIC_DIR, USERSCRIPT_FILE

        print(f"Starting YTGrab service; UI files available: {(STATIC_DIR / 'index.html').is_file()}, userscript available: {USERSCRIPT_FILE.is_file()}")
        import uvicorn

        uvicorn.run("app.server:app", host="127.0.0.1", port=8766, log_level="info", access_log=True)
    except Exception as exc:
        server_errors.append(exc)


def main() -> None:
    server_thread = None
    server_errors: list[Exception] = []
    if not is_server_up():
        server_thread = threading.Thread(target=serve, args=(server_errors,), daemon=True, name="YTGrab-local-server")
        server_thread.start()
        for _ in range(60):
            if is_server_up():
                break
            if server_errors:
                break
            time.sleep(0.25)

    if not is_server_up():
        detail = f" ({server_errors[0]})" if server_errors else ""
        message = f"YTGrab could not start its local service{detail}. Try launching it again."
        if os.name == "nt":
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, message, "YTGrab could not start", 0x10)
        else:
            print(message, file=sys.stderr)
        return

    target = sys.argv[1].strip() if len(sys.argv) > 1 else ""
    app_url = APP_URL + ("/?url=" + urllib.parse.quote(target, safe="") if target.startswith(("https://", "http://")) else "/")
    webbrowser.open(app_url, new=2)
    if server_thread is not None:
        server_thread.join()


if __name__ == "__main__":
    main()
