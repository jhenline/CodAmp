import { app, BrowserWindow, Menu, protocol } from "electron";
import path from "node:path";
import { CodaClient } from "../coda/client";
import { registerIpc } from "./ipc";
import { registerMediaProtocol } from "./mediaProtocol";
import { loadSettings, saveSettings } from "./settingsStore";
import type { AppSettings } from "../shared/types";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "codamp-media",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

let settings: AppSettings = loadSettings();
let client = new CodaClient(settings);

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 900,
    height: 700,
    title: "CodAmp",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"), // compiled beside main.ts
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  const rendererIndex = path.join(__dirname, "../../renderer/index.html");
  void win.loadFile(rendererIndex);

  if (process.env.CODAMP_DEVTOOLS === "1") {
    win.webContents.openDevTools({ mode: "detach" });
  }

  return win;
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        {
          label: "Preferences…",
          accelerator: "CmdOrCtrl+,",
          click: () => {
            const w = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
            w?.webContents.send("ui:open-preferences");
          },
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Library",
      submenu: [
        {
          label: "Browse Library…",
          accelerator: "CmdOrCtrl+L",
          click: () => {
            const w = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
            w?.webContents.send("ui:open-library");
          },
        },
      ],
    },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  registerMediaProtocol(() => settings);
  registerIpc(
    () => client,
    () => settings,
    (next) => {
      settings = next;
      client.updateSettings(next);
    },
  );
  buildMenu();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Persist on quit
app.on("before-quit", () => {
  saveSettings(settings);
});