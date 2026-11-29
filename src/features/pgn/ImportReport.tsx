import { formatLine } from "../../domain/moveNumber";
import type { PgnImportResult } from "../../domain/pgnImport";
import { lineAt, MovePath, RepertoireNode } from "../../domain/repertoire";

interface ImportReportProps {
  result: Extract<PgnImportResult, { ok: true }>;
  onOpen?: () => void;
  onClose: () => void;
}

/** "1. e4 e5 2. Nf3", or "position de départ" for the root. */
function describePosition(root: RepertoireNode, path: MovePath): string {
  const line = lineAt(root, path);
  const moves = line ? formatLine(line.startFen, line.moves) : "";
  return moves || "position de départ";
}

/** What a successful import did. */
function ImportReport({ result, onOpen, onClose }: ImportReportProps) {
  const { repertoire, games, movesAdded, severalMoves } = result;

  return (
    <div className="pgn-panel__report">
      <div className="pgn-panel__summary" role="status">
        <p>
          <strong>Import réussi.</strong>
        </p>
        <p>Parties lues : {games}</p>
        <p>Coups ajoutés : {movesAdded}</p>
        {severalMoves.length > 0 && (
          <>
            <p>Positions où tu as plusieurs coups :</p>
            <ul>
              {severalMoves.map((path) => (
                <li key={path.join(" ")}>
                  {describePosition(repertoire.root, path)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="pgn-panel__actions">
        {onOpen && (
          <button type="button" autoFocus onClick={onOpen}>
            Ouvrir le répertoire
          </button>
        )}
        {/* Focused so that the keyboard stays in the panel. */}
        <button type="button" autoFocus={!onOpen} onClick={onClose}>
          Fermer
        </button>
      </div>
    </div>
  );
}

export default ImportReport;
