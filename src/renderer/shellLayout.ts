import type Webamp from "webamp";

const WINDOW_SELECTOR =
  "#main-window, #equalizer-window, #playlist-window, #playlist-window-shade, .gen-window";

const MIN_W = 200;
const MIN_H = 116;

/** Extra space so Webamp never thinks the cluster is clipped (it resets playlist size). */
const SHELL_PAD = { width: 20, height: 56 };

type WebampWithStateHook = Webamp & {
  __onStateChange(cb: () => void): () => void;
};

function measureWebampCluster(host: HTMLElement): { width: number; height: number } | null {
  const hostRect = host.getBoundingClientRect();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of host.querySelectorAll<HTMLElement>(WINDOW_SELECTOR)) {
    if (el.offsetWidth <= 0 || el.offsetHeight <= 0) continue;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    minX = Math.min(minX, r.left - hostRect.left);
    minY = Math.min(minY, r.top - hostRect.top);
    maxX = Math.max(maxX, r.right - hostRect.left);
    maxY = Math.max(maxY, r.bottom - hostRect.top);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  return {
    width: Math.max(MIN_W, Math.ceil(maxX - minX)),
    height: Math.max(MIN_H, Math.ceil(maxY - minY)),
  };
}

function measureOpenDialog(): { width: number; height: number } | null {
  const open = document.querySelector("dialog[open]") as HTMLDialogElement | null;
  if (!open) return null;
  const r = open.getBoundingClientRect();
  const pad = 40;
  return {
    width: Math.ceil(r.width + pad),
    height: Math.ceil(r.height + pad),
  };
}

/**
 * Resize the frameless Electron window to match Webamp (or an open settings/library dialog).
 */
function paddedSize(size: { width: number; height: number }): { width: number; height: number } {
  return {
    width: size.width + SHELL_PAD.width,
    height: size.height + SHELL_PAD.height,
  };
}

export function attachShellLayoutSync(webamp: Webamp, host: HTMLElement): () => void {
  const sync = () => {
    const dialogSize = measureOpenDialog();
    const webampSize = measureWebampCluster(host);
    const raw = dialogSize ?? webampSize;
    if (raw) void window.codamp.shell.setContentSize(paddedSize(raw));
  };

  const webampHooked = webamp as WebampWithStateHook;
  const unsubState = webampHooked.__onStateChange(sync);

  const onResizeGestureEnd = () => sync();
  host.addEventListener("mouseup", onResizeGestureEnd);
  host.addEventListener("touchend", onResizeGestureEnd);

  const dialogObserver = new MutationObserver(sync);
  for (const id of ["prefs-dialog", "library-dialog"]) {
    const el = document.getElementById(id);
    if (el) dialogObserver.observe(el, { attributes: true, attributeFilter: ["open"] });
  }

  sync();
  const t1 = window.setTimeout(sync, 50);
  const t2 = window.setTimeout(sync, 300);

  return () => {
    clearTimeout(t1);
    clearTimeout(t2);
    unsubState();
    host.removeEventListener("mouseup", onResizeGestureEnd);
    host.removeEventListener("touchend", onResizeGestureEnd);
    dialogObserver.disconnect();
  };
}