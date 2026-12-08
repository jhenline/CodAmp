/** Log play to Coda after ~25% of track duration (matches PLAY_LOG_THRESHOLD). */

export function attachPlayLogger(
  webamp: import("webamp").default,
  resolveSongId: () => number | null,
  resolveDurationSecs: () => number | null,
  notePlay: (songId: number) => Promise<void>,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let loggedSongId: number | null = null;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = () => {
    clear();
    loggedSongId = null;
    const songId = resolveSongId();
    const duration = resolveDurationSecs();
    if (songId == null || !duration || duration <= 0) return;
    const delayMs = Math.max(1000, duration * 0.25 * 1000);
    timer = setTimeout(() => {
      if (resolveSongId() !== songId || loggedSongId === songId) return;
      loggedSongId = songId;
      void notePlay(songId).catch((e) => console.warn("notePlay failed", e));
    }, delayMs);
  };

  const unsub = webamp.onTrackDidChange(() => schedule());
  schedule();

  return () => {
    unsub();
    clear();
  };
}