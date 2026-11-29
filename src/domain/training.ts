/**
 * How a training session unfolds on a repertoire, without interface nor storage.
 *
 * A line is a path from the root to a leaf. A session plays the lines in random
 * order: a round ends once every line has been seen, then they are shuffled
 * again. The bot follows the target line; the user may play any prepared move.
 * Every action returns a new session.
 */
import { moveSquares, newGame, playMove, PromotionPiece, sideToMove } from "./game";
import {
  findNode,
  listLines,
  MovePath,
  Repertoire,
  repertoireSide,
  RepertoireNode,
} from "./repertoire";

/** "bot" or "user": who has to play. "line-over": waiting for `nextLine`. */
export type TrainingPhase = "bot" | "user" | "line-over";

/** The move shown to the user after too many failures. */
export interface Solution {
  readonly san: string;
  readonly from: string;
  readonly to: string;
}

export interface TrainingSession {
  readonly repertoire: Repertoire;
  /** Lines not seen yet in this round, in shuffled order. */
  readonly queue: readonly MovePath[];
  /** Line the bot follows (not always the first of the queue). */
  readonly target: MovePath;
  /** Moves played so far in the current line: the current node. */
  readonly path: MovePath;
  readonly phase: TrainingPhase;
  /** Wrong moves played on the current position. */
  readonly failures: number;
  /** Set from the second failure on: the move of the target line. */
  readonly solution: Solution | null;
  /** True during the first line of every round but the first one. */
  readonly newRound: boolean;
}

export interface UserMoveResult {
  readonly session: TrainingSession;
  /** "wrong": legal but not prepared. "illegal": refused and not counted. */
  readonly outcome: "correct" | "wrong" | "illegal";
  /** A prepared move was played, but not the one of the target line. */
  readonly leftTarget: boolean;
}

/** Returns a number in [0, 1), like `Math.random`. */
type Random = () => number;

export const FAILURES_BEFORE_SOLUTION = 2;

/** Returns null if the repertoire has no moves. */
export function startTraining(
  repertoire: Repertoire,
  random: Random = Math.random,
): TrainingSession | null {
  const lines = listLines(repertoire.root);
  if (lines.length === 0) return null;
  return startLine(repertoire, shuffle(lines, random), false);
}

/** Plays the next move of the target line. Returns null if it is not the bot's turn. */
export function playBotMove(session: TrainingSession): TrainingSession | null {
  if (session.phase !== "bot") return null;
  return moveTo(session, session.target.slice(0, session.path.length + 1));
}

/**
 * Plays the user's move. Any prepared move is correct; if it leaves the target
 * line, the target becomes a line that goes through it. An illegal move (or a
 * promotion without a piece) returns the same session.
 * Returns null if it is not the user's turn.
 */
export function playUserMove(
  session: TrainingSession,
  from: string,
  to: string,
  promotion?: PromotionPiece,
  random: Random = Math.random,
): UserMoveResult | null {
  if (session.phase !== "user") return null;
  const node = currentNode(session);

  const played = playMove(newGame(node.fen), from, to, promotion)?.moves[0];
  if (!played) return { session, outcome: "illegal", leftTarget: false };

  if (!node.children.some((child) => child.san === played.san)) {
    const failed = addFailure(session, node);
    return { session: failed, outcome: "wrong", leftTarget: false };
  }

  const path = [...session.path, played.san];
  const leftTarget = !startsWith(session.target, path);
  const target = leftTarget ? retarget(session, path, random) : session.target;

  return {
    session: moveTo({ ...session, target }, path),
    outcome: "correct",
    leftTarget,
  };
}

/**
 * Starts the next line, after shuffling all the lines again if the round is
 * over. A new round does not start with the line that has just been played,
 * unless it is the only one. Returns null if the current line is not over.
 */
