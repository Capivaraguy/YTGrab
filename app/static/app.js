const state = {
  media: null,
  singleMedia: null,
  playlistMedia: null,
  mode: "video", // "video" | "audio"
  activeTab: "video", // "video" | "audio" | "playlist-video" | "playlist-music"
  serverRunning: true,
  selectedPlaylistIndices: new Set(),
  playlistFilter: "",
  settings: {
    video_dir: "",
    playlist_dir: "",
    playlist_audio_dir: "",
    music_dir: "",
    video_quality: "best",
    video_container: "mp4",
    audio_format: "opus",
    audio_bitrate: "320",
    embed_metadata: true,
    embed_thumbnail: true,
  },
};

const els = {
  toolStatus: document.getElementById("toolStatus"),
  stopServerBtn: document.getElementById("stopServerBtn"),
  userscriptNotice: document.getElementById("userscriptNotice"),
  userscriptInstallLink: document.getElementById("userscriptInstallLink"),
  inspectForm: document.getElementById("inspectForm"),
  urlInput: document.getElementById("urlInput"),
  inspectBtn: document.getElementById("inspectBtn"),
  inspectError: document.getElementById("inspectError"),
  inspectLoading: document.getElementById("inspectLoading"),
  mediaSection: document.getElementById("mediaSection"),
  mediaThumb: document.getElementById("mediaThumb"),
  mediaTypeBadge: document.getElementById("mediaTypeBadge"),
  mediaDurationBadge: document.getElementById("mediaDurationBadge"),
  mediaTitle: document.getElementById("mediaTitle"),
  mediaUploader: document.getElementById("mediaUploader"),
  tabVideo: document.getElementById("tabVideo"),
  tabAudio: document.getElementById("tabAudio"),
  tabPlaylistVideo: document.getElementById("tabPlaylistVideo"),
  tabPlaylistMusic: document.getElementById("tabPlaylistMusic"),
  videoOptions: document.getElementById("videoOptions"),
  audioOptions: document.getElementById("audioOptions"),
  videoQuality: document.getElementById("videoQuality"),
  videoContainer: document.getElementById("videoContainer"),
  audioFormat: document.getElementById("audioFormat"),
  audioBitrateField: document.getElementById("audioBitrateField"),
  audioBitrate: document.getElementById("audioBitrate"),
  embedMetadata: document.getElementById("embedMetadata"),
  embedThumbnail: document.getElementById("embedThumbnail"),
  cutSectionBox: document.getElementById("cutSectionBox"),
  cutSummaryBadge: document.getElementById("cutSummaryBadge"),
  cutSliderWrap: document.getElementById("cutSliderWrap"),
  startRange: document.getElementById("startRange"),
  endRange: document.getElementById("endRange"),
  startH: document.getElementById("startH"),
  startM: document.getElementById("startM"),
  startS: document.getElementById("startS"),
  endH: document.getElementById("endH"),
  endM: document.getElementById("endM"),
  endS: document.getElementById("endS"),
  cutErrorHint: document.getElementById("cutErrorHint"),
  clearCutBtn: document.getElementById("clearCutBtn"),
  playlistBox: document.getElementById("playlistBox"),
  playlistSelectedCount: document.getElementById("playlistSelectedCount"),
  playlistFilter: document.getElementById("playlistFilter"),
  selectAllBtn: document.getElementById("selectAllBtn"),
  deselectAllBtn: document.getElementById("deselectAllBtn"),
  invertSelectionBtn: document.getElementById("invertSelectionBtn"),
  playlistEntries: document.getElementById("playlistEntries"),
  folderRowVideo: document.getElementById("folderRowVideo"),
  folderRowPlaylist: document.getElementById("folderRowPlaylist"),
  folderRowMusic: document.getElementById("folderRowMusic"),
  folderRowPlaylistAudio: document.getElementById("folderRowPlaylistAudio"),
  videoDirInput: document.getElementById("videoDirInput"),
  playlistDirInput: document.getElementById("playlistDirInput"),
  musicDirInput: document.getElementById("musicDirInput"),
  playlistAudioDirInput: document.getElementById("playlistAudioDirInput"),
  foldersSavedHint: document.getElementById("foldersSavedHint"),
  startDownloadBtn: document.getElementById("startDownloadBtn"),
  jobsCount: document.getElementById("jobsCount"),
  clearJobsBtn: document.getElementById("clearJobsBtn"),
  jobsList: document.getElementById("jobsList"),
};

