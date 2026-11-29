import { parseGames, ParseTree } from "@mliebelt/pgn-parser";
import { newGame } from "./game";
import { moveNumberLabel } from "./moveNumber";
import {
  addMoveBySan,
  lineAt,
  MovePath,
  positionsWithSeveralMoves,
  Repertoire,
  setCommentIfMissing,
} from "./repertoire";

// This is the only module that knows the parser: the rest of the app only
// sees repertoires.

type PgnMove = ParseTree["moves"][number];

export type PgnImportResult =
  | {
      ok: true;
      repertoire: Repertoire;
      /** Number of games read in the PGN. */
      games: number;
      /** Number of new nodes (moves already in the repertoire not counted). */
      movesAdded: number;
      /** Positions where the repertoire's side has several moves (reported). */
      severalMoves: MovePath[];
    }
  | { ok: false; error: string };

const START_FEN = newGame().startFen;

/**
 * Merges every game of the PGN into the repertoire (an empty one for a new
 * repertoire). Moves already present are reused, nothing is removed or
 * reordered, and new moves come after the existing ones; the main line comes
 * before its variations. An existing comment is kept.
 *
 * The import is all or nothing: on any problem (syntax error, illegal or
 * ambiguous move, no move at all, custom starting position, chess variant)
 * an error in French is returned and nothing is changed. If the PGN adds
 * nothing, the same repertoire object is returned.
 */
export function importPgn(repertoire: Repertoire, text: string): PgnImportResult {
  let games: ParseTree[];
  try {
    games = parseGames(replaceZeroCastling(text));
  } catch (error) {
    return { ok: false, error: syntaxErrorMessage(error) };
  }

  for (const [index, game] of games.entries()) {
    const problem = unsupportedStart(game);
    if (problem) return { ok: false, error: `Partie ${index + 1} : ${problem}` };
  }
  if (!games.some((game) => game.moves.length > 0)) {
    return { ok: false, error: "Le PGN ne contient aucun coup." };
  }

  // Works on a local copy of the reference: the tree itself is never mutated,
  // so returning early on an error leaves the given repertoire untouched.
  const state: ImportState = { repertoire, movesAdded: 0, gameNumber: 0 };
  for (const game of games) {
    state.gameNumber += 1;
    state.repertoire =
      setCommentIfMissing(state.repertoire, [], game.gameComment?.comment ?? "") ??
      state.repertoire;

    const error = importLine(state, [], game.moves);
    if (error) return { ok: false, error };
  }

  return {
    ok: true,
    repertoire: state.repertoire,
    games: games.length,
    movesAdded: state.movesAdded,
    severalMoves: positionsWithSeveralMoves(state.repertoire),
  };
}

interface ImportState {
  repertoire: Repertoire;
  movesAdded: number;
  /** Number of the game being read, from 1, for error messages. */
  gameNumber: number;
}

/**
 * Adds the moves one after the other under `start`, then each variation from
 * the position of the move it replaces. The whole main line goes first, so a
 * main move is always added before the alternatives to it.
 * Returns an error message, or null when every move was legal.
 */
function importLine(
  state: ImportState,
  start: MovePath,
  moves: readonly PgnMove[],
): string | null {
  const parents: MovePath[] = [];
  let path = start;

  for (const move of moves) {
    const san = move.notation.notation;
    const result = addMoveBySan(state.repertoire, path, san);
    if (!result) return illegalMoveMessage(state, path, san);

    if (result.repertoire !== state.repertoire) state.movesAdded += 1;
    state.repertoire =
      setCommentIfMissing(result.repertoire, result.path, moveComment(move)) ??
      result.repertoire;

    parents.push(path);
    path = result.path;
  }

  for (const [index, move] of moves.entries()) {
    for (const variation of move.variations ?? []) {
      const error = importLine(state, parents[index], variation);
      if (error) return error;
    }
  }

  return null;
}

/**
 * Comments written before and after the move, joined. The parser already
 * removed the [%cal], [%csl] and [%clk] commands from the text.
 */
function moveComment(move: PgnMove): string {
  return [move.commentMove, move.commentAfter]
    .map((comment) => (comment ?? "").trim())
    .filter((comment) => comment !== "")
    .join(" ");
}

