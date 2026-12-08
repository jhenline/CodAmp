# CodAmp kickoff

Implement **CodAmp** per `CODAMP_PLAN.md`: Electron + TypeScript + Webamp on macOS, streaming from Coda at a configurable base URL. Use main-process HTTP for all JSON APIs with `X-Coda-Profile`. Play audio from `/api/media/{song_id}` via the `codamp-media` proxy when Basic Auth is enabled. Sync playlist with `GET`/`PUT /api/player/library-queue` including revision conflicts. Do not implement house speakers, radio, YouTube, or receiver APIs.

Default dev server URL: `http://192.168.1.128:8765`.