import type { PlayerQueueItem, Song, SongRating } from "./types";

export function songRating(song: Song): SongRating | undefined {
  const r = song.rating;
  if (r === "dislike" || r === "like" || r === "love") return r;
  return undefined;
}

export function queueItemFromSong(song: Song): PlayerQueueItem {
  const item: PlayerQueueItem = {
    id: song.id,
    artist: song.artist || "",
    title: song.title || "",
    album: song.album || "",
    year: song.year ?? null,
    album_id: song.album_id ?? null,
    cover: song.cover ?? null,
    duration_secs: song.duration_secs ?? null,
  };
  const rating = songRating(song);
  if (rating) item.rating = rating;
  return item;
}