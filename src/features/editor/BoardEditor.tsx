import { ReactNode, useEffect, useState } from "react";
import { Chessboard, PieceDropHandlerArgs } from "react-chessboard";
import {
  isPromotion,
  newGame,
  PromotionPiece,
  sideToMove,
} from "../../domain/game";
import { moveNumberLabel } from "../../domain/moveNumber";
import {
  addMove,
  deleteBranch,
  findNode,
  lineAt,
  MovePath,
  Repertoire,
} from "../../domain/repertoire";
import PromotionPicker from "./PromotionPicker";
import VariationTree from "./VariationTree";
import "./BoardEditor.css";

interface PendingPromotion {
  from: string;
  to: string;
}

interface BoardEditorProps {
  repertoire: Repertoire;
  /** New moves are refused; moves already in the tree can still be followed. */
  readOnly: boolean;
  /** Called with the new version of the repertoire after each change. */
  onChange: (repertoire: Repertoire) => void;
  /** When given, shown instead of the variation tree and its actions. */
  sidePanel?: ReactNode;
}

/** True when the key is typed into a field (a name, for example). */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

function BoardEditor({
  repertoire,
  readOnly,
  onChange,
  sidePanel,
}: BoardEditorProps) {
  // Only the path is kept here: the position is always read from the tree.
  const [path, setPath] = useState<MovePath>([]);
  const [orientation, setOrientation] = useState(repertoire.color);
  const [pending, setPending] = useState<PendingPromotion | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // A side panel drops a pending confirmation: coming back, it would take the
  // focus. (React allows setting a component's own state while rendering.)
  if (sidePanel && confirmingDelete) setConfirmingDelete(false);

  // Falls back to the root if the path no longer exists in the tree.
  const node = findNode(repertoire.root, path) ?? repertoire.root;
  const line = lineAt(repertoire.root, path) ?? newGame(repertoire.root.fen);

  // The move leading to the current position, e.g. "2…Nc6" (null at the root).
  const parent = findNode(repertoire.root, path.slice(0, -1));
  const currentMove =
    node !== repertoire.root && parent
      ? moveNumberLabel(parent.fen, true) + node.san
      : null;

  const firstChild = node.children[0];
  const canGoBack = path.length > 0;
  const canGoForward = firstChild !== undefined;

  function goTo(next: MovePath) {
    setPath(next);
    setPending(null);
    setConfirmingDelete(false);
  }

  function goToStart() {
    if (canGoBack) goTo([]);
  }

  function goBack() {
    if (canGoBack) goTo(path.slice(0, -1));
  }

  function goForward() {
    if (firstChild) goTo([...path, firstChild.san]);
  }

  /** Returns true if the move was accepted. */
  function play(from: string, to: string, promotion?: PromotionPiece): boolean {
    const result = addMove(repertoire, path, from, to, promotion);
    if (!result) return false;

    // Same repertoire returned: the move already exists, we only move to it.
    const isNew = result.repertoire !== repertoire;
    if (isNew) {
      if (readOnly) return false;
      onChange(result.repertoire);
    }
    goTo(result.path);
    return true;
  }

  // Returning false makes the board send the piece back to its square.
  function handlePieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare) return false;

    if (isPromotion(line, sourceSquare, targetSquare)) {
      setPending({ from: sourceSquare, to: targetSquare });
      return false;
    }

    return play(sourceSquare, targetSquare);
  }

  function handlePromotion(piece: PromotionPiece) {
    if (!pending) return;
    play(pending.from, pending.to, piece);
    setPending(null);
  }

  function handleFlip() {
    setOrientation((value) => (value === "white" ? "black" : "white"));
  }

  function handleDelete() {
    if (readOnly) return;
    const next = deleteBranch(repertoire, path);
    if (!next) return;
    onChange(next);
    goTo(path.slice(0, -1));
  }

  // Keyboard navigation. Added again after every render so that the
  // handlers always see the current path.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (pending || isTyping(event.target)) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;

      const actions: Record<string, () => void> = {
        ArrowLeft: goBack,
        ArrowRight: goForward,
        Home: goToStart,
      };
      const action = actions[event.key];
      if (!action) return;

      event.preventDefault();
      action();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <div className="board-editor">
      <div className="board-editor__main">
        <div className="board-editor__board">
          <Chessboard
            options={{
              id: "editor",
              position: node.fen,
              boardOrientation: orientation,
              allowDragging: pending === null,
              onPieceDrop: handlePieceDrop,
            }}
          />
          {pending && (
            <PromotionPicker
              side={sideToMove(line)}
              onSelect={handlePromotion}
              onCancel={() => setPending(null)}
            />
          )}
        </div>

        <div className="board-editor__actions">
          <button type="button" onClick={goToStart} disabled={!canGoBack}>
            Début
          </button>
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            aria-label="Coup précédent"
          >
            ←
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            aria-label="Coup suivant"
          >
            →
          </button>
          <button type="button" onClick={handleFlip}>
            Retourner l'échiquier
          </button>
        </div>
      </div>

      <div className="board-editor__side">
        <div className="board-editor__side-content">
          {readOnly && (
            <p className="board-editor__notice">
              Lecture seule : on peut parcourir les coups, pas en ajouter.
            </p>
          )}

          {sidePanel ?? (
            <>
              <VariationTree
                root={repertoire.root}
                currentPath={path}
                onSelect={goTo}
              />

              {confirmingDelete && currentMove ? (
                // The keys make React create new buttons, so that autoFocus applies.
                <div
                  key="confirming"
                  className="board-editor__delete"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setConfirmingDelete(false);
                  }}
                >
                  <span>
                    Supprimer {currentMove} et toute sa suite ? C'est définitif.
                  </span>
                  <button type="button" disabled={readOnly} onClick={handleDelete}>
                    Confirmer la suppression
                  </button>
                  {/* Focused first, so that pressing Enter twice deletes nothing. */}
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setConfirmingDelete(false)}
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <div key="idle" className="board-editor__delete">
                  <button
                    type="button"
                    disabled={readOnly || currentMove === null}
                    onClick={() => setConfirmingDelete(true)}
                  >
                    Supprimer cette branche
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default BoardEditor;
