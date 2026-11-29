// The only module the rest of the app imports for saving: nothing else talks to Tauri.
export { savePgnFile } from "./pgnFile";
export type { SaveFileResult } from "./pgnFile";
import { isTauri } from "@tauri-apps/api/core";
import type { Repertoire } from "../domain/repertoire";
import { createBrowserBackend, createTauriBackend } from "./backends";
import {
  createRepertoireStorage,
  RepertoireStorage,
  SaveResult,
} from "./repertoireStorage";
import type { LoadResult } from "./serialization";

export type { LoadResult, SaveResult };
export { createSaveQueue } from "./saveQueue";
export type { SaveQueue, SaveStatus } from "./saveQueue";

let storage: RepertoireStorage | null = null;

/** Created on first use, with the backend matching where the app runs. */
function getStorage(): RepertoireStorage {
  storage ??= createRepertoireStorage(
    isTauri() ? createTauriBackend() : createBrowserBackend(window.localStorage),
  );
  return storage;
}

export function loadRepertoires(): Promise<LoadResult> {
  return getStorage().load();
}

export function saveRepertoires(
  repertoires: readonly Repertoire[],
): Promise<SaveResult> {
  return getStorage().save(repertoires);
}
