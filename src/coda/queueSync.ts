import type { LibraryQueueConflictDetail } from "../shared/types";
import {
  applyServerConflict,
  queueStateFromServer,
  type QueueSyncState,
} from "../shared/queueState";
import { CodaClient } from "./client";

export type { QueueSyncState } from "../shared/queueState";
export { applyServerConflict, queueStateFromServer };

export async function pushQueueToServer(
  client: CodaClient,
  local: QueueSyncState,
): Promise<{ ok: true; state: QueueSyncState } | { ok: false; conflict: LibraryQueueConflictDetail }> {
  try {
    const next = await client.putLibraryQueue({
      items: local.items,
      index: local.index,
      revision: local.revision,
    });
    return { ok: true, state: queueStateFromServer(next) };
  } catch (e) {
    const err = e as Error & { status?: number; conflict?: LibraryQueueConflictDetail };
    if (err.status === 409 && err.conflict) {
      return { ok: false, conflict: err.conflict };
    }
    throw e;
  }
}
