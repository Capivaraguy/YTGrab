# YTGrab

YTGrab is a Windows-focused desktop app for loading YouTube videos, playlists, and YouTube Music pages, then choosing what to download. The optional userscript adds a **Download with YTGrab** button to supported pages. It only sends the page link to the app; the app does the actual downloading.

## Start YTGrab

For development from the project files, double-click `start-ytgrab.bat`. It starts the local YTGrab app and opens it in your browser. Keep the app running while you use the page button.

If you are setting up from the project files for the first time, run `setup.ps1` in PowerShell first. This registers the `ytgrab://` link handler used to open pages in YTGrab when the app is not already running.

For a published Windows build, download and extract `YTGrab-Windows-x64.zip` from the project's [GitHub Releases](https://github.com/Capivaraguy/YTGrab/releases), then run `YTGrab.exe`. The archive also contains the license notices and corresponding source archives for the bundled third-party tools. The packaged app registers the `ytgrab://` link handler the first time it starts.

## Optional: Add the button to YouTube

You need a userscript manager in your browser. The manager is a small browser add-on that lets you install scripts such as YTGrab’s.

1. Install a userscript manager that supports your browser. Examples include Violentmonkey or Tampermonkey. For Safari, use a manager that supports Safari userscripts.
2. Open [`userscript/ytgrab.user.js`](userscript/ytgrab.user.js) in this project’s GitHub page.
3. Click **Raw**. Your userscript manager should show an install screen. Review it, then choose **Install** or **Confirm installation**.
4. Start YTGrab with `start-ytgrab.bat`, then reload a YouTube video, playlist, or YouTube Music page.
5. Click **Download with YTGrab** or **Download Playlist** under the page’s header.

The script is a link between the browser page and the desktop app. It does not download anything on its own. If the app is stopped, the button uses the `ytgrab://` handler registered during setup to start it.

If clicking **Raw** only displays the script's code, right-click **Raw**, copy its link address, and paste that address into your userscript manager's install-from-URL or import screen.

### Updating the userscript

With YTGrab running, open your userscript manager’s dashboard and choose **Check for updates** for YTGrab. The app serves the current script locally at `http://127.0.0.1:8766/userscript/ytgrab.user.js`.

## What YTGrab can do

- Download videos in available quality and formats.
- Select specific videos from a playlist.
- Download audio as MP3, M4A, FLAC, Opus, or WAV.
- Trim a video or song by start and end times.
- Set separate download folders and audio/video preferences.

## Project files

- `app/` — Local server and web interface.
- `userscript/ytgrab.user.js` — Optional browser page button.
- `bin/` — Bundled `yt-dlp`, `ffmpeg`, and `ffprobe` tools.
- `firefox-extension/` — Separate optional Firefox extension source; it is not needed when using the userscript.
- `launcher.py` — Starts the local server and opens pages passed through `ytgrab://`.
- `setup.ps1` — Registers the `ytgrab://` link handler and packages the optional Firefox extension.

YTGrab currently uses a local app on your computer. The browser script passes it the current page URL; downloads stay on the computer running the app.

## Publish a Windows build from GitHub

The [GitHub Actions workflow](.github/workflows/build-windows.yml) builds a Windows x64 `YTGrab.exe` and packages it with license notices and source archives for the bundled third-party tools. It downloads a pinned FFmpeg essentials package during the build and verifies its SHA-256 checksum, so those large generated files and personal downloads do not need to be committed to the repository.

To publish this project using GitHub Desktop:

1. Open the existing YTGrab repository checkout in GitHub Desktop and click **Fetch origin**. If GitHub Desktop offers **Pull origin**, pull the latest changes before copying files.
2. Copy the updated project files into that checkout. Keep its hidden `.git` folder. Do not copy `.venv`, `downloads`, or `config.json`; `.gitignore` excludes them as well. If the repository already tracks `config.json`, remove it from the checkout; the app recreates it with Downloads defaults.
3. Review the changed files in GitHub Desktop. Confirm `config.json`, `.venv`, and downloaded media are not listed.
4. Enter a summary such as `Prepare Windows release build`, then **Commit to main** and **Push origin**.
5. On GitHub, open the **Actions** tab and confirm **Build Windows executable** finishes successfully. Pushes and pull requests build a test artifact. You can start a build manually by choosing **Build Windows executable**, then **Run workflow**.
6. To publish a release, create a tag such as `v1.0.0` in GitHub Desktop and push that tag. The `v*` tag runs the release workflow and adds `YTGrab-Windows-x64.zip` to a GitHub Release.

The executable includes the app, userscript, required tools, and their license notices. Its default video, playlist, playlist-audio, and music folders are all the user's standard **Downloads** folder. Build outputs, downloaded media, local configuration, and the virtual environment are ignored by Git.

YTGrab source code is licensed under **GPL-3.0-or-later**; see [LICENSE](LICENSE). The Windows release contains third-party tools under their own licenses. The workflow pins those tools and puts the corresponding notices and source archives beside the executable in the release ZIP; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
