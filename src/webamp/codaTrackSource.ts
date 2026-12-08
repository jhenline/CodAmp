import type { PlayerQueueItem, Song } from "../shared/types";
import { queueItemFromSong } from "../shared/queueItem";

export const CODA_SONG_ID_KEY = "codaSongId";

export interface WebampTrackDescriptor {
  url: string;
  duration?: number;
  metaData: { artist: string; title: string; album?: string };
  defaultName?: string;
  codaSongId: number;
}

export async function songToWebampTrack(
  song: Song,
  mediaUrlFor: (songId: number) => Promise<string>,
): Promise<WebampTrackDescriptor> {
  const url = await mediaUrlFor(song.id);
  return {
    url,
    duration: song.duration_secs ?? undefined,
    metaData: {
      artist: song.artist || "Unknown Artist",
      title: song.title || "Unknown Title",
      album: song.album,
    },
    defaultName: `${song.artist || "?"} - ${song.title || "?"}`,
    codaSongId: song.id,
  };
}

export async function queueItemToWebampTrack(
  item: PlayerQueueItem,
  mediaUrlFor: (songId: number) => Promise<string>,
): Promise<WebampTrackDescriptor> {
  return songToWebampTrack(
    {
      id: item.id,
      artist: item.artist,
      title: item.title,
      album: item.album,
      year: item.year,
      album_id: item.album_id,
      cover: item.cover,
      duration_secs: item.duration_secs,
      rating: item.rating,
    },
    mediaUrlFor,
  );
}

export function webampTracksToQueueItems(
  tracks: { codaSongId?: number; metaData?: { artist?: string; title?: string; album?: string } }[],
  prior?: PlayerQueueItem[],
): PlayerQueueItem[] {
  const byId = new Map((prior ?? []).map((i) => [i.id, i]));
  return tracks
    .map((t) => {
      const id = t.codaSongId;
      if (id == null) return null;
      const existing = byId.get(id);
      if (existing) return existing;
      return queueItemFromSong({
        id,
        artist: t.metaData?.artist,
        title: t.metaData?.title,
        album: t.metaData?.album,
      });
    })
    .filter((x): x is PlayerQueueItem => x != null);
}