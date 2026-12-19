# YTGrab

YTGrab is a Windows-focused app for loading YouTube videos, playlists, and YouTube Music pages, then choosing what to download. It runs a local service and opens the interface in your normal web browser. The optional userscript adds a **Download with YTGrab** button to supported pages.

## Start YTGrab

Download `YTGrab.exe` from the project's [GitHub Releases](https://github.com/Capivaraguy/YTGrab/releases) and run it. YTGrab starts its local service and opens the app in your default web browser at `http://127.0.0.1:8766`.

## Optional: Add the button to YouTube

You need a userscript manager in your browser. The manager is a small browser add-on that lets you install scripts such as YTGrab’s.

1. Install a userscript manager that supports your browser. Examples include Violentmonkey or Tampermonkey. For Safari, use a manager that supports Safari userscripts.
2. Open [`userscript/ytgrab.user.js`](userscript/ytgrab.user.js) in this project’s GitHub page.
3. Click **Raw**. Your userscript manager should show an install screen. Review it, then choose **Install** or **Confirm installation**.
4. Start YTGrab, then reload a YouTube video, playlist, or YouTube Music page.
5. Click **Download with YTGrab** or **Download Playlist** under the page’s header.

The script sends the page link to YTGrab in your browser. Start YTGrab before using the button; it does not download anything on its own.

If clicking **Raw** only displays the script's code, right-click **Raw**, copy its link address, and paste that address into your userscript manager's install-from-URL or import screen.

### Updating the userscript

With YTGrab running, open your userscript manager’s dashboard and choose **Check for updates** for YTGrab. The app serves the current script locally at `http://127.0.0.1:8766/userscript/ytgrab.user.js`.

## What YTGrab can do

- Download videos in available quality and formats.
- Select specific videos from a playlist.
- Download audio as MP3, M4A, FLAC, Opus, or WAV.
- Trim a video or song by start and end times.
- Set separate download folders and audio/video preferences.

The userscript runs in your browser and opens the current page in YTGrab. Downloads stay on the computer running YTGrab.
YTGrab source code is licensed under **GPL-3.0-or-later**; see [LICENSE](LICENSE). The Windows executable includes the tools' license notices. Their source links and license details are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
