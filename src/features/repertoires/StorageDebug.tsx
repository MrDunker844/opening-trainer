import { useEffect, useState } from "react";
import {
  addMove,
  createRepertoire,
  MovePath,
  Repertoire,
} from "../../domain/repertoire";
import { loadRepertoires, saveRepertoires } from "../../storage";

// TEMPORARY (J1): checks that saving and loading work. Remove in J2.

type Status =
  | { kind: "loading" }
  | { kind: "ready"; repertoires: Repertoire[] }
  | { kind: "error"; message: string };

const TEST_MOVES: [path: MovePath, from: string, to: string][] = [
  [[], "e2", "e4"],
  [["e4"], "e7", "e5"],
  [["e4", "e5"], "g1", "f3"],
  [["e4"], "c7", "c5"],
];

/** 1.e4 e5 2.Nf3, with 1...c5 as a variation. */
function buildTestRepertoire(): Repertoire {
  const name = `Test ${new Date().toLocaleTimeString("fr-FR")}`;
  return TEST_MOVES.reduce(
    (repertoire, [path, from, to]) =>
      addMove(repertoire, path, from, to)?.repertoire ?? repertoire,
    createRepertoire(crypto.randomUUID(), name, "white"),
  );
}

function countLabel(count: number): string {
  return count <= 1
    ? `${count} répertoire chargé`
    : `${count} répertoires chargés`;
}

export default function StorageDebug() {
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadRepertoires().then((result) => {
      if (cancelled) return;
      setStatus(
        result.ok
          ? { kind: "ready", repertoires: result.repertoires }
          : { kind: "error", message: result.error },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave() {
    // After a failed load, this shows the save being refused.
    const current = status.kind === "ready" ? status.repertoires : [];
    const next = [...current, buildTestRepertoire()];
    const result = await saveRepertoires(next);
    if (result.ok) {
      setStatus({ kind: "ready", repertoires: next });
      setSaveError(null);
    } else {
      setSaveError(result.error);
    }
  }

  return (
    <section aria-label="Test du stockage (provisoire)">
      {status.kind === "loading" && <p>Chargement des répertoires…</p>}
      {status.kind === "ready" && <p>{countLabel(status.repertoires.length)}</p>}
      {status.kind === "error" && <p role="alert">{status.message}</p>}
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={status.kind === "loading"}
      >
        Sauvegarder un répertoire de test
      </button>
      {saveError && <p role="alert">{saveError}</p>}
    </section>
  );
}
