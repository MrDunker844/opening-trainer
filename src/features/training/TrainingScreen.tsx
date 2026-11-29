import { useState } from "react";
import { Chessboard, PieceDropHandlerArgs } from "react-chessboard";
import {
  isPromotion,
  newGame,
  PromotionPiece,
  sideToMove,
} from "../../domain/game";
import { findNode, Repertoire } from "../../domain/repertoire";
import PromotionPicker from "../editor/PromotionPicker";
import { COLOR_LABELS } from "../repertoires/colorLabels";
import TrainingPanel from "./TrainingPanel";
import { useTraining } from "./useTraining";
// Same layout as the editor: this screen reuses its `editor-screen` and
// `board-editor` classes, and the styles of the promotion picker.
import "../editor/BoardEditor.css";
import "./TrainingScreen.css";

interface PendingPromotion {
  from: string;
  to: string;
}

interface TrainingScreenProps {
  repertoire: Repertoire;
  onQuit: () => void;
}

function TrainingScreen({ repertoire, onQuit }: TrainingScreenProps) {
  const { session, leftTarget, play, next } = useTraining(repertoire);
  const [pending, setPending] = useState<PendingPromotion | null>(null);

  const node =
    (session && findNode(session.repertoire.root, session.path)) ??
    repertoire.root;
  const position = newGame(node.fen);

  // Returning false makes the board send the piece back to its square.
  function handlePieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare) return false;

    if (isPromotion(position, sourceSquare, targetSquare)) {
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

  const solution = session?.solution;

  return (
    <section className="editor-screen" aria-labelledby="training-title">
      <div className="editor-screen__header">
        <button type="button" onClick={onQuit}>
          Quitter
        </button>
        <h2 id="training-title" title={repertoire.name}>
          {repertoire.name}
        </h2>
        <p>Entraînement · {COLOR_LABELS[repertoire.color]}</p>
      </div>

      {session ? (
        <div className="board-editor">
          <div className="board-editor__main">
            <div className="board-editor__board">
              <Chessboard
                options={{
                  id: "training",
                  position: node.fen,
                  boardOrientation: repertoire.color,
                  allowDragging: session.phase === "user" && pending === null,
                  // The only arrow on the board is the solution.
                  allowDrawingArrows: false,
                  arrows: solution
                    ? [
                        {
                          startSquare: solution.from,
                          endSquare: solution.to,
                          color: "var(--color-accent)",
                        },
                      ]
                    : [],
                  onPieceDrop: handlePieceDrop,
                }}
              />
              {pending && (
                <PromotionPicker
                  side={sideToMove(position)}
                  onSelect={handlePromotion}
                  onCancel={() => setPending(null)}
                />
              )}
            </div>
          </div>

          <div className="board-editor__side">
            <div className="board-editor__side-content">
              <TrainingPanel
                session={session}
                leftTarget={leftTarget}
                onNext={next}
              />
            </div>
          </div>
        </div>
      ) : (
        <p>Ce répertoire n'a aucun coup : ajoutes-en avant de t'entraîner.</p>
      )}
    </section>
  );
}

export default TrainingScreen;