async function checkHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    const ok = data.tools && data.tools["yt-dlp"] && data.tools["ffmpeg"];
    state.serverRunning = true;
    els.stopServerBtn.textContent = "Stop Server";
    els.stopServerBtn.disabled = false;
    if (ok) {
      els.toolStatus.classList.add("hidden");
    } else {
      els.toolStatus.textContent = "Missing yt-dlp/ffmpeg";
      els.toolStatus.classList.remove("hidden");
    }
    if (data.default_download_dir) {
      els.videoDirInput.placeholder = data.default_download_dir;
      els.playlistDirInput.placeholder = data.default_download_dir;
      els.musicDirInput.placeholder = data.default_download_dir;
      els.playlistAudioDirInput.placeholder = data.default_download_dir;
    }
    return true;
  } catch {
    state.serverRunning = false;
    els.stopServerBtn.textContent = "Start Server";
    els.stopServerBtn.disabled = false;
    els.toolStatus.textContent = "Background server stopped";
    els.toolStatus.classList.remove("hidden");
    return false;
  }
}

function getActiveFolderKey() {
  if (state.media && state.media.type === "playlist") {
    return state.mode === "audio" ? "playlist_audio_dir" : "playlist_dir";
  }
  if (state.mode === "audio") return "music_dir";
  return "video_dir";
}

function getActiveFolderInput() {
  const key = getActiveFolderKey();
  if (key === "playlist_dir") return els.playlistDirInput;
  if (key === "music_dir") return els.musicDirInput;
  if (key === "playlist_audio_dir") return els.playlistAudioDirInput;
  return els.videoDirInput;
}

function syncActiveFolderInput() {
  const key = getActiveFolderKey();
  const rows = [
    ["video_dir", els.folderRowVideo],
    ["playlist_dir", els.folderRowPlaylist],
    ["music_dir", els.folderRowMusic],
    ["playlist_audio_dir", els.folderRowPlaylistAudio],
  ];
  for (const [rowKey, rowEl] of rows) {
    const isActive = rowKey === key;
    rowEl.classList.toggle("active", isActive);
    const badge = rowEl.querySelector(".folder-active-badge");
    if (badge) badge.classList.toggle("hidden", !isActive);
  }
}

function applySettingsToUi(data, showHint = false) {
  state.settings = {
    video_dir: data.video_dir || "",
    playlist_dir: data.playlist_dir || "",
    playlist_audio_dir: data.playlist_audio_dir || "",
    music_dir: data.music_dir || "",
    video_quality: data.video_quality || "best",
    video_container: data.video_container || "mp4",
    audio_format: data.audio_format || "opus",
    audio_bitrate: data.audio_bitrate || "320",
    embed_metadata: typeof data.embed_metadata === "boolean" ? data.embed_metadata : true,
    embed_thumbnail: typeof data.embed_thumbnail === "boolean" ? data.embed_thumbnail : true,
  };
  els.videoDirInput.value = state.settings.video_dir;
  els.playlistDirInput.value = state.settings.playlist_dir;
  els.playlistAudioDirInput.value = state.settings.playlist_audio_dir;
  els.musicDirInput.value = state.settings.music_dir;

  if ([...els.videoQuality.options].some((o) => o.value === state.settings.video_quality)) {
    els.videoQuality.value = state.settings.video_quality;
  }
  els.videoContainer.value = state.settings.video_container;
  els.audioFormat.value = state.settings.audio_format;
  els.audioBitrate.value = state.settings.audio_bitrate;
  els.embedMetadata.checked = state.settings.embed_metadata;
  els.embedThumbnail.checked = state.settings.embed_thumbnail;

  syncActiveFolderInput();
  if (showHint) {
    els.foldersSavedHint.classList.remove("hidden");
    setTimeout(() => els.foldersSavedHint.classList.add("hidden"), 1800);
  }
}

