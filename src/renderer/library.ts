import { queueItemFromSong } from "../shared/queueItem";
import type { Song } from "../shared/types";

export interface LibraryEnqueueHandlers {
  enqueueSongs(songs: Song[]): Promise<void>;
}

export function initLibrary(handlers: LibraryEnqueueHandlers): void {
  const dialog = document.getElementById("library-dialog") as HTMLDialogElement;
  const artistsEl = document.getElementById("library-artists") as HTMLUListElement;
  const albumsEl = document.getElementById("library-albums") as HTMLUListElement;
  const tracksEl = document.getElementById("library-tracks") as HTMLUListElement;
  const searchEl = document.getElementById("library-search") as HTMLInputElement;
  const closeBtn = document.getElementById("library-close") as HTMLButtonElement;

  let selectedArtistId: number | null = null;
  let selectedAlbumId: number | null = null;

  closeBtn.addEventListener("click", () => dialog.close());
  window.codamp.onOpenLibrary(() => void open());

  searchEl.addEventListener("input", () => {
    void loadArtists(searchEl.value.trim());
  });

  async function open(): Promise<void> {
    selectedArtistId = null;
    selectedAlbumId = null;
    albumsEl.replaceChildren();
    tracksEl.replaceChildren();
    await loadArtists("");
    dialog.showModal();
  }

  async function loadArtists(q: string): Promise<void> {
    const artists = await window.codamp.coda.getArtists(q);
    artistsEl.replaceChildren();
    for (const a of artists) {
      const li = document.createElement("li");
      li.textContent = a.name;
      li.addEventListener("click", () => {
        selectedArtistId = a.id;
        selectedAlbumId = null;
        tracksEl.replaceChildren();
        void loadAlbums(a.id);
      });
      artistsEl.appendChild(li);
    }
  }

  async function loadAlbums(artistId: number): Promise<void> {
    const albums = await window.codamp.coda.getAlbums({ artist_id: artistId });
    albumsEl.replaceChildren();
    for (const al of albums) {
      const li = document.createElement("li");
      li.textContent = al.year ? `${al.title} (${al.year})` : al.title;
      li.addEventListener("click", () => {
        selectedAlbumId = al.id;
        void loadTracks({ album_id: al.id });
      });
      albumsEl.appendChild(li);
    }
  }

  async function loadTracks(params: Record<string, string | number>): Promise<void> {
    const songs = await window.codamp.coda.getSongs({ ...params, full: true });
    tracksEl.replaceChildren();
    for (const song of songs) {
      const li = document.createElement("li");
      li.className = "track-row";
      if (song.album_id) {
        const img = document.createElement("img");
        img.alt = "";
        void window.codamp.coda.albumArtUrl(song.album_id).then((url) => {
          img.src = url;
        });
        li.appendChild(img);
      }
      const text = document.createElement("span");
      text.textContent = `${song.artist ?? "?"} — ${song.title ?? "?"}`;
      li.appendChild(text);
      li.addEventListener("dblclick", () => {
        void handlers.enqueueSongs([song]);
      });
      li.title = "Double-click to enqueue";
      tracksEl.appendChild(li);
    }
  }

}