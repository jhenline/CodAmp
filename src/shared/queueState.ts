import type { LibraryQueueConflictDetail, LibraryQueueState, PlayerQueueItem } from "./types";

export interface QueueSyncState {
  items: PlayerQueueItem[];
  index: number;
  revision: number;
}

export function queueStateFromServer(state: LibraryQueueState): QueueSyncState {
  return {
    items: state.items ?? [],
    index: state.index ?? 0,
    revision: state.revision ?? 0,
  };
}

export function applyServerConflict(conflict: LibraryQueueConflictDetail): QueueSyncState {
  return {
    items: conflict.items ?? [],
    index: conflict.index ?? 0,
    revision: conflict.revision ?? 0,
  };
}