async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    if (!res.ok) return;
    applySettingsToUi(await res.json(), false);
  } catch {
    // ignore transient errors
  }
}

async function saveSettings(partial) {
  Object.assign(state.settings, partial);
  try {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(partial),
    });
    if (!res.ok) return;
    const data = await res.json();
    Object.assign(state.settings, data);
    syncActiveFolderInput();
    els.foldersSavedHint.classList.remove("hidden");
    setTimeout(() => els.foldersSavedHint.classList.add("hidden"), 1800);
  } catch {
    // ignore
  }
}

function updateTabButtons() {
  const hasSingle = Boolean(state.singleMedia);
  const hasPlaylist = Boolean(
    (state.singleMedia && state.singleMedia.has_list) || state.playlistMedia
  );

  // Keep all four download choices visible; disable the group that this URL cannot support.
  els.tabVideo.disabled = !hasSingle;
  els.tabAudio.disabled = !hasSingle;
  els.tabPlaylistVideo.disabled = !hasPlaylist;
  els.tabPlaylistMusic.disabled = !hasPlaylist;

  els.tabVideo.classList.toggle("active", state.activeTab === "video");
  els.tabAudio.classList.toggle("active", state.activeTab === "audio");
  els.tabPlaylistVideo.classList.toggle("active", state.activeTab === "playlist-video");
  els.tabPlaylistMusic.classList.toggle("active", state.activeTab === "playlist-music");
}

function setMode(mode, tabName = null) {
  state.mode = mode;
  if (tabName) {
    state.activeTab = tabName;
  }
  updateTabButtons();
  els.videoOptions.classList.toggle("hidden", mode !== "video");
  els.audioOptions.classList.toggle("hidden", mode !== "audio");
  updateBitrateVisibility();
  syncActiveFolderInput();
}

function updateBitrateVisibility() {
  els.audioBitrateField.classList.remove("hidden");
}

