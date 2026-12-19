# YTGrab

YTGrab is a Windows-focused desktop app for loading YouTube videos, playlists, and YouTube Music pages, then choosing what to download. The optional userscript adds a **Download with YTGrab** button to supported pages. It only sends the page link to the app; the app does the actual downloading.

## Start YTGrab

Download and extract `YTGrab-Windows-x64.zip` from the project's [GitHub Releases](https://github.com/Capivaraguy/YTGrab/releases), then run `YTGrab.exe`. The archive includes the license notices and source files for bundled tools. YTGrab registers its link handler the first time it starts.

## Optional: Add the button to YouTube

You need a userscript manager in your browser. The manager is a small browser add-on that lets you install scripts such as YTGrab’s.

1. Install a userscript manager that supports your browser. Examples include Violentmonkey or Tampermonkey. For Safari, use a manager that supports Safari userscripts.
2. Open [`userscript/ytgrab.user.js`](userscript/ytgrab.user.js) in this project’s GitHub page.
3. Click **Raw**. Your userscript manager should show an install screen. Review it, then choose **Install** or **Confirm installation**.
4. Start YTGrab, then reload a YouTube video, playlist, or YouTube Music page.
5. Click **Download with YTGrab** or **Download Playlist** under the page’s header.

The script is a link between the browser page and the desktop app. It does not download anything on its own. If the app is stopped, the button uses the `ytgrab://` handler registered the first time YTGrab starts to open it.

If clicking **Raw** only displays the script's code, right-click **Raw**, copy its link address, and paste that address into your userscript manager's install-from-URL or import screen.

### Updating the userscript

With YTGrab running, open your userscript manager’s dashboard and choose **Check for updates** for YTGrab. The app serves the current script locally at `http://127.0.0.1:8766/userscript/ytgrab.user.js`.

## What YTGrab can do

- Download videos in available quality and formats.
- Select specific videos from a playlist.
- Download audio as MP3, M4A, FLAC, Opus, or WAV.
- Trim a video or song by start and end times.
- Set separate download folders and audio/video preferences.

YTGrab currently uses a local app on your computer. The browser script passes it the current page URL; downloads stay on the computer running the app.
YTGrab source code is licensed under **GPL-3.0-or-later**; see [LICENSE](LICENSE). The Windows release contains third-party tools under their own licenses. The workflow pins those tools and puts the corresponding notices and source archives beside the executable in the release ZIP; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
