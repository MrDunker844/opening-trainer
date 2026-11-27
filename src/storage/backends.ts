import { appDataDir, join } from "@tauri-apps/api/path";
import {
  BaseDirectory,
  exists,
  mkdir,
  readTextFile,
  rename,
  writeTextFile,
} from "@tauri-apps/plugin-fs";

/** Where the saved text lives. Backends only move text, they do not parse it. */
export interface StorageBackend {
  /** Returns the saved text, or null when nothing has been saved yet. */
  read(): Promise<string | null>;
  /** Replaces the saved text. */
  write(text: string): Promise<void>;
  /**
   * Moves the saved text aside under a name containing `stamp`, so that the
   * next save starts fresh without erasing it. Returns where it was moved.
   */
  backupCorrupted(stamp: string): Promise<string>;
}

const FILE_NAME = "repertoires.json";
const TEMP_NAME = `${FILE_NAME}.tmp`;
const IN_APP_DATA = { baseDir: BaseDirectory.AppData };
const APP_DATA_TO_APP_DATA = {
  oldPathBaseDir: BaseDirectory.AppData,
  newPathBaseDir: BaseDirectory.AppData,
};

/** JSON file in the app data folder (%APPDATA%\dev.openingtrainer.desktop). */
export function createTauriBackend(): StorageBackend {
  return {
    async read() {
      if (!(await exists(FILE_NAME, IN_APP_DATA))) return null;
      return readTextFile(FILE_NAME, IN_APP_DATA);
    },
    async write(text) {
      // The folder does not exist before the first save.
      await mkdir(await appDataDir(), { recursive: true });
      // Write a temporary file, then replace the real one in a single step:
      // a crash during the write cannot leave a half-written repertoires.json.
      await writeTextFile(TEMP_NAME, text, IN_APP_DATA);
      await rename(TEMP_NAME, FILE_NAME, APP_DATA_TO_APP_DATA);
    },
    async backupCorrupted(stamp) {
      const backupName = `repertoires.corrupted-${stamp}.json`;
      await rename(FILE_NAME, backupName, APP_DATA_TO_APP_DATA);
      return join(await appDataDir(), backupName);
    },
  };
}

const BROWSER_KEY = "opening-trainer.repertoires";

/** Fallback for `npm run dev` in a browser, where Tauri is not available. */
export function createBrowserBackend(storage: Storage): StorageBackend {
  return {
    async read() {
      return storage.getItem(BROWSER_KEY);
    },
    async write(text) {
      storage.setItem(BROWSER_KEY, text);
    },
    async backupCorrupted(stamp) {
      const backupKey = `${BROWSER_KEY}.corrupted-${stamp}`;
      const text = storage.getItem(BROWSER_KEY);
      if (text !== null) storage.setItem(backupKey, text);
      storage.removeItem(BROWSER_KEY);
      return `localStorage, clé « ${backupKey} »`;
    },
  };
}
