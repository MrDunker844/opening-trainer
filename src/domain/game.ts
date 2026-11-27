import { Chess, DEFAULT_POSITION } from "chess.js";

export type PromotionPiece = "q" | "r" | "b" | "n";

export type Side = "w" | "b";

export interface PlayedMove {
  san: string;
  /** Position reached after the move. */
  fen: string;
}

export interface Game {
  startFen: string;
  moves: PlayedMove[];
}

export interface MoveRow {
  number: number;
  white: string | null;
  black: string | null;
}

export function newGame(startFen: string = DEFAULT_POSITION): Game {
  return { startFen, moves: [] };
}

export function currentFen(game: Game): string {
  return game.moves.at(-1)?.fen ?? game.startFen;
}

export function sideToMove(game: Game): Side {
  return new Chess(currentFen(game)).turn();
}

function legalMovesBetween(game: Game, from: string, to: string) {
  return new Chess(currentFen(game))
    .moves({ verbose: true })
    .filter((move) => move.from === from && move.to === to);
}

export function isPromotion(game: Game, from: string, to: string): boolean {
  return legalMovesBetween(game, from, to).some((move) => move.promotion);
}

/**
 * Returns a new game with the move appended, or null if the move is illegal.
 * A promotion without a chosen piece is considered illegal.
 */
export function playMove(
  game: Game,
  from: string,
  to: string,
  promotion?: PromotionPiece,
): Game | null {
  const move = legalMovesBetween(game, from, to).find(
    (candidate) => candidate.promotion === promotion,
  );
  if (!move) return null;

  return {
    ...game,
    moves: [...game.moves, { san: move.san, fen: move.after }],
  };
}

/** Groups the moves by move number, as written in a score sheet. */
export function moveRows(game: Game): MoveRow[] {
  const start = new Chess(game.startFen);
  let number = start.moveNumber();
  let side: Side = start.turn();
  const rows: MoveRow[] = [];

  for (const { san } of game.moves) {
    if (side === "w") {
      rows.push({ number, white: san, black: null });
      side = "b";
    } else {
      const last = rows.at(-1);
      if (last?.number === number) last.black = san;
      else rows.push({ number, white: null, black: san });
      side = "w";
      number += 1;
    }
  }

  return rows;
}