export function nextLine(
  session: TrainingSession,
  random: Random = Math.random,
): TrainingSession | null {
  if (session.phase !== "line-over") return null;

  const roundOver = session.queue.length === 0;
  const queue = roundOver
    ? shuffleNewRound(listLines(session.repertoire.root), session.path, random)
    : session.queue;

  return startLine(session.repertoire, queue, roundOver);
}

/**
 * Lines seen in the current round, out of all the lines. Replaying a line
 * already seen does not count.
 */
export function roundProgress(session: TrainingSession): {
  done: number;
  total: number;
} {
  const total = listLines(session.repertoire.root).length;
  return { done: total - session.queue.length, total };
}

/** Starts at the initial position, aiming at the first line of a non-empty queue. */
function startLine(
  repertoire: Repertoire,
  queue: readonly MovePath[],
  newRound: boolean,
): TrainingSession {
  return {
    repertoire,
    queue,
    target: queue[0],
    path: [],
    phase: phaseAt(repertoire, repertoire.root),
    failures: 0,
    solution: null,
    newRound,
  };
}

/**
 * Moves to the node at `path` (a child of the current one), for the bot and the
 * user alike. A leaf ends the line: it is then seen and leaves the queue.
 */
function moveTo(session: TrainingSession, path: MovePath): TrainingSession {
  const next = { ...session, path, failures: 0, solution: null };
  const phase = phaseAt(session.repertoire, currentNode(next));
  const queue =
    phase === "line-over"
      ? session.queue.filter((line) => !samePath(line, path))
      : session.queue;

  return { ...next, phase, queue };
}

function addFailure(
  session: TrainingSession,
  node: RepertoireNode,
): TrainingSession {
  const failures = session.failures + 1;
  if (failures < FAILURES_BEFORE_SOLUTION) return { ...session, failures };

  const san = session.target[session.path.length];
  const squares = moveSquares(node.fen, san);
  return {
    ...session,
    failures,
    solution: squares ? { san, ...squares } : null,
  };
}

/**
 * New target once the user has left the current one: the first unseen line that
 * starts with `path`, or any line that does if they have all been seen.
 */
function retarget(
  session: TrainingSession,
  path: MovePath,
  random: Random,
): MovePath {
  const unseen = session.queue.find((line) => startsWith(line, path));
  if (unseen) return unseen;

  const seen = listLines(session.repertoire.root).filter((line) =>
    startsWith(line, path),
  );
  return seen[randomIndex(seen.length, random)];
}

/** All the lines again, not starting with the one that has just been played. */
function shuffleNewRound(
  lines: readonly MovePath[],
  justPlayed: MovePath,
  random: Random,
): MovePath[] {
  const queue = shuffle(lines, random);
  if (queue.length > 1 && samePath(queue[0], justPlayed)) {
    const other = 1 + randomIndex(queue.length - 1, random);
    [queue[0], queue[other]] = [queue[other], queue[0]];
  }
  return queue;
}

function phaseAt(repertoire: Repertoire, node: RepertoireNode): TrainingPhase {
  if (node.children.length === 0) return "line-over";
  const toMove = sideToMove(newGame(node.fen));
  return toMove === repertoireSide(repertoire.color) ? "user" : "bot";
}

/** The path of a session only goes through moves of its repertoire. */
function currentNode(session: TrainingSession): RepertoireNode {
  const node = findNode(session.repertoire.root, session.path);
  if (!node) throw new Error(`No node at ${session.path.join(" ")}`);
  return node;
}

/** Fisher-Yates shuffle of a copy of the array. */
function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const picked = randomIndex(last + 1, random);
    [result[last], result[picked]] = [result[picked], result[last]];
  }
  return result;
}

function randomIndex(length: number, random: Random): number {
  return Math.floor(random() * length);
}

function startsWith(line: MovePath, path: MovePath): boolean {
  return path.every((san, index) => line[index] === san);
}

function samePath(a: MovePath, b: MovePath): boolean {
  return a.length === b.length && startsWith(a, b);
}
