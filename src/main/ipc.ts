import { BrowserWindow, ipcMain, dialog } from "electron";
import { CodaClient } from "../coda/client";
import type { AppSettings } from "../shared/types";
import { loadSettings, saveSettings } from "./settingsStore";

export function registerShellIpc(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle("shell:setContentSize", (_e, size: { width: number; height: number }) => {
    const win = getWindow();
    if (!win) return;
    const width = Math.round(size.width);
    const height = Math.round(size.height);
    if (width < 160 || height < 100) return;
    win.setContentSize(width, height);
    if (!win.isVisible()) win.show();
  });
}

export function registerIpc(
  getClient: () => CodaClient,
  getSettings: () => AppSettings,
  onSettingsChanged: (s: AppSettings) => void,
): void {
  ipcMain.handle("settings:get", () => loadSettings());

  ipcMain.handle("settings:set", (_e, partial: Partial<AppSettings>) => {
    const next = { ...loadSettings(), ...partial };
    saveSettings(next);
    getClient().updateSettings(next);
    onSettingsChanged(next);
    return next;
  });

  ipcMain.handle("coda:testConnection", async () => {
    try {
      await getClient().getProfiles();
      return { ok: true as const };
    } catch (e) {
      const err = e as Error;
      return { ok: false as const, error: err.message };
    }
  });

  ipcMain.handle("coda:getProfiles", () => getClient().getProfiles());
  ipcMain.handle("coda:getStatus", () => getClient().getStatus());
  ipcMain.handle("coda:getSongs", (_e, params: Record<string, string | number | boolean>) =>
    getClient().getSongs(params),
  );
  ipcMain.handle("coda:getSong", (_e, id: number) => getClient().getSong(id));
  ipcMain.handle("coda:getLibraryQueue", () => getClient().getLibraryQueue());
  ipcMain.handle(
    "coda:putLibraryQueue",
    async (_e, body: { items: unknown[]; index: number; revision: number }) => {
      try {
        const state = await getClient().putLibraryQueue(
          body as Parameters<CodaClient["putLibraryQueue"]>[0],
        );
        return { ok: true as const, state };
      } catch (e) {
        const err = e as Error & {
          status?: number;
          conflict?: { items: unknown[]; index: number; revision: number };
        };
        if (err.status === 409 && err.conflict) {
          return { ok: false as const, conflict: err.conflict };
        }
        throw e;
      }
    },
  );
  ipcMain.handle("coda:getArtists", (_e, q?: string) => getClient().getArtists(q ?? ""));
  ipcMain.handle(
    "coda:getAlbums",
    (_e, params: { artist_id?: number; q?: string }) => getClient().getAlbums(params),
  );
  ipcMain.handle("coda:notePlay", (_e, songId: number) => getClient().notePlay(songId));
  ipcMain.handle(
    "coda:setRating",
    (_e, songId: number, rating: "dislike" | "like" | "love" | null) =>
      getClient().setRating(songId, rating),
  );
  ipcMain.handle("coda:mediaUrl", (_e, songId: number) => {
    const settings = getSettings();
    return `${settings.baseUrl.replace(/\/$/, "")}/api/media/${songId}`;
  });
  ipcMain.handle("coda:proxyMediaUrl", (_e, songId: number) =>
    `codamp-media://stream?id=${songId}`,
  );
  ipcMain.handle("coda:albumArtUrl", (_e, albumId: number) => getClient().albumArtUrl(albumId));

  ipcMain.handle("ui:showPreferences", () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    win?.webContents.send("ui:open-preferences");
  });

  ipcMain.handle("ui:toast", (_e, message: string) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.webContents.send("ui:toast", message);
    }
  });

  ipcMain.handle("dialog:message", async (_e, opts: { type?: string; message: string }) => {
    await dialog.showMessageBox({
      type: "info",
      message: opts.message,
    });
  });
}