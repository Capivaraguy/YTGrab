# Third-party notices

YTGrab is licensed under GPL-3.0-or-later. This file identifies the third-party
programs included in the Windows release; their terms remain separate from
YTGrab's license. The complete GPLv3 text is included in the release as
`GPL-3.0.txt`.

## FFmpeg

The Windows release includes the FFmpeg 9.1 essentials build from
[Gyan's FFmpeg builds](https://www.gyan.dev/ffmpeg/builds/). Gyan identifies
these builds as GPLv3. The corresponding FFmpeg source at commit
`74e4393595` is included in the release archive as
`FFmpeg-Source-74e4393595.tar.gz`; the build's version and configuration are
recorded in `FFmpeg-Build-Info.txt`.

## yt-dlp

The Windows release includes yt-dlp 2026.08.19. Its PyInstaller executable
includes GPLv3-or-later components. The matching yt-dlp source archive and
`THIRD_PARTY_LICENSES.txt` are included in the release archive. yt-dlp's own
license and the third-party component licenses are included separately; see
the files named `yt-dlp-LICENSE.txt` and `yt-dlp-THIRD_PARTY_LICENSES.txt`.

## Other Python packages

FastAPI, Pydantic, Uvicorn, PyInstaller, and their dependencies retain their
respective licenses. The Windows release ZIP includes the license files
supplied with the Python packages in `python-licenses/`.