async function fetchInspect(url, forcePlaylist) {
  const qs = new URLSearchParams({
    url,
    playlist: forcePlaylist ? "true" : "false",
  });
  const res = await fetch(`/api/inspect?${qs.toString()}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Failed to inspect URL");
  }
  return data;
}

async function inspectUrl(url, forcePlaylist = false) {
  if (!url) return;
  els.inspectError.classList.add("hidden");
  els.inspectLoading.classList.remove("hidden");
  els.inspectBtn.disabled = true;

  try {
    state.media = null;
    state.singleMedia = null;
    state.playlistMedia = null;
    els.mediaSection.classList.add("hidden");
    state.selectedPlaylistIndices.clear();
    updateTabButtons();
    const data = await fetchInspect(url, forcePlaylist);
    if (data.type === "playlist") {
      state.playlistMedia = data;
      renderMedia(data, data.is_music ? "playlist-music" : "playlist-video");
    } else {
      state.singleMedia = data;
      renderMedia(data, data.is_music ? "audio" : "video");
    }
  } catch (err) {
    els.inspectError.textContent = err.message || String(err);
    els.inspectError.classList.remove("hidden");
  } finally {
    els.inspectLoading.classList.add("hidden");
    els.inspectBtn.disabled = false;
  }
}

async function selectTab(tabName) {
  const isPlaylistTab = tabName === "playlist-video" || tabName === "playlist-music";
  const targetMode = tabName === "audio" || tabName === "playlist-music" ? "audio" : "video";

  if (!isPlaylistTab) {
    if (state.singleMedia) {
      renderMedia(state.singleMedia, tabName);
    }
    return;
  }

  if (state.playlistMedia) {
    renderMedia(state.playlistMedia, tabName);
    return;
  }

  const baseUrl =
    (state.singleMedia && (state.singleMedia.original_url || state.singleMedia.url)) ||
    els.urlInput.value.trim();
  if (!baseUrl) return;

  els.inspectError.classList.add("hidden");
  els.inspectLoading.classList.remove("hidden");
  try {
    const data = await fetchInspect(baseUrl, true);
    state.playlistMedia = data;
    renderMedia(data, tabName);
  } catch (err) {
    els.inspectError.textContent = err.message || String(err);
    els.inspectError.classList.remove("hidden");
  } finally {
    els.inspectLoading.classList.add("hidden");
  }
}

function renderMedia(media, preferredTab = null) {
  const isNewMedia = state.media !== media;
  state.media = media;
  els.mediaSection.classList.remove("hidden");
  els.mediaThumb.src = media.thumbnail || "";
  els.mediaTitle.textContent = media.title || "Untitled";
  els.mediaUploader.textContent = media.uploader || "";

  if (media.type === "playlist") {
    els.mediaTypeBadge.textContent = media.is_music ? "YouTube Music Playlist" : "Playlist";
    els.mediaDurationBadge.textContent = `${media.count} items`;
    els.cutSectionBox.classList.add("hidden");
    els.playlistBox.classList.remove("hidden");

    if (isNewMedia) {
      state.selectedPlaylistIndices = new Set((media.entries || []).map((e) => e.index));
      state.playlistFilter = "";
      els.playlistFilter.value = "";
    }
    renderPlaylistEntries();
  } else {
    els.mediaTypeBadge.textContent = media.is_music ? "YouTube Music" : "YouTube Video";
    els.mediaDurationBadge.textContent = media.duration_str || "";
    els.cutSectionBox.classList.remove("hidden");
    els.playlistBox.classList.add("hidden");
    initCutControls(media.duration || 0);

    // Populate available resolutions and restore saved quality (or closest available <= saved)
    const preferredQuality = state.settings.video_quality || els.videoQuality.value || "best";
    els.videoQuality.innerHTML = '<option value="best">Best Available</option>';
    for (const r of media.resolutions || []) {
      const opt = document.createElement("option");
      opt.value = r.value;
      opt.textContent = r.label;
      els.videoQuality.appendChild(opt);
    }
    const availableOpts = [...els.videoQuality.options].map((o) => o.value);
    if (availableOpts.includes(preferredQuality)) {
      els.videoQuality.value = preferredQuality;
    } else if (preferredQuality !== "best") {
      const targetH = parseInt(preferredQuality, 10) || 0;
      const numericHeights = availableOpts
        .filter((v) => v !== "best")
        .map((v) => parseInt(v, 10))
        .filter((n) => n <= targetH)
        .sort((a, b) => b - a);
      els.videoQuality.value = numericHeights.length > 0 ? String(numericHeights[0]) : "best";
    } else {
      els.videoQuality.value = "best";
    }
  }

  const tab =
    preferredTab ||
    (media.type === "playlist"
      ? media.is_music
        ? "playlist-music"
        : "playlist-video"
      : media.is_music
        ? "audio"
        : "video");
  const mode = tab === "audio" || tab === "playlist-music" ? "audio" : "video";
  setMode(mode, tab);
}

function renderPlaylistEntries() {
  const entries = (state.media && state.media.entries) || [];
  const filter = state.playlistFilter.trim().toLowerCase();
  els.playlistEntries.innerHTML = "";

  for (const entry of entries) {
    if (filter && !entry.title.toLowerCase().includes(filter)) {
      continue;
    }
    const row = document.createElement("label");
    row.className = "playlist-entry";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.selectedPlaylistIndices.has(entry.index);
    cb.addEventListener("change", () => {
      if (cb.checked) {
        state.selectedPlaylistIndices.add(entry.index);
      } else {
        state.selectedPlaylistIndices.delete(entry.index);
      }
      updatePlaylistCount();
    });

    const idxSpan = document.createElement("span");
    idxSpan.className = "playlist-entry-idx";
    idxSpan.textContent = `#${entry.index}`;

    const titleSpan = document.createElement("span");
    titleSpan.className = "playlist-entry-title";
    titleSpan.textContent = entry.title;
    titleSpan.title = entry.title;

    const durSpan = document.createElement("span");
    durSpan.className = "playlist-entry-dur";
    durSpan.textContent = entry.duration_str || "";

    row.append(cb, idxSpan, titleSpan, durSpan);
    els.playlistEntries.appendChild(row);
  }
  updatePlaylistCount();
}

