import { describe, expect, it } from "vitest";
import { createRepertoire } from "../domain/repertoire";
import { createBrowserBackend, StorageBackend } from "./backends";
import {
  createRepertoireStorage,
  formatBackupStamp,
} from "./repertoireStorage";

const KEY = "opening-trainer.repertoires";
const NOW = new Date(2026, 10, 27, 9, 5);

/** Minimal in-memory implementation of the browser Storage interface. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

function storageOn(storage: Storage) {
  return createRepertoireStorage(createBrowserBackend(storage), () => NOW);
}

const repertoire = createRepertoire("id-1", "Test", "white");

describe("formatBackupStamp", () => {
  it("formats the local date and time without colons", () => {
    expect(formatBackupStamp(NOW)).toBe("2026-11-27T0905");
  });
});

describe("createRepertoireStorage", () => {
  it("loads an empty list when nothing was saved yet", async () => {
    const result = await storageOn(memoryStorage()).load();
    expect(result).toEqual({ ok: true, repertoires: [] });
  });

  it("loads what was saved", async () => {
    const storage = memoryStorage();
    const first = storageOn(storage);
    await first.load();
    expect(await first.save([repertoire])).toEqual({ ok: true });

    const result = await storageOn(storage).load();
    expect(result).toEqual({ ok: true, repertoires: [repertoire] });
  });

  it("refuses to save before any load", async () => {
    const storage = memoryStorage();
    const result = await storageOn(storage).save([repertoire]);
    expect(result.ok).toBe(false);
    expect(storage.getItem(KEY)).toBeNull();
  });

  it("backs up a corrupted file under a dated name", async () => {
    const storage = memoryStorage({ [KEY]: "{ broken" });
    const result = await storageOn(storage).load();

    const backupKey = `${KEY}.corrupted-2026-11-27T0905`;
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain(backupKey);
    expect(storage.getItem(backupKey)).toBe("{ broken");
    expect(storage.getItem(KEY)).toBeNull();
  });

  it("blocks saving after a corrupted file", async () => {
    const storage = memoryStorage({ [KEY]: "{ broken" });
    const repertoireStorage = storageOn(storage);
    await repertoireStorage.load();

    const result = await repertoireStorage.save([]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/bloquée/);
    expect(storage.getItem(KEY)).toBeNull();
  });

  it("blocks saving after a read error, and keeps the file", async () => {
    const written: string[] = [];
    const backend: StorageBackend = {
      read: () => Promise.reject(new Error("disk unavailable")),
      write: async (text) => {
        written.push(text);
      },
      backupCorrupted: () => Promise.reject(new Error("not expected")),
    };
    const repertoireStorage = createRepertoireStorage(backend);

    const loaded = await repertoireStorage.load();
    expect(loaded.ok).toBe(false);
    expect(!loaded.ok && loaded.error).toContain("disk unavailable");

    expect((await repertoireStorage.save([])).ok).toBe(false);
    expect(written).toEqual([]);
  });

  it("allows saving again once a load succeeds", async () => {
    let failing = true;
    const backend: StorageBackend = {
      read: () =>
        failing ? Promise.reject(new Error("busy")) : Promise.resolve(null),
      write: async () => {},
      backupCorrupted: async () => "",
    };
    const repertoireStorage = createRepertoireStorage(backend);

    await repertoireStorage.load();
    expect((await repertoireStorage.save([])).ok).toBe(false);

    failing = false;
    await repertoireStorage.load();
    expect((await repertoireStorage.save([])).ok).toBe(true);
  });

  it("still blocks saving when the backup itself fails", async () => {
    const backend: StorageBackend = {
      read: async () => "not json",
      write: async () => {},
      backupCorrupted: () => Promise.reject(new Error("access denied")),
    };
    const repertoireStorage = createRepertoireStorage(backend);

    const loaded = await repertoireStorage.load();
    expect(!loaded.ok && loaded.error).toContain("access denied");
    expect((await repertoireStorage.save([])).ok).toBe(false);
  });

  it("reports a write error without throwing", async () => {
    const backend: StorageBackend = {
      read: async () => null,
      write: () => Promise.reject(new Error("disk full")),
      backupCorrupted: async () => "",
    };
    const repertoireStorage = createRepertoireStorage(backend);
    await repertoireStorage.load();

    const result = await repertoireStorage.save([repertoire]);
    expect(result).toEqual({
      ok: false,
      error: expect.stringContaining("disk full"),
    });
  });

  it("shares a load already running, so a corrupted file is backed up once", async () => {
    let backups = 0;
    const backend: StorageBackend = {
      read: async () => "not json",
      write: async () => {},
      backupCorrupted: async () => {
        backups += 1;
        return "copy";
      },
    };
    const repertoireStorage = createRepertoireStorage(backend);

    await Promise.all([repertoireStorage.load(), repertoireStorage.load()]);
    expect(backups).toBe(1);
  });
});
