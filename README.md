# YouTube Playback Monitor

A Chrome Extension (Manifest V3) for manually opening YouTube videos and monitoring playback health. All queue and telemetry data stays in Chrome's local storage; there is no backend.

## Features

- Maintain a local queue of YouTube watch URLs.
- Open a selected video or open the next queue item with an explicit user click.
- Monitor player state: playing, paused, buffering, ended, and error.
- Display playback position, duration, player readiness, accumulated observed playing time, session starts, and player errors.
- Dark-mode popup dashboard.

## Install on macOS / Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this repository folder.
5. Pin **YouTube Playback Monitor** from the Extensions menu.

## Use

1. Open the extension popup and add one or more YouTube watch URLs.
2. Click **Open** beside a video or **Open next video**.
3. In the YouTube tab, press **Play** yourself.
4. Reopen the popup to inspect live playback state and diagnostics.

The extension does not autoplay, loop, simulate user engagement, or attempt to generate artificial views. It is intended for manual QA, player diagnostics, and checking whether playback is healthy.

## Data and privacy

- No Node.js service or remote backend.
- Queue and telemetry are stored with `chrome.storage.local`.
- The content script reads standard HTML video element properties and sends playback diagnostics to the extension service worker.

## Permissions

- `storage`: save the local queue and playback telemetry.
- `tabs`: open and inspect YouTube tabs.
- `https://www.youtube.com/*`: run the playback monitor on YouTube watch pages.

## Limitations

- YouTube may replace its player element during navigation; the content script observes DOM changes and reattaches.
- Playback time is an estimate based on sampled player state, not an authoritative YouTube analytics metric.
- A browser popup is transient; close and reopen it to refresh the dashboard.