function updatePlaylistCount() {
  const total = (state.media && state.media.entries && state.media.entries.length) || 0;
  els.playlistSelectedCount.textContent = `${state.selectedPlaylistIndices.size} / ${total} selected`;
}

function formatHms(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

function setHmsInputs(prefix, totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  els[`${prefix}H`].value = Math.floor(s / 3600);
  els[`${prefix}M`].value = Math.floor((s % 3600) / 60);
  els[`${prefix}S`].value = s % 60;
}

function readHmsSeconds(prefix) {
  const h = Math.max(0, parseInt(els[`${prefix}H`].value || "0", 10) || 0);
  const m = parseInt(els[`${prefix}M`].value || "0", 10) || 0;
  const s = parseInt(els[`${prefix}S`].value || "0", 10) || 0;
  return Math.max(0, h * 3600 + m * 60 + s);
}

function initCutControls(duration) {
  const dur = Math.max(0, Math.floor(duration || 0));
  if (dur > 0) {
    els.cutSliderWrap.classList.remove("hidden");
    els.startRange.max = dur;
    els.endRange.max = dur;
    els.startRange.value = 0;
    els.endRange.value = dur;
    setHmsInputs("start", 0);
    setHmsInputs("end", dur);
  } else {
    els.cutSliderWrap.classList.add("hidden");
    setHmsInputs("start", 0);
    setHmsInputs("end", 0);
  }
  updateCutSummary();
}

function updateCutSummary() {
  const dur = Math.max(0, Math.floor((state.media && state.media.duration) || 0));
  const startSec = readHmsSeconds("start");
  const endSec = readHmsSeconds("end");

  const hasCustomEnd = endSec > 0 && (dur === 0 || endSec < dur);
  const invalid = (endSec > 0 || dur > 0) && endSec <= startSec && (startSec > 0 || hasCustomEnd);
  els.cutErrorHint.classList.toggle("hidden", !invalid);

  if (startSec === 0 && !hasCustomEnd) {
    els.cutSummaryBadge.textContent = dur > 0 ? `Full (${formatHms(dur)})` : "Full video";
  } else if (invalid) {
    els.cutSummaryBadge.textContent = "Invalid range";
  } else {
    const endLabel = endSec > 0 ? formatHms(endSec) : "End";
    const clipLen = endSec > startSec ? ` (${formatHms(endSec - startSec)} clip)` : "";
    els.cutSummaryBadge.textContent = `${formatHms(startSec)} → ${endLabel}${clipLen}`;
  }
}

async function startDownload() {
  if (!state.media) return;
  const isPlaylist = state.media.type === "playlist";
  if (isPlaylist && state.selectedPlaylistIndices.size === 0) {
    alert("Select at least one video from the playlist to download.");
    return;
  }

  let startTimeStr = "";
  let endTimeStr = "";
  if (!isPlaylist) {
    const dur = Math.max(0, Math.floor(state.media.duration || 0));
    const startSec = readHmsSeconds("start");
    const endSec = readHmsSeconds("end");
    const hasCustomEnd = endSec > 0 && (dur === 0 || endSec < dur);

    if ((startSec > 0 || hasCustomEnd) && endSec > 0 && endSec <= startSec) {
      alert("End time must be after Start time.");
      return;
    }
    if (startSec > 0) startTimeStr = String(startSec);
    if (hasCustomEnd) endTimeStr = String(endSec);
  }

  const selectedSet = state.selectedPlaylistIndices;
  const playlistItemsInfo = isPlaylist
    ? (state.media.entries || [])
        .filter((e) => selectedSet.has(e.index) && e.url)
        .map((e) => ({ index: e.index, title: e.title || "", url: e.url }))
    : [];

  const activeKey = getActiveFolderKey();
  const activeOutputDir = getActiveFolderInput().value.trim();
  if (activeOutputDir !== state.settings[activeKey]) {
    saveSettings({ [activeKey]: activeOutputDir });
  }

  const payload = {
    url: state.media.url,
    mode: state.mode,
    title: state.media.title,
    quality: els.videoQuality.value,
    video_container: els.videoContainer.value,
    audio_format: els.audioFormat.value,
    audio_bitrate: els.audioBitrate.value,
    start_time: startTimeStr,
    end_time: endTimeStr,
    is_playlist: isPlaylist,
    playlist_items: isPlaylist ? [...selectedSet].sort((a, b) => a - b) : [],
    playlist_items_info: playlistItemsInfo,
    playlist_title: isPlaylist ? state.media.title : "",
    embed_metadata: els.embedMetadata.checked,
    embed_thumbnail: els.embedThumbnail.checked,
    output_dir: activeOutputDir,
  };

  els.startDownloadBtn.disabled = true;
  try {
    const res = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Failed to start download");
    }
    await refreshJobs();
  } catch (err) {
    alert(err.message || String(err));
  } finally {
    els.startDownloadBtn.disabled = false;
  }
}

