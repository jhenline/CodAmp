export type CodaProfileId = string;

export type SongRating = "dislike" | "like" | "love";

export interface Song {
  id: number;
  artist?: string;
  title?: string;
  album?: string;
  year?: number | null;
  album_id?: number | null;
  cover?: string | null;
  duration_secs?: number | null;
  rating?: SongRating | null;
  bitrate_kbps?: number | null;
  format?: string | null;
}

export interface PlayerQueueItem {
  id: number;
  artist: string;
  title: string;
  album: string;
  year: number | null;
  album_id: number | null;
  cover: string | null;
  duration_secs: number | null;
  rating?: SongRating;
}

export interface LibraryQueueState {
  items: PlayerQueueItem[];
  index: number;
  revision: number;
  updated_at?: string;
}

export interface LibraryQueueConflictDetail {
  items: PlayerQueueItem[];
  index: number;
  revision: number;
}

export interface CodaProfile {
  id: string;
  label?: string;
  name?: string;
}

export interface AppSettings {
  baseUrl: string;
  profile: CodaProfileId;
  basicAuthUser: string;
  basicAuthPassword: string;
  skipDisliked: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: "http://192.168.1.128:8765",
  profile: "jeff",
  basicAuthUser: "",
  basicAuthPassword: "",
  skipDisliked: true,
};

export interface CodaApiError {
  status: number;
  message: string;
  detail?: unknown;
}