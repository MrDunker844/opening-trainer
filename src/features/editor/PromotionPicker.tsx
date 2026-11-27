import { defaultPieces } from "react-chessboard";
import { PromotionPiece, Side } from "../../domain/game";

const CHOICES: { piece: PromotionPiece; label: string }[] = [
  { piece: "q", label: "Dame" },
  { piece: "r", label: "Tour" },
  { piece: "b", label: "Fou" },
  { piece: "n", label: "Cavalier" },
];

interface PromotionPickerProps {
  side: Side;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

/** Overlay shown on top of the board while a promotion waits for a piece. */
function PromotionPicker({ side, onSelect, onCancel }: PromotionPickerProps) {
  return (
    <div className="promotion" role="dialog" aria-label="Promotion">
      <div className="promotion__panel">
        <p>Promouvoir le pion en :</p>
        <div className="promotion__choices">
          {CHOICES.map(({ piece, label }) => {
            const Icon = defaultPieces[`${side}${piece.toUpperCase()}`];
            return (
              <button
                key={piece}
                type="button"
                className="promotion__choice"
                onClick={() => onSelect(piece)}
              >
                <span className="promotion__icon">
                  <Icon />
                </span>
                {label}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </div>
  );
}

export default PromotionPicker;