/** E.g. "Partie 2 : coup 3… Nf9 illégal ou ambigu après 1. e4 e5 2. Nf3." */
function illegalMoveMessage(
  state: ImportState,
  path: MovePath,
  san: string,
): string {
  const line = lineAt(state.repertoire.root, path);
  const parentFen = line?.moves.at(-1)?.fen ?? START_FEN;
  const where =
    line && line.moves.length > 0
      ? `après ${formatLine(line.startFen, line.moves)}`
      : "au début de la partie";

  // The parser rewrites the null move "--" as "Z0": show what was written.
  const move = san === "Z0" ? "--" : san;

  return (
    `Partie ${state.gameNumber} : coup ${moveNumberLabel(parentFen, true)} ` +
    `${move} illégal ou ambigu ${where}.`
  );
}

/** "1. e4 e5 2. Nf3", numbers read from the positions. */
function formatLine(
  startFen: string,
  moves: readonly { san: string; fen: string }[],
): string {
  return moves
    .map((move, index) => {
      const parentFen = index === 0 ? startFen : moves[index - 1].fen;
      const label = moveNumberLabel(parentFen, index === 0);
      return label === "" ? move.san : `${label} ${move.san}`;
    })
    .join(" ");
}

/** Reason why the game cannot be imported, or null if it starts normally. */
function unsupportedStart(game: ParseTree): string | null {
  const variant = game.tags?.Variant;
  if (variant !== undefined && variant.trim().toLowerCase() !== "standard") {
    return `la variante « ${variant} » n'est pas prise en charge (seuls les échecs classiques le sont).`;
  }

  const fen = game.tags?.FEN;
  if (fen !== undefined && fen.trim().split(/\s+/).join(" ") !== START_FEN) {
    return "une position de départ personnalisée (en-tête FEN) n'est pas prise en charge.";
  }

  return null;
}

/** "PGN mal formé (ligne 4, colonne 8)." with the parser's location if any. */
function syntaxErrorMessage(error: unknown): string {
  const start = errorStart(error);
  return start
    ? `PGN mal formé (ligne ${start.line}, colonne ${start.column}).`
    : "PGN mal formé.";
}

/** Reads `error.location.start` without trusting the shape of the error. */
function errorStart(error: unknown): { line: number; column: number } | null {
  if (typeof error !== "object" || error === null || !("location" in error)) {
    return null;
  }
  const { location } = error;
  if (typeof location !== "object" || location === null || !("start" in location)) {
    return null;
  }
  const { start } = location;
  if (
    typeof start !== "object" ||
    start === null ||
    !("line" in start) ||
    !("column" in start)
  ) {
    return null;
  }
  const { line, column } = start;
  return typeof line === "number" && typeof column === "number"
    ? { line, column }
    : null;
}

/**
 * The parser refuses castling written with zeros (0-0, 0-0-0): they are
 * turned into O-O and O-O-O, except inside comments ({…} and ; to the end of
 * the line) and headers ([…]). The text keeps the same length, so the lines
 * and columns of syntax errors still match what the user wrote.
 */
function replaceZeroCastling(text: string): string {
  let result = "";
  let index = 0;

  while (index < text.length) {
    const end = skippedEnd(text, index);
    if (end !== null) {
      result += text.slice(index, end);
      index = end;
    } else if (text.startsWith("0-0", index) && !/\d/.test(text[index - 1] ?? "")) {
      const long = text.startsWith("0-0-0", index);
      result += long ? "O-O-O" : "O-O";
      index += long ? 5 : 3;
    } else {
      result += text[index];
      index += 1;
    }
  }

  return result;
}

/**
 * If a comment or a header starts at `index`, the index just after it
 * (or the end of the text if it is not closed); otherwise null.
 */
function skippedEnd(text: string, index: number): number | null {
  const char = text[index];
  if (char === "{") return closingIndex(text, "}", index);
  if (char === ";") return closingIndex(text, "\n", index);
  if (char !== "[") return null;

  // Header: a "]" inside the quoted value does not close it.
  let inQuotes = false;
  for (let i = index + 1; i < text.length; i += 1) {
    if (inQuotes && text[i] === "\\") i += 1;
    else if (text[i] === '"') inQuotes = !inQuotes;
    else if (!inQuotes && text[i] === "]") return i + 1;
  }
  return text.length;
}

function closingIndex(text: string, closing: string, index: number): number {
  const found = text.indexOf(closing, index + 1);
  return found === -1 ? text.length : found + 1;
}
