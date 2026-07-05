# Step Counter

A fast, offline-first step counter you can install on your phone as a PWA. Adjustable step size, hold-to-repeat, undo, daily totals, light/dark/system themes, and a **Quest** progression system with 4 difficulty modes and 100 levels. Data lives in `localStorage` with JSON export/import.

## Features

- Adjustable step size — presets (100 / 250 / 500 / 1000) or type any value
- Hold-to-repeat on + / - buttons, keyboard arrow keys
- Undo (up to 50 steps), in-app confirm modals
- Daily net totals and recent activity log
- Light, dark, and system theme preferences
- Offline-ready PWA — installable home-screen icon
- JSON export/import for backups
- **Quest page** — gamified leveling with 4 difficulties (Easy / Normal / Hard / Hell)
  - Each mode has independent level progression
  - 100 levels per mode, each level requiring 2x EXP of the previous
  - Cosmetic rewards at milestone levels (titles + badges)
  - Level-up celebration modal
  - Per-mode reset button to restart progress

## Install on your phone

You need to host the app on an HTTPS server. Choose one method:

### Option A: GitHub Pages (recommended, easiest)

1. Push this folder to a **public** GitHub repo
2. Go to repo → **Settings** → **Pages** → set source to **main branch / root** → Save
3. Wait ~30 seconds, then open `https://<your-username>.github.io/<repo-name>/`
4. In Chrome on your phone, tap the menu → **Install app** (or **Add to Home screen**)

### Option B: Local testing via tunnel (no deploy needed)

1. On your computer, open a terminal in this folder and run:
   ```
   npx serve .
   ```
2. In another terminal, run:
   ```
   npx localtunnel --port 3000
   ```
3. It will give you an `https://...loca.lt` URL — open that on your phone
4. Chrome will offer **Install app**

### Option C: Netlify / Vercel / any static host

Drag-and-drop this folder onto any static hosting service that provides HTTPS. Open the URL on your phone → Chrome → Install app.

> **Note:** You cannot install a PWA from `file://` on a phone. HTTPS is required.

## After installation

The installed app opens fullscreen with no browser UI, the SC logo as your icon, and a splash background of `#0b1224`. All data is stored on your device — no account needed.

## Keyboard Controls

| Key | Action |
|---|---|
| `Up` / `+` / `=` | Increase by step size |
| `Down` / `-` / `_` | Decrease by step size |
| `Left` / `Right` | Change step size |
| `U` / `Ctrl+Z` | Undo |
| `R` / `0` | Reset (press twice within 1.5s, or once if "Confirm before reset" is off) |

## Project layout

```
index.html              # Counter (home)
manifest.webmanifest    # PWA manifest
sw.js                   # Offline service worker
pages/quest.html        # Gamified leveling (Quest)
pages/profile.html      # Stats + recent activity
pages/settings.html     # Appearance, Preferences, Data, About
js/app.js               # All shared logic on window.SC
css/style.css           # Light + dark + mobile + quest styles
assets/icons/           # favicon.svg, icon-192/512, maskable, apple-touch-icon
SESSION.md              # Development session log
DEPLOY.md               # GitHub Pages deployment steps
```

## Data

- Storage key: `stepCounter.v1` in `localStorage`
- Quest progress (level) persists per mode; in-progress EXP resets on page unload
- Imported JSON is normalized and clamped (counter ±1e9, history 50 entries, log 100 entries)
- Use **Settings → Data** to export/import a JSON backup

## Version

1.3.0
