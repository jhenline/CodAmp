import { net, protocol } from "electron";
import type { AppSettings } from "../shared/types";

/** Proxies audio so Basic Auth headers can be attached (HTML audio cannot). */
export function registerMediaProtocol(getSettings: () => AppSettings): void {
  protocol.handle("codamp-media", async (request) => {
    const u = new URL(request.url);
    const songId = u.searchParams.get("id");
    if (!songId) {
      return new Response("Missing id", { status: 400 });
    }
    const settings = getSettings();
    const base = settings.baseUrl.replace(/\/$/, "");
    const target = `${base}/api/media/${songId}`;

    const headers: Record<string, string> = {
      "X-Coda-Profile": settings.profile,
    };
    const range = request.headers.get("Range");
    if (range) headers["Range"] = range;
    if (settings.basicAuthUser) {
      const token = Buffer.from(
        `${settings.basicAuthUser}:${settings.basicAuthPassword}`,
      ).toString("base64");
      headers["Authorization"] = `Basic ${token}`;
    }

    const res = await net.fetch(target, { headers });
    const outHeaders = new Headers();
    for (const name of ["content-type", "content-length", "accept-ranges", "content-range"]) {
      const v = res.headers.get(name);
      if (v) outHeaders.set(name, v);
    }
    return new Response(res.body, { status: res.status, headers: outHeaders });
  });
}

export function trackMediaUrl(songId: number): string {
  return `codamp-media://stream?id=${songId}`;
}