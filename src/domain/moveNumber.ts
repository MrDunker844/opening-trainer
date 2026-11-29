/**
 * Number written before a move, read from the position it is played from:
 * "1." for a white move. A black move is only numbered ("1…") when asked,
 * at the start of a line or after variations; otherwise the label is empty.
 */
export function moveNumberLabel(
  parentFen: string,
  showBlackNumber: boolean,
): string {
  // FEN fields: pieces, side to move, castling, en passant, halfmoves, number.
  const fields = parentFen.split(" ");
  const side = fields[1];
  const number = fields[5];

  if (side === "w") return `${number}.`;
  return showBlackNumber ? `${number}…` : "";
}

/**
 * "1. e4 e5 2. Nf3": the moves played from `startFen`, numbers read from the
 * positions. Empty string if there is no move.
 */
export function formatLine(
  startFen: string,
  moves: readonly { readonly san: string; readonly fen: string }[],
): string {
  return moves
    .map((move, index) => {
      const parentFen = index === 0 ? startFen : moves[index - 1].fen;
      const label = moveNumberLabel(parentFen, index === 0);
      return label === "" ? move.san : `${label} ${move.san}`;
    })
    .join(" ");
}