let lastJobsSnapshot = "";

async function refreshJobs() {
  if (!state.serverRunning) return;
  try {
    const res = await fetch("/api/jobs");
    const data = await res.json();
    const jobs = data.jobs || [];
    const snapshot = JSON.stringify(jobs);
    if (snapshot === lastJobsSnapshot) return;
    lastJobsSnapshot = snapshot;
    renderJobs(jobs);
  } catch {
    // ignore transient poll errors
  }
}

function renderJobs(jobs) {
  els.jobsCount.textContent = String(jobs.length);
  els.clearJobsBtn.classList.toggle("hidden", jobs.length === 0);
  if (jobs.length === 0) {
    els.jobsList.innerHTML =
      '<p class="empty-state">No downloads yet. Open a link from your browser or paste a URL above.</p>';
    return;
  }

  els.jobsList.innerHTML = "";
  for (const job of jobs) {
    const card = document.createElement("div");
    card.className = "job-item";

    const top = document.createElement("div");
    top.className = "job-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "job-title-wrap";

    if (job.playlist_title) {
      const plTag = document.createElement("div");
      plTag.className = "job-playlist-tag";
      const posLabel = job.playlist_index != null ? ` • #${String(job.playlist_index).padStart(2, "0")}` : "";
      plTag.textContent = `Playlist: ${job.playlist_title}${posLabel}`;
      titleWrap.appendChild(plTag);
    }

    const title = document.createElement("div");
    title.className = "job-title";
    title.textContent = job.title || job.url;
    title.title = job.title || job.url;
    titleWrap.appendChild(title);

    const actions = document.createElement("div");
    actions.className = "job-actions";

    const statusBadge = document.createElement("span");
    statusBadge.className = job.status === "completed" ? "badge badge-completed" : "badge badge-muted";
    statusBadge.textContent = job.status;
    actions.appendChild(statusBadge);

    if (job.status === "downloading" || job.status === "queued" || job.status === "postprocessing") {
      const cancelBtn = document.createElement("button");
      cancelBtn.className = "btn btn-small btn-ghost";
      cancelBtn.textContent = "Cancel";
      cancelBtn.onclick = async () => {
        await fetch(`/api/jobs/${job.id}/cancel`, { method: "POST" });
        refreshJobs();
      };
      actions.appendChild(cancelBtn);
    } else if (job.status === "completed") {
      const openBtn = document.createElement("button");
      openBtn.className = "btn btn-small btn-ghost";
      openBtn.textContent = "Show in Folder";
      openBtn.onclick = () => openFolder(job.filepath || job.output_dir);
      actions.appendChild(openBtn);
    }

    top.append(titleWrap, actions);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = `progress-fill ${job.status}`;
    fill.style.width = `${Math.round(job.progress || 0)}%`;
    track.appendChild(fill);

    const meta = document.createElement("div");
    meta.className = "job-meta";
    const left = document.createElement("span");
    if (job.status === "error") {
      left.textContent = job.error || "Download failed";
    } else if (job.status === "completed") {
      left.textContent = job.filepath || job.output_dir;
    } else {
      left.textContent = `${(job.progress || 0).toFixed(1)}%${job.speed ? ` • ${job.speed}` : ""}`;
    }

    const right = document.createElement("span");
    right.textContent = job.eta && job.status === "downloading" ? `ETA ${job.eta}` : job.mode.toUpperCase();

    meta.append(left, right);
    card.append(top, track, meta);
    els.jobsList.appendChild(card);
  }
}

