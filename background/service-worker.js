const STATE_KEY = "playbackStates";
const STATS_KEY = "playbackStats";
const POOL_KEY = "qaPoolTabIds";
const SCAN_KEY = "qaScanRunning";
const ALARM_NAME = "qa-pool-scan";

async function runPoolScan() {
  const stored = await chrome.storage.local.get([POOL_KEY, SCAN_KEY]);
  if (!stored[SCAN_KEY]) return;
  const ids = stored[POOL_KEY] || [];
  for (const tabId of ids) {
    try {
      // Inspect the tab without focusing it or interacting with playback.
      await chrome.tabs.sendMessage(tabId, { type: "PING" });
    } catch {
      // A closed or not-yet-loaded tab is skipped; the next scan will retry.
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "RUN_QA_POOL_SCAN") {
    runPoolScan();
    return;
  }
  if (message?.type !== "PLAYBACK_UPDATE" || !sender.tab?.id) return;
  const tabId = sender.tab.id;
  const state = { ...message.payload, tabId, observedAt: Date.now() };

  chrome.storage.local.get([STATE_KEY, STATS_KEY], (stored) => {
    const states = stored[STATE_KEY] || {};
    const stats = stored[STATS_KEY] || { totalPlayingSeconds: 0, sessionsStarted: 0, errors: 0 };
    const previous = states[tabId];
    if (previous?.status === "PLAYING" && state.status === "PLAYING") {
      stats.totalPlayingSeconds += Math.min(5, Math.max(0, (state.observedAt - previous.observedAt) / 1000));
    }
    if (state.status === "PLAYING" && previous?.status !== "PLAYING") stats.sessionsStarted += 1;
    if (state.status === "ERROR" && previous?.status !== "ERROR") stats.errors += 1;
    states[tabId] = state;
    chrome.storage.local.set({ [STATE_KEY]: states, [STATS_KEY]: stats });
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) runPoolScan();
});

chrome.runtime.onStartup.addListener(async () => {
  const stored = await chrome.storage.local.get(SCAN_KEY);
  if (stored[SCAN_KEY]) chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const stored = await chrome.storage.local.get([STATE_KEY, POOL_KEY]);
  const states = stored[STATE_KEY] || {};
  const poolIds = stored[POOL_KEY] || [];
  delete states[tabId];
  const updates = { [STATE_KEY]: states };
  // Do not overwrite a newly-created pool if an old tab's close event arrives late.
  if (poolIds.includes(tabId)) updates[POOL_KEY] = poolIds.filter(id => id !== tabId);
  await chrome.storage.local.set(updates);
});