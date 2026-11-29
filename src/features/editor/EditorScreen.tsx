import { useRef, useState } from "react";
import { importPgn, PgnImportResult } from "../../domain/pgnImport";
import type { Repertoire } from "../../domain/repertoire";
import PgnExportPanel from "../pgn/PgnExportPanel";
import PgnImportPanel from "../pgn/PgnImportPanel";
import { COLOR_LABELS } from "../repertoires/colorLabels";
import BoardEditor from "./BoardEditor";

interface EditorScreenProps {
  repertoire: Repertoire;
  readOnly: boolean;
  onChange: (repertoire: Repertoire) => void;
  onBack: () => void;
  onTrain: () => void;
}

type Panel = "import" | "export";

function EditorScreen({
  repertoire,
  readOnly,
  onChange,
  onBack,
  onTrain,
}: EditorScreenProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const exportButton = useRef<HTMLButtonElement>(null);
  const hasMoves = repertoire.root.children.length > 0;

  function toggle(next: Panel) {
    setPanel((current) => (current === next ? null : next));
  }

  function closePanel() {
    // The focus was in the panel, which disappears: back to its button.
    const button = panel === "import" ? importButton : exportButton;
    button.current?.focus();
    setPanel(null);
  }

  /** Merges the PGN into the open repertoire. */
  function handleImport(text: string): PgnImportResult {
    const result = importPgn(repertoire, text);
    // Same object returned when the PGN adds nothing: nothing to save.
    if (result.ok && result.repertoire !== repertoire) {
      onChange(result.repertoire);
    }
    return result;
  }

  const sidePanel =
    panel === "import" && !readOnly ? (
      <PgnImportPanel
        title="Importer un PGN dans ce répertoire"
        onImport={handleImport}
        onClose={closePanel}
      />
    ) : panel === "export" && hasMoves ? (
      <PgnExportPanel repertoire={repertoire} onClose={closePanel} />
    ) : null;

  return (
    <section className="editor-screen" aria-labelledby="editor-title">
      <div className="editor-screen__header">
        <button type="button" onClick={onBack}>
          ← Répertoires
        </button>
        <h2 id="editor-title" title={repertoire.name}>
          {repertoire.name}
        </h2>
        <p>Répertoire {COLOR_LABELS[repertoire.color]}</p>
        <div className="editor-screen__tools">
          <button
            type="button"
            disabled={!hasMoves}
            title={hasMoves ? undefined : "Ajoute d'abord des coups"}
            onClick={onTrain}
          >
            S'entraîner
          </button>
          <button
            ref={importButton}
            type="button"
            aria-expanded={panel === "import"}
            disabled={readOnly}
            onClick={() => toggle("import")}
          >
            Importer un PGN
          </button>
          <button
            ref={exportButton}
            type="button"
            aria-expanded={panel === "export"}
            disabled={!hasMoves}
            onClick={() => toggle("export")}
          >
            Exporter en PGN
          </button>
        </div>
      </div>
      <BoardEditor
        repertoire={repertoire}
        readOnly={readOnly}
        onChange={onChange}
        sidePanel={sidePanel}
      />
    </section>
  );
}

export default EditorScreen;