async function openFolder(path) {
  await fetch("/api/open-folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: path || null }),
  });
}

// Event wiring
els.inspectForm.addEventListener("submit", (e) => {
  e.preventDefault();
  inspectUrl(els.urlInput.value.trim(), false);
});

els.tabVideo.addEventListener("click", () => selectTab("video"));
els.tabAudio.addEventListener("click", () => selectTab("audio"));
els.tabPlaylistVideo.addEventListener("click", () => selectTab("playlist-video"));
els.tabPlaylistMusic.addEventListener("click", () => selectTab("playlist-music"));
els.videoQuality.addEventListener("change", () => {
  saveSettings({ video_quality: els.videoQuality.value });
});
els.videoContainer.addEventListener("change", () => {
  saveSettings({ video_container: els.videoContainer.value });
});
els.audioFormat.addEventListener("change", () => {
  updateBitrateVisibility();
  saveSettings({ audio_format: els.audioFormat.value });
});
els.audioBitrate.addEventListener("change", () => {
  saveSettings({ audio_bitrate: els.audioBitrate.value });
});
els.embedMetadata.addEventListener("change", () => {
  saveSettings({ embed_metadata: els.embedMetadata.checked });
});
els.embedThumbnail.addEventListener("change", () => {
  saveSettings({ embed_thumbnail: els.embedThumbnail.checked });
});
els.clearCutBtn.addEventListener("click", () => {
  initCutControls((state.media && state.media.duration) || 0);
});

els.startRange.addEventListener("input", () => {
  const sVal = parseInt(els.startRange.value, 10) || 0;
  const eVal = parseInt(els.endRange.value, 10) || 0;
  if (sVal >= eVal && eVal > 0) {
    els.startRange.value = Math.max(0, eVal - 1);
  }
  setHmsInputs("start", parseInt(els.startRange.value, 10) || 0);
  updateCutSummary();
});

els.endRange.addEventListener("input", () => {
  const sVal = parseInt(els.startRange.value, 10) || 0;
  const eVal = parseInt(els.endRange.value, 10) || 0;
  if (eVal <= sVal) {
    els.endRange.value = Math.min(parseInt(els.endRange.max, 10) || eVal, sVal + 1);
  }
  setHmsInputs("end", parseInt(els.endRange.value, 10) || 0);
  updateCutSummary();
});

for (const prefix of ["start", "end"]) {
  for (const unit of ["H", "M", "S"]) {
    els[`${prefix}${unit}`].addEventListener("input", () => {
      const dur = Math.max(0, Math.floor((state.media && state.media.duration) || 0));
      const rawM = parseInt(els[`${prefix}M`].value || "0", 10) || 0;
      const rawS = parseInt(els[`${prefix}S`].value || "0", 10) || 0;
      let sec = readHmsSeconds(prefix);
      if (dur > 0 && sec > dur) {
        sec = dur;
      }
      if (rawM < 0 || rawM > 59 || rawS < 0 || rawS > 59 || (dur > 0 && readHmsSeconds(prefix) !== sec)) {
        setHmsInputs(prefix, sec);
      }
      if (dur > 0) {
        els[`${prefix}Range`].value = sec;
      }
      updateCutSummary();
    });
  }
}

