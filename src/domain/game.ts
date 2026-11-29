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

type PieceSymbol = "p" | "n" | "b" | "r" | "q" | "k";

/** Piece letter, from file, from rank, capture, destination, promotion. */
const SAN_PATTERN = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQ]))?$/;

/**
 * Plays a move written in SAN from the given position.
 * Returns null if the move is illegal, ambiguous (several legal moves match)
 * or not a real move (null moves such as "--" or "Z0" are refused).
 * Check and annotation marks (+ # ! ?) are ignored, and the returned SAN is
 * the canonical one from chess.js (e.g. "Ngf3" becomes "Nf3" when only one
 * knight can go to f3).
 */
export function playSan(fen: string, san: string): PlayedMove | null {
  const cleaned = san.trim().replace(/[+#!?]+$/, "");
  const chess = new Chess(fen);

  if (cleaned === "O-O" || cleaned === "O-O-O") {
    const kingside = cleaned === "O-O";
    const castle = chess
      .moves({ verbose: true, piece: "k" })
      .find((move) =>
        kingside ? move.isKingsideCastle() : move.isQueensideCastle(),
      );
    return castle ? { san: castle.san, fen: castle.after } : null;
  }

  const parts = SAN_PATTERN.exec(cleaned);
  if (!parts) return null;
  const [, letter, fromFile, fromRank, capture, to, promotion] = parts;
  // Only the moves of the named piece are generated: faster on a large PGN,
  // and "e4" can only be a pawn move.
  const piece = (letter?.toLowerCase() ?? "p") as PieceSymbol;

  const matches = chess.moves({ verbose: true, piece }).filter(
    (move) =>
      move.to === to &&
      (fromFile === undefined || move.from[0] === fromFile) &&
      (fromRank === undefined || move.from[1] === fromRank) &&
      (capture === undefined || move.captured !== undefined) &&
      // A pawn capture is always written with its file ("exd5").
      (piece !== "p" || fromFile !== undefined || move.captured === undefined) &&
      move.promotion === promotion?.toLowerCase(),
  );

  const [move] = matches;
  if (!move || matches.length > 1) return null;
  return { san: move.san, fen: move.after };
}

/**
 * Start and destination squares of a move written in canonical SAN (as returned
 * by `playMove` and `playSan`). Returns null if no legal move has that SAN.
 */
export function moveSquares(
  fen: string,
  san: string,
): { from: string; to: string } | null {
  const move = new Chess(fen)
    .moves({ verbose: true })
    .find((candidate) => candidate.san === san);
  return move ? { from: move.from, to: move.to } : null;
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
