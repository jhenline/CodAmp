import { contextBridge, ipcRenderer } from "electron";
import type { AppSettings, LibraryQueueState, PlayerQueueItem, Song } from "../shared/types";

export interface CodaBridge {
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
}

export interface SettingsBridge {
  get(): Promise<AppSettings>;
  set(partial: Partial<AppSettings>): Promise<AppSettings>;
}

export interface ShellBridge {
  setContentSize(size: { width: number; height: number }): Promise<void>;
}

contextBridge.exposeInMainWorld("codamp", {
  coda: {
    testConnection: () => ipcRenderer.invoke("coda:testConnection"),
    getProfiles: () => ipcRenderer.invoke("coda:getProfiles"),
    getSongs: (params?: Record<string, string | number | boolean>) =>
      ipcRenderer.invoke("coda:getSongs", params ?? {}),
    getSong: (id: number) => ipcRenderer.invoke("coda:getSong", id),
    getLibraryQueue: () => ipcRenderer.invoke("coda:getLibraryQueue"),
    putLibraryQueue: (body: {
      items: PlayerQueueItem[];
      index: number;
      revision: number;
    }): Promise<
      | { ok: true; state: LibraryQueueState }
      | { ok: false; conflict: LibraryQueueState }
    > => ipcRenderer.invoke("coda:putLibraryQueue", body),
    getArtists: (q?: string) => ipcRenderer.invoke("coda:getArtists", q),
    getAlbums: (params?: { artist_id?: number; q?: string }) =>
      ipcRenderer.invoke("coda:getAlbums", params ?? {}),
    notePlay: (songId: number) => ipcRenderer.invoke("coda:notePlay", songId),
    setRating: (songId: number, rating: "dislike" | "like" | "love" | null) =>
      ipcRenderer.invoke("coda:setRating", songId, rating),
    proxyMediaUrl: (songId: number) => ipcRenderer.invoke("coda:proxyMediaUrl", songId),
    albumArtUrl: (albumId: number) => ipcRenderer.invoke("coda:albumArtUrl", albumId),
  } satisfies CodaBridge,
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    set: (partial: Partial<AppSettings>) => ipcRenderer.invoke("settings:set", partial),
  } satisfies SettingsBridge,
  shell: {
    setContentSize: (size: { width: number; height: number }) =>
      ipcRenderer.invoke("shell:setContentSize", size),
  } satisfies ShellBridge,
  onToast: (cb: (message: string) => void) => {
    const listener = (_: Electron.IpcRendererEvent, message: string) => cb(message);
    ipcRenderer.on("ui:toast", listener);
    return () => ipcRenderer.removeListener("ui:toast", listener);
  },
  onOpenPreferences: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on("ui:open-preferences", listener);
    return () => ipcRenderer.removeListener("ui:open-preferences", listener);
  },
  onOpenLibrary: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on("ui:open-library", listener);
    return () => ipcRenderer.removeListener("ui:open-library", listener);
  },
});