els.playlistFilter.addEventListener("input", (e) => {
  state.playlistFilter = e.target.value;
  renderPlaylistEntries();
});

els.selectAllBtn.addEventListener("click", () => {
  for (const e of (state.media && state.media.entries) || []) {
    state.selectedPlaylistIndices.add(e.index);
  }
  renderPlaylistEntries();
});

els.deselectAllBtn.addEventListener("click", () => {
  state.selectedPlaylistIndices.clear();
  renderPlaylistEntries();
});

els.invertSelectionBtn.addEventListener("click", () => {
  const entries = (state.media && state.media.entries) || [];
  const next = new Set();
  for (const e of entries) {
    if (!state.selectedPlaylistIndices.has(e.index)) {
      next.add(e.index);
    }
  }
  state.selectedPlaylistIndices = next;
  renderPlaylistEntries();
});

els.startDownloadBtn.addEventListener("click", startDownload);
els.clearJobsBtn.addEventListener("click", async () => {
  await fetch("/api/jobs/clear", { method: "POST" });
  refreshJobs();
});

for (const btn of document.querySelectorAll(".folder-open-btn")) {
  btn.addEventListener("click", () => {
    const key = btn.getAttribute("data-key");
    openFolder((key && state.settings[key]) || null);
  });
}

els.videoDirInput.addEventListener("change", () => {
  saveSettings({ video_dir: els.videoDirInput.value.trim() });
});

els.playlistDirInput.addEventListener("change", () => {
  saveSettings({ playlist_dir: els.playlistDirInput.value.trim() });
});

els.musicDirInput.addEventListener("change", () => {
  saveSettings({ music_dir: els.musicDirInput.value.trim() });
});

els.playlistAudioDirInput.addEventListener("change", () => {
  saveSettings({ playlist_audio_dir: els.playlistAudioDirInput.value.trim() });
});

let pollTimer = null;

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(refreshJobs, 1200);
}

function syncUserscriptNotice() {
  if (document.documentElement.dataset.ytgrabUserscript === "1") {
    els.userscriptNotice.classList.add("hidden");
  }
}

window.addEventListener("ytgrab-userscript-ready", syncUserscriptNotice);
// Initialize
syncUserscriptNotice();
checkHealth();
loadSettings();
refreshJobs();
startPolling();

els.stopServerBtn.addEventListener("click", async () => {
  if (!state.serverRunning) {
    els.stopServerBtn.disabled = true;
    els.stopServerBtn.textContent = "Starting…";
    window.location.href = "ytgrab://start-silent";

    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 400));
      if (await checkHealth()) {
        await loadSettings();
        await refreshJobs();
        startPolling();
        return;
      }
    }
    els.stopServerBtn.disabled = false;
    els.stopServerBtn.textContent = "Start Server";
    return;
  }

  try {
    const res = await fetch("/api/jobs");
    const data = await res.json();
    const hasActive = (data.jobs || []).some((j) =>
      ["queued", "downloading", "postprocessing"].includes(j.status)
    );
    if (hasActive && !confirm("Downloads are still running. Stop the background server anyway?")) {
      return;
    }
  } catch {
    // ignore check error
  }

  els.stopServerBtn.disabled = true;
  els.stopServerBtn.textContent = "Stopping…";
  if (pollTimer) clearInterval(pollTimer);
  try {
    await fetch("/api/shutdown", { method: "POST" });
  } catch {
    // server may close connection immediately
  }
  state.serverRunning = false;
  els.toolStatus.textContent = "Background server stopped";
  els.toolStatus.classList.remove("hidden");
  els.stopServerBtn.textContent = "Start Server";
  els.stopServerBtn.disabled = false;
});

// Auto-load ?url=... passed from a browser integration or ytgrab:// launcher
const initialParams = new URLSearchParams(window.location.search);
const initialUrl = initialParams.get("url");
if (initialUrl) {
  els.urlInput.value = initialUrl;
  inspectUrl(initialUrl, false);
}
