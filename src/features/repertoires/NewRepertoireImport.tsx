import { useState } from "react";
import { importPgn, PgnImportResult } from "../../domain/pgnImport";
import {
  createRepertoire,
  Repertoire,
  RepertoireColor,
} from "../../domain/repertoire";
import PgnImportPanel from "../pgn/PgnImportPanel";
import { COLOR_LABELS, COLORS } from "./colorLabels";

interface NewRepertoireImportProps {
  /** Returns the repertoire as added, or null if it was refused. */
  onInsert: (repertoire: Repertoire) => Repertoire | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}

/** Imports a PGN into a new repertoire, with the chosen name and color. */
function NewRepertoireImport({
  onInsert,
  onOpen,
  onClose,
}: NewRepertoireImportProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<RepertoireColor>("white");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const trimmed = name.trim();

  function handleImport(text: string): PgnImportResult {
    const result = importPgn(createRepertoire("", trimmed, color), text);
    if (!result.ok) return result;

    const added = onInsert(result.repertoire);
    // Nothing was added: this must not be reported as a success.
    if (!added) return { ok: false, error: "Impossible de créer le répertoire." };

    setCreatedId(added.id);
    return { ...result, repertoire: added };
  }

  return (
    <PgnImportPanel
      title="Importer un PGN dans un nouveau répertoire"
      canImport={trimmed !== ""}
      onImport={handleImport}
      onOpen={createdId === null ? undefined : () => onOpen(createdId)}
      onClose={onClose}
    >
      <div className="pgn-panel__fields">
        <input
          type="text"
          aria-label="Nom du nouveau répertoire"
          placeholder="Nom du répertoire (obligatoire)"
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {COLORS.map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="import-color"
              value={value}
              checked={color === value}
              onChange={() => setColor(value)}
            />
            {COLOR_LABELS[value]}
          </label>
        ))}
      </div>
    </PgnImportPanel>
  );
}

export default NewRepertoireImport;
