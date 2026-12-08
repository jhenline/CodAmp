import type { AppSettings, LibraryQueueState, PlayerQueueItem, Song } from "../shared/types";

declare global {
  interface Window {
    codamp: {
      coda: {
        testConnection(): Promise<{ ok: true } | { ok: false; error: string }>;
        getProfiles(): Promise<{ id: string; label?: string; name?: string }[]>;
        getSongs(params?: Record<string, string | number | boolean>): Promise<Song[]>;
        getSong(id: number): Promise<Song>;
        getLibraryQueue(): Promise<LibraryQueueState>;
        putLibraryQueue(body: {
          items: PlayerQueueItem[];
          index: number;
          revision: number;
        }): Promise<
          | { ok: true; state: LibraryQueueState }
          | { ok: false; conflict: LibraryQueueState }
        >;
        getArtists(q?: string): Promise<{ id: number; name: string }[]>;
        getAlbums(params?: { artist_id?: number; q?: string }): Promise<
          { id: number; title: string; artist?: string; year?: number }[]
        >;
        notePlay(songId: number): Promise<void>;
        setRating(
          songId: number,
          rating: "dislike" | "like" | "love" | null,
        ): Promise<void>;
        proxyMediaUrl(songId: number): Promise<string>;
        albumArtUrl(albumId: number): Promise<string>;
      };
      settings: {
        get(): Promise<AppSettings>;
        set(partial: Partial<AppSettings>): Promise<AppSettings>;
      };
      shell: {
        setContentSize(size: { width: number; height: number }): Promise<void>;
      };
      onToast(cb: (message: string) => void): () => void;
      onOpenPreferences(cb: () => void): () => void;
      onOpenLibrary(cb: () => void): () => void;
    };
  }
}

export {};