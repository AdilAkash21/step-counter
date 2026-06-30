# Step Counter

A fast, offline-first counter you can install on your Android phone as a PWA. Adjustable step size, tap/hold repeat, undo, daily net totals, and light/dark/system themes. Data lives in `localStorage`; you can export/import a JSON backup.

## Features

- Adjustable step size from 1 to 50
- Tap, keyboard, and press-and-hold counting
- Undo (up to 50 steps), in-app confirm modals (no native `confirm()`)
- Daily net totals and recent activity (last 100 events)
- Light, dark, and system theme preferences
- Offline-ready PWA with installable home-screen icon
- JSON export/import for backups
- Safe-area insets, dark status bar, full-bleed mobile UI

## Install on Android (PWA)

1. **Host the folder** anywhere static: GitHub Pages, Netlify, Vercel, your own server, or a `localhost` tunnel.
   - GitHub Pages is the easiest. Push this folder to a repo, enable Pages on the `main` branch root.
   - **HTTPS is required** for `serviceWorker` registration on remote hosts. GitHub Pages, Netlify, Vercel all give you HTTPS for free.
2. **Open the site URL in Chrome on Android.**
3. Tap the menu (three dots) and choose **Install app** (or **Add to Home screen**).
4. Launch from the home-screen icon. It opens fullscreen with the splash background `#0b1224` and the SC logo.

> You cannot install a PWA straight from `file://` on a phone. You need an HTTPS URL (or `http://localhost` via ADB reverse / a local dev server).

## Local testing on Android

Quickest path without deploying:

1. On your computer, run a static server in this folder:
   ```
   npx serve .           # or:  python -m http.server 8000
   ```
2. Find your computer's local IP (e.g. `192.168.1.42`).
3. Make sure your phone is on the same Wi-Fi.
4. Open `http://192.168.1.42:8000/` in Chrome on the phone.
5. Chrome will offer **Install**. Some Android flavors require the URL to be HTTPS for install - in that case, use a tunnel:
   ```
   npx localtunnel --port 8000
   ```
   and open the `https://...loca.lt` URL it gives you.

## Keyboard Controls

- `Up`, `+`, or `=`: increase by the current step
- `Down`, `-`, or `_`: decrease by the current step
- `Left` / `Right`: change step size
- `U` or `Ctrl+Z`: undo
- `R` or `0`: reset (with arming - press twice within 1.5s, or once if "Confirm before reset" is off)

## Project layout

```
index.html              # Counter (home)
manifest.webmanifest    # PWA manifest
sw.js                   # Offline service worker
pages/profile.html      # Stats + recent activity
pages/settings.html     # Step, theme, haptics, confirm, import/export, wipe
js/app.js               # All shared logic on window.SC
css/style.css           # Light + dark + mobile polish
assets/icons/           # favicon.svg, icon-192/512, maskable, apple-touch-icon
```

## Data

- Storage key: `stepCounter.v1` in `localStorage`
- Imported JSON is normalized and clamped (counter is bounded to ±1e9, history to 50 entries, log to 100 entries)
- Use the **Settings → Data** section to export/import a JSON backup

## Version

1.1.0
