import { KeyboardEvent, useState } from "react";
import { exportPgn, pgnFileName } from "../../domain/pgnExport";
import type { Repertoire } from "../../domain/repertoire";
import { savePgnFile } from "../../storage";
import "./pgn.css";

interface PgnExportPanelProps {
  repertoire: Repertoire;
  onClose: () => void;
}

/** Outcome of the last action, with the PGN it was about. */
interface Feedback {
  readonly pgn: string;
  readonly message: string;
  readonly failed: boolean;
}

/** The repertoire as PGN, to copy or to save to a file. */
function PgnExportPanel({ repertoire, onClose }: PgnExportPanelProps) {
  const pgn = exportPgn(repertoire);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [saving, setSaving] = useState(false);
  // A message about an earlier version of the PGN would be misleading.
  const shown = feedback?.pgn === pgn ? feedback : null;

  function report(message: string, failed = false) {
    setFeedback({ pgn, message, failed });
  }

  async function handleCopy() {
    setFeedback(null);
    try {
      await navigator.clipboard.writeText(pgn);
      report("PGN copié.");
    } catch {
      report(
        "La copie a échoué : sélectionne le texte et copie-le avec Ctrl+C.",
        true,
      );
    }
  }

  async function handleSave() {
    setFeedback(null);
    // One "save as" dialog at a time.
    setSaving(true);
    const result = await savePgnFile(pgnFileName(repertoire.name), pgn);
    setSaving(false);

    if (result.kind === "saved") report("Fichier enregistré.");
    else if (result.kind === "downloaded") report("Téléchargement lancé.");
    else if (result.kind === "error") report(result.message, true);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
  }

  return (
    <section
      className="pgn-panel"
      aria-label="Exporter en PGN"
      onKeyDown={handleKeyDown}
    >
      <h3>Exporter en PGN</h3>
      <textarea
        className="pgn-panel__text"
        aria-label="PGN du répertoire"
        readOnly
        spellCheck={false}
        value={pgn}
      />
      {shown && (
        <p
          className={shown.failed ? "pgn-panel__error" : "pgn-panel__message"}
          role={shown.failed ? "alert" : "status"}
        >
          {shown.message}
        </p>
      )}
      <div className="pgn-panel__actions">
        <button type="button" autoFocus onClick={handleCopy}>
          Copier
        </button>
        <button type="button" disabled={saving} onClick={handleSave}>
          Enregistrer dans un fichier
        </button>
        <button type="button" onClick={onClose}>
          Fermer
        </button>
      </div>
    </section>
  );
}

export default PgnExportPanel;
