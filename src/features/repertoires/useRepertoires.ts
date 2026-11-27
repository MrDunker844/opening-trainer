import { useCallback, useEffect, useRef, useState } from "react";
import {
  createRepertoire,
  Repertoire,
  RepertoireColor,
} from "../../domain/repertoire";
import {
  createSaveQueue,
  loadRepertoires,
  saveRepertoires,
  SaveStatus,
} from "../../storage";

export type LoadState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready" }
  | { readonly kind: "failed"; readonly message: string };

export interface RepertoiresState {
  readonly repertoires: readonly Repertoire[];
  readonly load: LoadState;
  /** True until a load succeeds: nothing may be changed, nothing is saved. */
  readonly readOnly: boolean;
  readonly saveStatus: SaveStatus;
  /** Returns the new repertoire, or null if read-only or the name is empty. */
  create(name: string, color: RepertoireColor): Repertoire | null;
  /** Replaces the repertoire that has the same id. */
  update(repertoire: Repertoire): void;
  remove(id: string): void;
}

/**
 * Loads the repertoires once, then saves the whole list after every change.
 * Called once, in App: the screens receive what they need through props.
 */
export function useRepertoires(): RepertoiresState {
  const [repertoires, setRepertoires] = useState<readonly Repertoire[]>([]);
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: "idle" });
  const [queue] = useState(() => createSaveQueue(saveRepertoires, setSaveStatus));
  // The list as it came from the file: it does not need to be saved again.
  const loaded = useRef<readonly Repertoire[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadRepertoires().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        loaded.current = result.repertoires;
        setRepertoires(result.repertoires);
        setLoad({ kind: "ready" });
      } else {
        setLoad({ kind: "failed", message: result.error });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Every new version of the list is saved, except the one just loaded.
  useEffect(() => {
    if (load.kind !== "ready" || repertoires === loaded.current) return;
    queue.push(repertoires);
  }, [load, repertoires, queue]);

  const readOnly = load.kind !== "ready";

  const create = useCallback(
    (name: string, color: RepertoireColor) => {
      const trimmed = name.trim();
      if (readOnly || trimmed === "") return null;
      // The id is generated here, outside the pure domain functions.
      const repertoire = createRepertoire(crypto.randomUUID(), trimmed, color);
      setRepertoires((list) => [...list, repertoire]);
      return repertoire;
    },
    [readOnly],
  );

  const update = useCallback(
    (repertoire: Repertoire) => {
      if (readOnly) return;
      setRepertoires((list) =>
        list.map((current) => (current.id === repertoire.id ? repertoire : current)),
      );
    },
    [readOnly],
  );

  const remove = useCallback(
    (id: string) => {
      if (readOnly) return;
      setRepertoires((list) => list.filter((current) => current.id !== id));
    },
    [readOnly],
  );

  return { repertoires, load, readOnly, saveStatus, create, update, remove };
}
