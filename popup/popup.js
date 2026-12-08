const VIDEO_KEY = "videoQueue";
const STATE_KEY = "playbackStates";
const STATS_KEY = "playbackStats";
const $ = (id) => document.getElementById(id);
let queue = [];
let states = {};
let stats = {};

function parseVideoUrl(raw) {
  try {
    const url = new URL(raw.trim());
    if (url.hostname === "youtu.be") {
      const id = url.pathname.slice(1);
      return id ? "https://www.youtube.com/watch?v=" + id : null;
    }
    if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) return null;
    const id = url.searchParams.get("v");
    return id ? "https://www.youtube.com/watch?v=" + id : null;
  } catch { return null; }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  if (total >= 3600) return Math.floor(total / 3600) + ":" + String(Math.floor(total % 3600 / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function renderQueue() {
  const list = $("video-list");
  list.replaceChildren();
  $("queue-count").textContent = queue.length + " video" + (queue.length === 1 ? "" : "s");
  $("empty-state").hidden = queue.length > 0;
  $("open-next").disabled = queue.length === 0;

  queue.forEach((item, index) => {
    const state = Object.values(states).find((entry) => entry.videoId === item.id);
    const li = document.createElement("li");
    li.className = "video-item";
    const info = document.createElement("div");
    info.className = "video-info";
    const title = document.createElement("strong");
    title.textContent = state?.title || item.id;
    const meta = document.createElement("small");
    meta.textContent = "#" + (index + 1) + " · " + (state?.status || "NOT OPENED");
    info.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "video-actions";
    const open = document.createElement("button");
    open.className = "secondary";
    open.textContent = "Open";
    open.addEventListener("click", () => openVideo(item.url));
    const remove = document.createElement("button");
    remove.className = "remove";
    remove.textContent = "×";
    remove.title = "Remove from queue";
    remove.addEventListener("click", () => {
      queue = queue.filter((entry) => entry.id !== item.id);
      chrome.storage.local.set({ [VIDEO_KEY]: queue }, renderQueue);
    });
    actions.append(open, remove);
    li.append(info, actions);
    list.append(li);
  });
}

function renderLive() {
  const latest = Object.values(states).sort((a, b) => b.observedAt - a.observedAt)[0];
  $("playing-time").textContent = Math.floor((stats.totalPlayingSeconds || 0) / 60) + "m";
  $("sessions").textContent = String(stats.sessionsStarted || 0);
  $("errors").textContent = String(stats.errors || 0);
  if (!latest) return;
  $("live-status").textContent = latest.status;
  $("live-title").textContent = latest.title || latest.videoId || "YouTube video";
  $("current-time").textContent = formatTime(latest.currentTime);
  $("duration").textContent = formatTime(latest.duration);
  $("progress").style.width = latest.duration > 0 ? Math.min(100, latest.currentTime / latest.duration * 100) + "%" : "0%";
  $("live-detail").textContent = latest.errorCode
    ? "Player error code: " + latest.errorCode + " · readyState: " + latest.readyState
    : "readyState: " + latest.readyState + " · networkState: " + latest.networkState;
}

async function openVideo(url) {
  await chrome.tabs.create({ url, active: true });
  $("form-message").textContent = "Video opened. Press Play manually in the YouTube tab.";
}

$("add-video").addEventListener("click", async () => {
  const url = parseVideoUrl($("video-url").value);
  if (!url) {
    $("form-message").textContent = "Enter a valid YouTube watch URL or youtu.be link.";
    return;
  }
  const id = new URL(url).searchParams.get("v");
  if (queue.some((item) => item.id === id)) {
    $("form-message").textContent = "This video is already in the queue.";
    return;
  }
  queue.push({ id, url, addedAt: Date.now() });
  await chrome.storage.local.set({ [VIDEO_KEY]: queue });
  $("video-url").value = "";
  $("form-message").textContent = "Added to your local test queue.";
  renderQueue();
});

$("video-url").addEventListener("keydown", (event) => {
  if (event.key === "Enter") $("add-video").click();
});

$("open-next").addEventListener("click", async () => {
  if (!queue.length) return;
  const stored = await chrome.storage.local.get("nextQueueIndex");
  const index = (stored.nextQueueIndex || 0) % queue.length;
  await chrome.storage.local.set({ nextQueueIndex: (index + 1) % queue.length });
  await openVideo(queue[index].url);
});

async function refresh() {
  const stored = await chrome.storage.local.get([VIDEO_KEY, STATE_KEY, STATS_KEY]);
  queue = stored[VIDEO_KEY] || [];
  states = stored[STATE_KEY] || {};
  stats = stored[STATS_KEY] || {};
  renderQueue();
  renderLive();
  const tabs = await chrome.tabs.query({ url: "https://www.youtube.com/watch*" });
  for (const tab of tabs) {
    if (tab.id) chrome.tabs.sendMessage(tab.id, { type: "PING" }).catch(() => {});
  }
}
chrome.storage.onChanged.addListener(refresh);
refresh();