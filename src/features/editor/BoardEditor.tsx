import { useState } from "react";
import { Chessboard, PieceDropHandlerArgs } from "react-chessboard";
import {
  currentFen,
  isPromotion,
  newGame,
  playMove,
  PromotionPiece,
  sideToMove,
} from "../../domain/game";
import MoveList from "./MoveList";
import PromotionPicker from "./PromotionPicker";
import "./BoardEditor.css";

interface PendingPromotion {
  from: string;
  to: string;
}

function BoardEditor() {
  const [game, setGame] = useState(() => newGame());
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [pending, setPending] = useState<PendingPromotion | null>(null);

  // Returning false makes the board send the piece back to its square.
  function handlePieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare) return false;

    if (isPromotion(game, sourceSquare, targetSquare)) {
      setPending({ from: sourceSquare, to: targetSquare });
      return false;
    }

    const next = playMove(game, sourceSquare, targetSquare);
    if (!next) return false;
    setGame(next);
    return true;
  }

  function handlePromotion(piece: PromotionPiece) {
    if (!pending) return;
    const next = playMove(game, pending.from, pending.to, piece);
    if (next) setGame(next);
    setPending(null);
  }

  function handleRestart() {
    setGame(newGame());
    setPending(null);
  }

  function handleFlip() {
    setOrientation((value) => (value === "white" ? "black" : "white"));
  }

  return (
    <div className="board-editor">
      <div className="board-editor__board">
        <Chessboard
          options={{
            id: "editor",
            position: currentFen(game),
            boardOrientation: orientation,
            allowDragging: pending === null,
            onPieceDrop: handlePieceDrop,
          }}
        />
        {pending && (
          <PromotionPicker
            side={sideToMove(game)}
            onSelect={handlePromotion}
            onCancel={() => setPending(null)}
          />
        )}
      </div>

      <MoveList game={game} />

      <div className="board-editor__actions">
        <button type="button" onClick={handleRestart}>
          Recommencer
        </button>
        <button type="button" onClick={handleFlip}>
          Retourner l'échiquier
        </button>
      </div>
    </div>
  );
}

export default BoardEditor;
