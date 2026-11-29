import type { SaveResult } from "./repertoireStorage";

export type SaveStatus =
  | { readonly kind: "idle" }
  | { readonly kind: "saving" }
  | { readonly kind: "saved" }
  | { readonly kind: "error"; readonly message: string };

export interface SaveQueue<T> {
  /** Asks for `value` to be written. Replaces any value still waiting. */
  push(value: T): void;
  /** Resolves once nothing is being written or waiting. */
  idle(): Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Writes one value at a time, without delay. A value pushed while a write is
 * running waits for it; if several are pushed meanwhile, only the last one is
 * written, since it contains all the changes.
 */
export function createSaveQueue<T>(
  save: (value: T) => Promise<SaveResult>,
  onStatus: (status: SaveStatus) => void,
): SaveQueue<T> {
  // Wrapped in an object so that a pushed `undefined` still counts as waiting.
  let waiting: { readonly value: T } | null = null;
  let running: Promise<void> | null = null;

  async function saveSafely(value: T): Promise<SaveResult> {
    try {
      return await save(value);
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }

  async function run(): Promise<void> {
    onStatus({ kind: "saving" });
    let last: SaveResult = { ok: true };
    while (waiting) {
      const { value } = waiting;
      waiting = null;
      last = await saveSafely(value);
    }
    // Only the last write matters: it holds the most recent changes.
    running = null;
    onStatus(last.ok ? { kind: "saved" } : { kind: "error", message: last.error });
  }

  return {
    push(value) {
      waiting = { value };
      running ??= run();
    },
    idle() {
      return running ?? Promise.resolve();
    },
  };
}
