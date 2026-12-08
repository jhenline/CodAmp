import type Webamp from "webamp";
import type { QueueSyncState } from "../shared/queueState";
import type { PlayerQueueItem } from "../shared/types";
import { webampTracksToQueueItems, type WebampTrackDescriptor } from "./codaTrackSource";

const DEBOUNCE_MS = 600;
const POLL_MS = 1500;

function playlistFingerprint(tracks: { url: string }[]): string {
  return tracks.map((t) => t.url).join("|");
}

function songIdFromUrl(url: string): number | null {
  try {
    const u = new URL(url);
    const id = u.searchParams.get("id");
    return id ? Number(id) : null;
  } catch {
    return null;
  }
}

export interface QueueMirrorDeps {
  getWebamp: () => Webamp | null;
  getState: () => QueueSyncState;
  setState: (s: QueueSyncState) => void;
  getCurrentIndex: () => number;
  putQueue: (body: {
    items: PlayerQueueItem[];
    index: number;
    revision: number;
  }) => Promise<
    | { ok: true; state: QueueSyncState }
    | { ok: false; conflict: QueueSyncState }
  >;
  onConflictToast: (message: string) => void;
  skipDisliked: () => boolean;
}

export class QueueMirror {
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private syncing = false;
  private unsubscribers: (() => void)[] = [];
  private trackMeta = new Map<number, WebampTrackDescriptor>();
  private lastFingerprint = "";

  constructor(private deps: QueueMirrorDeps) {}

  registerTrackMeta(tracks: WebampTrackDescriptor[]): void {
    for (const t of tracks) this.trackMeta.set(t.codaSongId, t);
  }

  async loadFromServer(server: QueueSyncState, tracks: WebampTrackDescriptor[]): Promise<void> {
    this.registerTrackMeta(tracks);
    this.deps.setState(server);
    const webamp = this.deps.getWebamp();
    if (!webamp) return;

    if (tracks.length === 0) return;

    const wasPlaying = webamp.getMediaStatus() === "PLAYING";
    webamp.setTracksToPlay(tracks);
    const idx = Math.max(0, Math.min(server.index, tracks.length - 1));
    if (idx > 0) webamp.setCurrentTrack(idx);
    if (!wasPlaying) webamp.pause();
    this.lastFingerprint = playlistFingerprint(webamp.getPlaylistTracks());
  }

  attach(webamp: Webamp): void {
    this.detach();
    this.lastFingerprint = playlistFingerprint(webamp.getPlaylistTracks());

    const schedulePush = () => {
      if (this.syncing) return;
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => void this.pushFromWebamp(), DEBOUNCE_MS);
    };

    const unsubTrack = webamp.onTrackDidChange(() => schedulePush());
    this.unsubscribers.push(unsubTrack);

    this.pollTimer = setInterval(() => {
      const fp = playlistFingerprint(webamp.getPlaylistTracks());
      if (fp !== this.lastFingerprint) {
        this.lastFingerprint = fp;
        schedulePush();
      }
    }, POLL_MS);
  }

  detach(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    for (const u of this.unsubscribers) u();
    this.unsubscribers = [];
  }

  async pushFromWebamp(): Promise<void> {
    const webamp = this.deps.getWebamp();
    if (!webamp) return;
    const playlist = webamp.getPlaylistTracks();
    const items = webampTracksToQueueItems(
      playlist.map((p) => ({
        codaSongId: songIdFromUrl(p.url) ?? undefined,
        metaData: { artist: p.artist, title: p.title, album: p.album },
      })),
      this.deps.getState().items,
    );
    const index = Math.max(0, Math.min(this.deps.getCurrentIndex(), items.length - 1));
    const local = { ...this.deps.getState(), items, index };
    this.syncing = true;
    try {
      const result = await this.deps.putQueue({
        items: local.items,
        index: local.index,
        revision: local.revision,
      });
      if (!result.ok) {
        const applied = result.conflict;
        this.deps.setState(applied);
        this.deps.onConflictToast("Queue updated from server (revision conflict).");
        await this.reloadWebampFromState(applied);
      } else {
        this.deps.setState(result.state);
      }
    } catch (e) {
      console.error("Queue sync failed", e);
    } finally {
      this.syncing = false;
      this.lastFingerprint = playlistFingerprint(webamp.getPlaylistTracks());
    }
  }

  private async reloadWebampFromState(state: QueueSyncState): Promise<void> {
    const mediaUrlFor = (id: number) => window.codamp.coda.proxyMediaUrl(id);
    const { queueItemToWebampTrack } = await import("./codaTrackSource");
    const tracks = await Promise.all(
      state.items.map((item) => queueItemToWebampTrack(item, mediaUrlFor)),
    );
    this.registerTrackMeta(tracks);
    await this.loadFromServer(state, tracks);
  }

  nextIndexSkippingDisliked(from: number, items: PlayerQueueItem[]): number | null {
    if (!this.deps.skipDisliked()) return from + 1 < items.length ? from + 1 : null;
    for (let i = from + 1; i < items.length; i++) {
      if (items[i].rating !== "dislike") return i;
    }
    return null;
  }
}