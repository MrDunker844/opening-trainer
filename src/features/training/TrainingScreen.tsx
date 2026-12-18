import { useState } from "react";
import { Chessboard, PieceDropHandlerArgs } from "react-chessboard";
import {
  isPromotion,
  newGame,
  PromotionPiece,
  sideToMove,
} from "../../domain/game";
import { findNode, Repertoire } from "../../domain/repertoire";
import type { TrainingSession } from "../../domain/training";
import PromotionPicker from "../editor/PromotionPicker";
import { COLOR_LABELS } from "../repertoires/colorLabels";
import TrainingPanel from "./TrainingPanel";
import { SchedulerStatus, TrainingState, useTraining } from "./useTraining";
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
  /** Receives the repertoire with its new review cards, to be saved. */
  onChange: (repertoire: Repertoire) => void;
  onQuit: () => void;
}

function modeLabel(state: TrainingState): string {
  if (state.kind !== "training") return "Révisions";
  return state.session.mode === "review" ? "Révisions" : "Entraînement libre";
}

/**
 * The board is shown during a free training, and during reviews once the
 * scheduler that grades the moves is ready.
 */
function boardSession(
  state: TrainingState,
  schedulerStatus: SchedulerStatus,
): TrainingSession | null {
  if (state.kind !== "training") return null;
  if (state.session.mode === "review" && schedulerStatus !== "ready") return null;
  return state.session;
}

function TrainingScreen({ repertoire, onChange, onQuit }: TrainingScreenProps) {
  const { state, schedulerStatus, play, next, startFree } = useTraining(
    repertoire,
    onChange,
  );
  const [pending, setPending] = useState<PendingPromotion | null>(null);
  const session = boardSession(state, schedulerStatus);
  const leftTarget = state.kind === "training" && state.leftTarget;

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

  // One arrow per pair of squares: two prepared promotions share theirs.
  const arrows = new Map(
    session?.solutions.map(({ from, to }) => [
      from + to,
      { startSquare: from, endSquare: to, color: "var(--color-accent)" },
    ]),
  );

  return (
    <section className="editor-screen" aria-labelledby="training-title">
      <div className="editor-screen__header">
        <button type="button" onClick={onQuit}>
          Quitter
        </button>
        <h2 id="training-title" title={repertoire.name}>
          {repertoire.name}
        </h2>
        <p>
          {modeLabel(state)} · {COLOR_LABELS[repertoire.color]}
        </p>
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
                  // The only arrows on the board are the solutions.
                  allowDrawingArrows: false,
                  arrows: [...arrows.values()],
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
        <div className="training-message" role="status">
          {state.kind === "empty" && (
            <p>Ce répertoire n'a aucun coup : ajoutes-en avant de t'entraîner.</p>
          )}
          {state.kind === "reviews-done" && (
            <>
              <p className="training-message__title">
                Révisions du jour terminées
              </p>
              <p>L'entraînement libre reprend toutes les lignes sans rien enregistrer.</p>
              <button type="button" autoFocus onClick={startFree}>
                Entraînement libre
              </button>
            </>
          )}
          {state.kind === "training" && schedulerStatus === "loading" && (
            <p>Chargement des révisions…</p>
          )}
          {state.kind === "training" && schedulerStatus === "failed" && (
            <>
              <p className="training-message__error">
                Impossible de charger la répétition espacée : les révisions ne
                peuvent pas être enregistrées.
              </p>
              <button type="button" autoFocus onClick={startFree}>
                Entraînement libre
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default TrainingScreen;
