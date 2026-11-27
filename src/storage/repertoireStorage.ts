import type { Repertoire } from "../domain/repertoire";
import type { StorageBackend } from "./backends";
import {
  LoadResult,
  parseRepertoires,
  serializeRepertoires,
} from "./serialization";

export type SaveResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

export interface RepertoireStorage {
  load(): Promise<LoadResult>;
  save(repertoires: readonly Repertoire[]): Promise<SaveResult>;
}

/** Local date and time as AAAA-MM-JJTHHMM (no ":" so it is a valid file name). */
export function formatBackupStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}`
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const SAVE_DISABLED = "La sauvegarde est désactivée pour ne pas écraser le fichier.";

/**
 * Saving is refused until a load has succeeded: after a failed load the app
 * holds an empty list, and saving it would erase the real file.
 */
export function createRepertoireStorage(
  backend: StorageBackend,
  now: () => Date = () => new Date(),
): RepertoireStorage {
  let canSave = false;
  // Loads started while one is running share it (React runs effects twice in
  // development), so the corrupted file is not backed up twice.
  let pendingLoad: Promise<LoadResult> | null = null;

  async function load(): Promise<LoadResult> {
    canSave = false;

    let text: string | null;
    try {
      text = await backend.read();
    } catch (error) {
      return {
        ok: false,
        error: `Impossible de lire les répertoires (${errorMessage(error)}). ${SAVE_DISABLED}`,
      };
    }

    if (text === null) {
      canSave = true;
      return { ok: true, repertoires: [] };
    }

    const result = parseRepertoires(text);
    if (result.ok) {
      canSave = true;
      return result;
    }

    try {
      const backup = await backend.backupCorrupted(formatBackupStamp(now()));
      return {
        ok: false,
        error: `${result.error} Une copie a été mise de côté : ${backup}. ${SAVE_DISABLED}`,
      };
    } catch (error) {
      return {
        ok: false,
        error: `${result.error} La copie de secours a échoué (${errorMessage(error)}). ${SAVE_DISABLED}`,
      };
    }
  }

  return {
    load() {
      pendingLoad ??= load().finally(() => {
        pendingLoad = null;
      });
      return pendingLoad;
    },
    async save(repertoires) {
      if (!canSave) {
        return {
          ok: false,
          error:
            "Sauvegarde bloquée : les répertoires n'ont pas pu être chargés, le fichier existant ne sera pas écrasé.",
        };
      }
      try {
        await backend.write(serializeRepertoires(repertoires));
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: `Impossible d'enregistrer les répertoires (${errorMessage(error)}).`,
        };
      }
    },
  };
}
