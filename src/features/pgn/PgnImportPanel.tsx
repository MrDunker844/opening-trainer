import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useState,
} from "react";
import type { PgnImportResult } from "../../domain/pgnImport";
import ImportReport from "./ImportReport";
import "./pgn.css";

type Success = Extract<PgnImportResult, { ok: true }>;

interface PgnImportPanelProps {
  title: string;
  /** Extra fields shown above the PGN, e.g. the name of a new repertoire. */
  children?: ReactNode;
  /** False while those fields are not valid. */
  canImport?: boolean;
  /** Does the import. Nothing must have changed if it returns an error. */
  onImport: (text: string) => PgnImportResult;
  /** If given, the report has a button to open the repertoire. */
  onOpen?: () => void;
  onClose: () => void;
}

/**
 * A PGN pasted or read from a file, then the report of its import. Used both
 * for a new repertoire and to merge into an existing one.
 */
function PgnImportPanel({
  title,
  children,
  canImport = true,
  onImport,
  onOpen,
  onClose,
}: PgnImportPanelProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Success | null>(null);
  const ready = canImport && text.trim() !== "";

  function handleText(value: string) {
    setText(value);
    setError(null);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Emptied so that choosing the same file again triggers a new change.
    input.value = "";
    if (!file) return;

    try {
      handleText(await file.text());
    } catch {
      // The text already typed is kept.
      setError("Impossible de lire ce fichier.");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;

    const result = onImport(text);
    if (result.ok) setReport(result);
    else setError(result.error);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
  }

  return (
    <section className="pgn-panel" aria-label={title} onKeyDown={handleKeyDown}>
      <h3>{title}</h3>

      {/* The form disappears after a success: the same PGN cannot create a
          second repertoire by mistake. */}
      {report ? (
        <ImportReport result={report} onOpen={onOpen} onClose={onClose} />
      ) : (
        <form className="pgn-panel__form" onSubmit={handleSubmit}>
          {children}
          <textarea
            className="pgn-panel__text"
            aria-label="Texte PGN"
            placeholder="Colle ton PGN ici"
            spellCheck={false}
            // With extra fields, the first of them takes the focus instead.
            autoFocus={!children}
            value={text}
            onChange={(event) => handleText(event.target.value)}
          />
          <label className="pgn-panel__file">
            Ou choisis un fichier :
            <input type="file" accept=".pgn" onChange={handleFile} />
          </label>
          {error && (
            <p className="pgn-panel__error" role="alert">
              {error}
            </p>
          )}
          <div className="pgn-panel__actions">
            <button type="submit" disabled={!ready}>
              Importer
            </button>
            <button type="button" onClick={onClose}>
              Fermer
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default PgnImportPanel;
