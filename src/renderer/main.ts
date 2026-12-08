import Webamp from "webamp";
import { queueStateFromServer, type QueueSyncState } from "../shared/queueState";
import { queueItemFromSong } from "../shared/queueItem";
import type { AppSettings, PlayerQueueItem, Song } from "../shared/types";
import {
  queueItemToWebampTrack,
  songToWebampTrack,
  type WebampTrackDescriptor,
} from "../webamp/codaTrackSource";
import { QueueMirror } from "../webamp/queueMirror";
import { attachPlayLogger } from "../webamp/playLogger";
import { initLibrary } from "./library";
import { initPreferences } from "./preferences";
import { attachShellLayoutSync } from "./shellLayout";

let webamp: Webamp | null = null;
let queueState: QueueSyncState = { items: [], index: 0, revision: 0 };
let settings: AppSettings | null = null;
let currentSongId: number | null = null;
let currentTrackIndex = 0;
let currentDurationSecs: number | null = null;
let queueMirror: QueueMirror | null = null;
let playLoggerDetach: (() => void) | null = null;
let shellLayoutDetach: (() => void) | null = null;

const mediaUrlFor = (id: number) => window.codamp.coda.proxyMediaUrl(id);

function showToast(message: string): void {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 4000);
}

window.codamp.onToast(showToast);

async function buildTracksFromQueue(state: QueueSyncState): Promise<WebampTrackDescriptor[]> {
  return Promise.all(state.items.map((item) => queueItemToWebampTrack(item, mediaUrlFor)));
}

async function bootstrapQueue(): Promise<void> {
  try {
    const server = await window.codamp.coda.getLibraryQueue();
    queueState = queueStateFromServer(server);
  } catch (e) {
    console.warn("No library queue from server, loading sample songs", e);
    const songs = await window.codamp.coda.getSongs({ full: true, q: "" });
    queueState = {
      items: songs.slice(0, 50).map(queueItemFromSong),
      index: 0,
      revision: 0,
    };
  }
}

async function mountWebamp(): Promise<void> {
  const host = document.getElementById("webamp-host");
  if (!host) throw new Error("Missing #webamp-host");

  await bootstrapQueue();
  const tracks = await buildTracksFromQueue(queueState);

  webamp = new Webamp({
    initialTracks: tracks,
    enableHotkeys: true,
  });

  shellLayoutDetach?.();
  await webamp.renderInto(host);
  shellLayoutDetach = attachShellLayoutSync(webamp, host);

  if (tracks.length > 0 && queueState.index > 0 && queueState.index < tracks.length) {
    webamp.setCurrentTrack(queueState.index);
  }

  queueMirror = new QueueMirror({
    getWebamp: () => webamp,
    getState: () => queueState,
    getCurrentIndex: () => currentTrackIndex,
    setState: (s) => {
      queueState = s;
    },
    putQueue: async (body) => {
      const res = await window.codamp.coda.putLibraryQueue(body);
      if (!res.ok) {
        return { ok: false, conflict: queueStateFromServer(res.conflict) };
      }
      return { ok: true, state: queueStateFromServer(res.state) };
    },
    onConflictToast: showToast,
    skipDisliked: () => settings?.skipDisliked ?? true,
  });
  queueMirror.registerTrackMeta(tracks);
  queueMirror.attach(webamp);

  webamp.onTrackDidChange((track) => {
    if (!track || !("url" in track) || !track.url) {
      currentSongId = null;
      currentDurationSecs = null;
      return;
    }
    try {
      const u = new URL(track.url);
      const id = u.searchParams.get("id");
      currentSongId = id ? Number(id) : null;
    } catch {
      currentSongId = null;
    }
    const fromItem = queueState.items.find((i) => i.id === currentSongId);
    currentDurationSecs =
      "duration" in track && typeof track.duration === "number"
        ? track.duration
        : (fromItem?.duration_secs ?? null);
    const pl = webamp!.getPlaylistTracks();
    const idx = pl.findIndex((t) => t.url === track.url);
    if (idx >= 0) currentTrackIndex = idx;
  });

  playLoggerDetach?.();
  playLoggerDetach = attachPlayLogger(
    webamp,
    () => currentSongId,
    () => currentDurationSecs,
    (songId) => window.codamp.coda.notePlay(songId),
  );

  host.addEventListener("contextmenu", (e) => {
    if (currentSongId == null) return;
    e.preventDefault();
    void showRatingMenu(currentSongId, e.clientX, e.clientY);
  });
}

async function showRatingMenu(songId: number, x: number, y: number): Promise<void> {
  const menu = document.createElement("div");
  menu.style.cssText = `position:fixed;left:${x}px;top:${y}px;background:#222;border:1px solid #555;padding:4px 0;z-index:99999`;
  const items: { label: string; rating: "dislike" | "like" | "love" | null }[] = [
    { label: "Love", rating: "love" },
    { label: "Like", rating: "like" },
    { label: "Dislike", rating: "dislike" },
    { label: "Clear rating", rating: null },
  ];
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = item.label;
    btn.style.cssText = "display:block;width:100%;text-align:left;padding:6px 12px;border:none;background:transparent;color:#eee;cursor:pointer";
    btn.addEventListener("click", () => {
      void window.codamp.coda.setRating(songId, item.rating).then(() => showToast(`Rating: ${item.label}`));
      menu.remove();
    });
    menu.appendChild(btn);
  }
  document.body.appendChild(menu);
  const close = () => menu.remove();
  setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
}

async function enqueueSongs(songs: Song[]): Promise<void> {
  if (!webamp) return;
  const newTracks = await Promise.all(songs.map((s) => songToWebampTrack(s, mediaUrlFor)));
  webamp.appendTracks(newTracks);
  queueMirror?.registerTrackMeta(newTracks);
  queueState = {
    ...queueState,
    items: [
      ...queueState.items,
      ...songs.map(queueItemFromSong),
    ],
  };
  await queueMirror?.pushFromWebamp();
}

async function reloadAfterSettings(next: AppSettings): Promise<void> {
  settings = next;
  if (webamp) {
    shellLayoutDetach?.();
    shellLayoutDetach = null;
    webamp.dispose();
    webamp = null;
  }
  await mountWebamp();
}

async function main(): Promise<void> {
  settings = await window.codamp.settings.get();
  initPreferences(reloadAfterSettings);
  initLibrary({ enqueueSongs });

  const test = await window.codamp.coda.testConnection();
  if (!test.ok) {
    showToast(`Cannot reach Coda — open Preferences (${test.error})`);
    const dlg = document.getElementById("prefs-dialog") as HTMLDialogElement;
    dlg.showModal();
  }

  await mountWebamp();
}

main().catch((err) => {
  console.error(err);
  showToast(String(err));
});