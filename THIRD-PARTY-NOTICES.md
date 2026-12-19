# Third-party notices

YTGrab is licensed under GPL-3.0-or-later. This file identifies the third-party
programs included in the Windows release; their terms remain separate from
YTGrab's license. The complete GPLv3 text is included in the release as
`GPL-3.0.txt`.

## FFmpeg

The Windows release includes the FFmpeg 9.1 essentials build from
[Gyan's FFmpeg builds](https://www.gyan.dev/ffmpeg/builds/). Gyan identifies
these builds as GPLv3. The corresponding FFmpeg source at commit
[`74e4393595`](https://github.com/FFmpeg/FFmpeg/commit/74e4393595) is available
from the FFmpeg project. The build uses the pinned 9.1 release asset.

## yt-dlp

The Windows release includes yt-dlp 2026.12.12. Its PyInstaller executable
includes GPLv3-or-later components. Its matching source is available from the
[2026.12.12 source tag](https://github.com/yt-dlp/yt-dlp/tree/2026.12.12).
yt-dlp's own license and third-party component licenses are bundled in the
executable and downloaded by the build workflow from that same tag.

## Other Python packages

FastAPI, Pydantic, Uvicorn, PyInstaller, and their dependencies retain their
respective licenses. The build bundles the license files supplied with the
Python packages inside the executable.
