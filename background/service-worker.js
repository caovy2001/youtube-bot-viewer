const STATE_KEY = "playbackStates";
const STATS_KEY = "playbackStats";

chrome.runtime.onMessage.addListener((message, sender) => {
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

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.get(STATE_KEY, (stored) => {
    const states = stored[STATE_KEY] || {};
    delete states[tabId];
    chrome.storage.local.set({ [STATE_KEY]: states });
  });
});