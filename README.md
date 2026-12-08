# CodAmp

Standalone **macOS** Electron app that plays your **Coda** library through **Webamp** (Winamp Classic UI). Music streams from your Coda server (`/api/media/{id}`); the playlist mirrors `GET`/`PUT` `/api/player/library-queue` per household profile.

## Requirements

- Node.js 20+
- A running Coda server (default `http://192.168.1.128:8765`)
- macOS to package a `.app` (development can run on Linux/Windows for UI testing)

## Setup

```bash
npm install
npm run dev      # watch + Electron
# or
npm run start    # one-shot build + run
```

## Preferences

- **Coda server URL** — LAN base URL (no trailing slash required)
- **Profile** — sent as `X-Coda-Profile` on every API call
- **HTTP Basic Auth** — optional (nginx in front of Coda)
- **Skip disliked** — skip `rating: "dislike"` when advancing (client-side)

Audio uses the `codamp-media://` protocol so Basic Auth works on `/api/media` (plain `<audio>` cannot send Authorization headers).

## macOS package

```bash
npm run pack:mac
```

Artifacts land in `release/`. Code signing and notarization are left to your Apple Developer setup.

## API scope (v1)

Implements library browse, local Webamp playback, library queue sync, play logging (`POST /api/plays` at ~25%), and song ratings (`PUT /api/songs/{id}/rating`).

Does **not** use house speaker APIs, radio, YouTube, receivers, or library admin.

## Reference

See `CODAMP_PLAN.md` and Coda’s `webapp.py` / `static/app.js` in the winnowtunes repo.