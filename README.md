# YouTube Playback Monitor

A Chrome Extension (Manifest V3) for manually opening YouTube videos and monitoring playback health. All queue and telemetry data stays in Chrome's local storage; there is no backend.

## Features

- Maintain a local queue of YouTube watch URLs.
- Open a selected video or the next queue item with an explicit user click.
- Create a dedicated QA tab pool (up to 10 tabs) from the first items in the queue.
- Mute video elements by default in tabs where the content monitor is installed.
- Start/Pause a recurring QA scan that pings pool tabs every 30 seconds without switching focus or interacting with playback.
- Monitor player state, playback position, duration, readiness, observed playing time, session starts, and player errors.
- Dark-mode popup dashboard.

## Install on macOS / Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this repository folder.
5. Pin **YouTube Playback Monitor** from the Extensions menu.

## Use

1. Add YouTube watch URLs to the queue.
2. Choose a pool size (1–10) and click **Create pool**. The pool uses the first queued videos and opens them in inactive tabs.
3. Click **Start QA scan** to periodically request diagnostics from each pool tab, or **Pause** to stop the scan.
4. Click **Close pool** to close only the tabs owned by the pool.
5. Playback remains manual; press Play yourself only when you need to test actual playback behavior.

The scan repeats diagnostics, not video playback. It does not autoplay, loop, simulate engagement, switch active tabs, or attempt to generate artificial views.

## Data and privacy

- No Node.js service or remote backend.
- Queue, pool tab IDs, scan state, and telemetry are stored with `chrome.storage.local`.
- The content script reads standard HTML video element properties and sends playback diagnostics to the extension service worker.

## Permissions

- `storage`: save the local queue, pool configuration, and telemetry.
- `tabs`: create, inspect, and close extension-managed tabs.
- `alarms`: schedule recurring QA scans.
- YouTube host permissions: run the monitor on YouTube watch pages.

## Limitations

- Chrome may delay alarms; the scan interval is configured for 30 seconds and is not a real-time guarantee.
- YouTube may replace its player element during navigation; the content script observes DOM changes and reattaches.
- Playback time is an estimate based on sampled player state, not an authoritative YouTube analytics metric.
- A browser popup is transient; QA scan scheduling runs in the extension service worker and continues after the popup closes.