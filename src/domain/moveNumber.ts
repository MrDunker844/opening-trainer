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
