import type { AppSettings, LibraryQueueState, Song, CodaProfile } from "../shared/types";
import type { LibraryQueueConflictDetail } from "../shared/types";
import type { PlayerQueueItem } from "../shared/types";

export class CodaClient {
  constructor(private settings: AppSettings) {}

  updateSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  private headers(json = true): Record<string, string> {
    const h: Record<string, string> = {
      "X-Coda-Profile": this.settings.profile,
    };
    if (json) h["Accept"] = "application/json";
    const { basicAuthUser, basicAuthPassword } = this.settings;
    if (basicAuthUser) {
      const token = Buffer.from(`${basicAuthUser}:${basicAuthPassword}`).toString("base64");
      h["Authorization"] = `Basic ${token}`;
    }
    return h;
  }

  private url(path: string): string {
    const base = this.settings.baseUrl.replace(/\/$/, "");
    return `${base}${path.startsWith("/") ? path : `/${path}`}`;
  }

  private async request<T>(
    path: string,
    init: RequestInit & { parseJson?: boolean } = {},
  ): Promise<T> {
    const { parseJson = true, ...fetchInit } = init;
    const res = await fetch(this.url(path), {
      ...fetchInit,
      headers: {
        ...this.headers(fetchInit.method !== "GET" || path.includes("/api/")),
        ...(fetchInit.headers as Record<string, string> | undefined),
      },
    });
    if (!res.ok) {
      let detail: unknown;
      try {
        detail = await res.json();
      } catch {
        detail = await res.text();
      }
      const err = new Error(`Coda API ${res.status}: ${path}`) as Error & {
        status: number;
        detail: unknown;
      };
      err.status = res.status;
      err.detail = detail;
      throw err;
    }
    if (!parseJson || res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async getStatus(): Promise<unknown> {
    return this.request("/api/status");
  }

  async getProfiles(): Promise<CodaProfile[]> {
    const data = await this.request<CodaProfile[] | { profiles: CodaProfile[] }>(
      "/api/profiles",
    );
    if (Array.isArray(data)) return data;
    return data.profiles ?? [];
  }

  async getSongs(params: Record<string, string | number | boolean | undefined> = {}): Promise<Song[]> {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") q.set(k, String(v));
    }
    const suffix = q.toString() ? `?${q}` : "";
    const data = await this.request<Song[] | { songs: Song[] }>(`/api/songs${suffix}`);
    if (Array.isArray(data)) return data;
    return data.songs ?? [];
  }

  async getSong(id: number): Promise<Song> {
    return this.request(`/api/songs/${id}`);
  }

  async getLibraryQueue(): Promise<LibraryQueueState> {
    return this.request("/api/player/library-queue");
  }

  async putLibraryQueue(body: {
    items: PlayerQueueItem[];
    index: number;
    revision: number;
  }): Promise<LibraryQueueState> {
    try {
      return await this.request("/api/player/library-queue", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e) {
      const err = e as Error & { status?: number; detail?: { detail?: LibraryQueueConflictDetail } };
      if (err.status === 409 && err.detail) {
        const raw = err.detail as
          | LibraryQueueConflictDetail
          | { detail?: LibraryQueueConflictDetail };
        const conflict: LibraryQueueConflictDetail =
          "items" in raw && Array.isArray((raw as LibraryQueueConflictDetail).items)
            ? (raw as LibraryQueueConflictDetail)
            : ((raw as { detail?: LibraryQueueConflictDetail }).detail ??
              ({} as LibraryQueueConflictDetail));
        const conflictErr = new Error("Queue revision conflict") as Error & {
          status: 409;
          conflict: LibraryQueueConflictDetail;
        };
        conflictErr.status = 409;
        conflictErr.conflict = conflict;
        throw conflictErr;
      }
      throw e;
    }
  }

  async getArtists(q = ""): Promise<{ id: number; name: string }[]> {
    const suffix = q ? `?q=${encodeURIComponent(q)}` : "";
    const data = await this.request<
      { id: number; name: string }[] | { artists: { id: number; name: string }[] }
    >(`/api/library/artists${suffix}`);
    if (Array.isArray(data)) return data;
    return data.artists ?? [];
  }

  async getAlbums(params: { artist_id?: number; q?: string } = {}): Promise<
    { id: number; title: string; artist?: string; year?: number }[]
  > {
    const q = new URLSearchParams();
    if (params.artist_id != null) q.set("artist_id", String(params.artist_id));
    if (params.q) q.set("q", params.q);
    const suffix = q.toString() ? `?${q}` : "";
    const data = await this.request<
      | { id: number; title: string; artist?: string; year?: number }[]
      | { albums: { id: number; title: string; artist?: string; year?: number }[] }
    >(`/api/library/albums${suffix}`);
    if (Array.isArray(data)) return data;
    return data.albums ?? [];
  }

  mediaUrl(songId: number): string {
    return this.url(`/api/media/${songId}`);
  }

  albumArtUrl(albumId: number): string {
    return this.url(`/api/art/albums/${albumId}`);
  }

  async notePlay(songId: number): Promise<void> {
    await this.request("/api/plays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song_id: songId }),
    });
  }

  async setRating(songId: number, rating: "dislike" | "like" | "love" | null): Promise<void> {
    await this.request(`/api/songs/${songId}/rating`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
  }
}