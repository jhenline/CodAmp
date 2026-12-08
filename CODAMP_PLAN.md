# CodAmp: Winamp Classic client for Coda (macOS)

Portable build plan for a **separate repo** (`codamp`). Copy this file into that repo (e.g. `PLAN.md` or `PROMPT.md`) and point your AI/build session at it.

Coda server reference implementation lives in the **winnowtunes** repo (`webapp.py`, `static/app.js`), default `http://<lan-host>:8765`.

---

## Goal

Ship a **standalone macOS `.app`** (not a hosted webapp) that looks and behaves like **Winamp Classic**, using **[Webamp](https://github.com/captbaritone/webamp)** for the authentic player/playlist/EQ/chrome. All music comes from your existing **Coda** server (FastAPI, port **8765**). No local library scan.

## Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Shell | **Electron** (TypeScript) | Packages as macOS app; full control over HTTP headers and media URLs (Coda has **no CORS**). |
| Player UI | **Webamp** (`webamp` npm package) | Closest practical match to Classic skins, playlist editor, EQ, shade mode, window snapping. |
| API | **CodaClient** (fetch via Electron **main** or `session.fetch`) | Attach `X-Coda-Profile` on every request; optional Basic Auth for nginx. |
| Audio | Webamp’s internal `<audio>` → `{baseUrl}/api/media/{song_id}` | Same as Coda browser: `player.src = /api/media/${song.id}` in `static/app.js`. |

Native Swift/AppKit is **not** in this plan; Winamp fidelity beats macOS-native chrome.

## Out of scope (hard boundaries)

Do **not** call or UI-wrap:

- House playback: `POST /api/player/play`, pause/stop/seek/volume on devices, selection, group host, takeover
- Radio (`/api/radio/*`), YouTube (`/api/youtube/*`)
- Yamaha/Pioneer/receiver/scenes
- Library admin (rescan, bulk tag edit, catalog SQL browser)

**In scope for queue:** only `GET`/`PUT` `/api/player/library-queue` (per-profile playlist mirror), not house `POST /api/player/queue`.

## Coda API contract (v1)

Reference client: `static/app.js` — `profileHeaders()`, `syncQueueToServer()`, `queueItem()`, `playSong()`, `notePlay()`.

### Authentication / profile

- Header on **all** API calls: `X-Coda-Profile: jeff | trang | kurt` (default server behavior if missing: `jeff` — see `profiles.py`).
- `GET /api/profiles` for picker labels.
- Optional: HTTP Basic Auth on top of Coda (nginx); store in app preferences.

### Library browse (for “add to playlist” / media library window)

- `GET /api/library/artists?q=`
- `GET /api/library/albums` (with artist/album filters as Coda supports)
- `GET /api/songs?...` — `q`, `artist_id`, `album_id`, `genre`, `rating`, `sort`, `order`, `full`
- `GET /api/songs/{id}` — detail
- Art: `GET /api/art/albums/{album_id}`; songs expose `album_id` in JSON (`_public_song` strips filesystem `path` only)

### Playback URL

```http
GET {baseUrl}/api/media/{song_id}
```

### Server-synced queue (per profile)

- `GET /api/player/library-queue` → `{ items, index, revision, updated_at }`
- `PUT /api/player/library-queue` body (`LibraryQueuePutBody` in `webapp.py`): `{ items, index, revision }`
- Item shape (`PlayerQueueItem` / JS `queueItem()`):

```javascript
function queueItem(song) {
  return {
    id: song.id,
    artist: song.artist || "",
    title: song.title || "",
    album: song.album || "",
    year: song.year ?? null,
    album_id: song.album_id || null,
    cover: song.cover || null,
    duration_secs: song.duration_secs ?? null,
    rating: songRating(song), // "dislike" | "like" | "love" | omitted
  };
}
```

- On **409** revision mismatch: apply server `detail.items`, `detail.index`, `detail.revision` (same as `syncQueueToServer` in `static/app.js`).

### Stats / ratings

- `POST /api/plays` with `{ song_id }` after ~**25%** of duration (match Coda `PLAY_LOG_THRESHOLD` behavior).
- `PUT /api/songs/{song_id}/rating` for dislike/like/love/clear (Winamp context menu or preferences later).

### Architecture diagram

```mermaid
flowchart LR
  subgraph macApp [CodAmp_Electron]
    WebampUI[Webamp_UI]
    Bridge[CodaBridge]
    Prefs[Preferences]
  end
  subgraph coda [Coda_Server]
    API[FastAPI_8765]
    Media["/api/media"]
    Queue["/api/player/library-queue"]
  end
  Prefs --> Bridge
  WebampUI --> Bridge
  Bridge -->|"X-Coda-Profile"| API
  WebampUI -->|"audio src"| Media
  Bridge --> Queue
```

## Architecture (new repo)

Suggested repo name: **codamp** (alias: coda-winamp).

```
codamp/
  package.json
  electron-builder.yml          # mac .app / optional dmg
  tsconfig.json
  src/
    main.ts                     # app lifecycle, Coda fetch gateway, protocol
    preload.ts                  # expose safe IPC: coda.*, settings.*
    coda/
      client.ts                 # typed REST wrapper
      types.ts                  # Song, QueueState, Profile
      queueSync.ts              # revision / 409 handling
    webamp/
      createWebamp.ts           # mount Webamp, initial tracks
      codaTrackSource.ts        # map Coda songs → Webamp track descriptors + media URL
      queueMirror.ts            # Webamp playlist events ↔ PUT library-queue
    ui/
      preferences.html|tsx      # server URL, profile, skip-disliked, connection test
      libraryBrowser.*          # Winamp-styled or minimal “add tracks” (phase 3)
  assets/                       # app icon (not Winamp trademark art in store builds)
  README.md                     # link to Coda API + dev setup
  PROMPT.md                     # optional: excerpt from this plan for AI sessions
```

### Electron networking pattern (required)

Coda does not send `Access-Control-Allow-Origin`. Implement:

1. **Main-process `CodaClient`** — all JSON API via `net.fetch` / Node with profile header.
2. **Media URLs** — pass absolute `http://192.168.x.x:8765/api/media/{id}` into Webamp; if renderer fetch fails, proxy range requests in main (spike in milestone 1).

### Webamp integration strategy

1. **Milestone 1:** Instantiate Webamp with a **static playlist** from `GET /api/songs?q=…` or hard-coded IDs; confirm audio plays from Coda LAN URL.
2. **Milestone 2:** On playlist change / track end, sync to `PUT /api/player/library-queue`; on startup `GET` queue and honor `index`.
3. **Milestone 3:** “Media Library” companion window to browse artists/albums and **enqueue** (replaces local filesystem ML).

Check Webamp’s API for:

- `loadTracks([{ url, duration, metaData: { artist, title } }])` (confirm against package docs)
- Playlist reorder/remove events to drive queue PUT
- Default **Classic** skin bundled (preferred default)

## UX mapping (Winamp ↔ Coda)

| Winamp affordance | Coda backing |
|-------------------|--------------|
| Playlist (PL) | `library-queue` items + `index` |
| Play / pause / stop / next | Local audio only; advance queue client-side |
| EQ | Webamp built-in (client-side); **not** `/api/player/tone` |
| Add / open file | **Disabled** or retitled “Add from library…” → library window |
| Time / bitrate display | `duration_secs`, `bitrate_kbps`, `format` from song JSON |
| Shuffle / repeat | Client-only flags; shuffle order locally then PUT queue |
| Skip disliked on next | Setting: skip items with `rating === "dislike"` when advancing |

## Development workflow

| Activity | Where |
|----------|--------|
| API reference | winnowtunes repo: `webapp.py`, `static/app.js` |
| **Implementation** | **New git repo on your Mac** — Node 20+, `npm run dev` |
| Server | Existing Coda host (e.g. `http://192.168.1.128:8765`); no server changes required for v1 |

## Implementation todos

1. **scaffold-repo** — Electron + TypeScript + electron-builder (mac), webamp dependency, README/PROMPT
2. **coda-client** — Main-process CodaClient (base URL, `X-Coda-Profile`, optional Basic Auth)
3. **m1-webamp-audio** — Webamp + `/api/media` URLs; preferences + connection test
4. **m2-queue-sync** — GET/PUT `library-queue`, revision + 409; mirror Webamp playlist events
5. **m3-library-browser** — Artists/albums/songs; enqueue with `queueItem` shape; album art
6. **m4-plays-ratings-packaging** — `POST /api/plays` at 25%; rating PUT; `.app` build docs

## Milestones and acceptance tests

### M1 — Play through Webamp (spike)

- Preferences: base URL, profile, “Test connection” (`GET /api/status` or `/api/profiles`).
- Load tracks from `GET /api/songs?full=true` (or search `q`).
- Webamp plays `{base}/api/media/{id}` on macOS speakers.
- **Pass:** hear FLAC/MP3 from Coda; profile header verified.

### M2 — Queue sync with Coda web UI

- On launch: `GET /api/player/library-queue` → populate Webamp playlist; honor `index`.
- On playlist edit in Webamp: debounced `PUT` with current `revision`.
- **Pass:** same profile in CodAmp and Coda browser → queue matches; 409 → server wins without corruption.

### M3 — Library browser + enqueue

- Browse artists → albums → tracks; double-click enqueues.
- Album art via `/api/art/albums/{album_id}`.
- **Pass:** only API `id` and metadata — no local paths.

### M4 — Polish

- `POST /api/plays` at 25% threshold.
- `PUT` rating from context menu.
- electron-builder local `.app` (document signing/notarization).
- Classic skin, shade mode, EQ window.

### M5 — Later (not v1)

- Custom WSZ skins (if Webamp supports)
- Milkdrop / visualization
- Menu bar mini-player
- Global media keys (`globalShortcut`)

## Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Webamp cannot set custom headers on media URL | Main-process media proxy; spike in M1 |
| Webamp playlist API limited for bidirectional sync | Canonical queue in adapter; Webamp as view |
| `GET /api/songs` without scope caps at 500 rows | Browse by `artist_id` / `album_id` or `q` |
| Queue fights with Coda web UI | Toast on 409; optional pause sync while editing |

## Suggested kickoff prompt (new repo / AI session)

> Implement **CodAmp** per `PLAN.md`: Electron + TypeScript + Webamp on macOS, streaming from Coda at configurable base URL. Use main-process HTTP for all JSON APIs with `X-Coda-Profile`. Play audio from `/api/media/{song_id}`. Sync playlist with `GET`/`PUT /api/player/library-queue` including revision conflicts. Do not implement house speakers, radio, YouTube, or receiver APIs. Start with milestone M1.

Default dev server URL: `http://192.168.1.128:8765` (change to your LAN).

## Success criteria (v1 done)

- macOS `.app` opens Winamp Classic UI (Webamp default skin).
- User configures Coda URL + household profile; browses remote library; plays locally.
- Playlist stays consistent with Coda web **Local music** queue for the same profile.
- Zero dependencies on house speaker, radio, YouTube, or receiver endpoints.