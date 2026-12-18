/**
 * How a training session unfolds on a repertoire, without interface nor storage.
 *
 * A line is a path from the root to a leaf. The bot follows the target line;
 * the user may play any prepared move. Every action returns a new session.
 *
 * Two modes:
 * - "review": each line is the one with the most positions to review today, and
 *   every correct move of the user grades its position (spaced repetition);
 * - "free": the lines come in random order, in rounds (a round ends once every
 *   line has been seen, then they are shuffled again), and nothing is recorded.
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
import {
  gradeFor,
  linesWithDueCount,
  pickDueLine,
  recordReview,
  ReviewScheduler,
} from "./review";

/**
 * "bot" or "user": who has to play.
 * "line-over": waiting for `nextLine` (free) or `nextReviewLine` (review).
 */
export type TrainingPhase = "bot" | "user" | "line-over";

export type TrainingMode = "review" | "free";

/** What a review session needs to grade a move. */
export interface Grading {
  readonly scheduler: ReviewScheduler;
  readonly now: Date;
}

/** A prepared move shown to the user after too many failures. */
export interface Solution {
  readonly san: string;
  readonly from: string;
  readonly to: string;
}

export interface TrainingSession {
  readonly mode: TrainingMode;
  /** In review mode, with the cards recorded so far. */
  readonly repertoire: Repertoire;
  /**
   * Free mode: lines not seen yet in this round, in shuffled order.
   * Review mode: always empty, the next line is chosen when it starts.
   */
  readonly queue: readonly MovePath[];
  /** Line the bot follows (not always the first of the queue). */
  readonly target: MovePath;
  /** Moves played so far in the current line: the current node. */
  readonly path: MovePath;
  readonly phase: TrainingPhase;
  /** Wrong moves played on the current position. */
  readonly failures: number;
  /**
   * Empty before the second failure, then every prepared move of the position:
   * the move of the target line first, the others in the order of the tree.
   */
  readonly solutions: readonly Solution[];
  /** Free mode: true during the first line of every round but the first one. */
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

/** Starts a free session. Returns null if the repertoire has no moves. */
export function startTraining(
  repertoire: Repertoire,
  random: Random = Math.random,
): TrainingSession | null {
  const lines = listLines(repertoire.root);
  if (lines.length === 0) return null;
  const queue = shuffle(lines, random);
  return startLine(repertoire, "free", queue, queue[0], false);
}

/**
 * Starts a review session on the line with the most positions to review today.
 * Returns null if nothing is due (or if the repertoire has no moves).
 */
export function startReview(
  repertoire: Repertoire,
  now: Date,
  random: Random = Math.random,
): TrainingSession | null {
  const line = pickDueLine(repertoire, now, random);
  return line && startLine(repertoire, "review", [], line, false);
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
 *
 * In review mode, with `grading`, a correct move grades the position it was
 * played from (failures and solution included) and the session keeps the new
 * card; the target is then the line through the move with the most positions
 * to review. Without `grading`, or in free mode, nothing is recorded.
 * Returns null if it is not the user's turn.
 */
export function playUserMove(
  session: TrainingSession,
  from: string,
  to: string,
  promotion?: PromotionPiece,
  random: Random = Math.random,
  grading?: Grading,
): UserMoveResult | null {
  if (session.phase !== "user") return null;
  const node = currentNode(session);

  const played = playMove(newGame(node.fen), from, to, promotion)?.moves[0];
  if (!played) return { session, outcome: "illegal", leftTarget: false };

  if (!node.children.some((child) => child.san === played.san)) {
    const failed = addFailure(session, node);
    return { session: failed, outcome: "wrong", leftTarget: false };
  }

  const grade = session.mode === "review" ? grading : undefined;
  const repertoire = grade
    ? recordReview(
        session.repertoire,
        session.path,
        gradeFor(session.failures, session.solutions.length > 0),
        grade.now,
        grade.scheduler,
      ) ?? session.repertoire
    : session.repertoire;

  const path = [...session.path, played.san];
  const leftTarget = !startsWith(session.target, path);
  const graded = { ...session, repertoire };
  const target = !leftTarget
    ? session.target
    : grade
      ? dueRetarget(graded, path, grade.now, random)
      : retarget(graded, path, random);

  return {
    session: moveTo({ ...graded, target }, path),
    outcome: "correct",
    leftTarget,
  };
}

/**
 * Free mode: starts the next line, after shuffling all the lines again if the
 * round is over. A new round does not start with the line that has just been
 * played, unless it is the only one.
 * Returns null if the current line is not over, or in review mode.
 */
export function nextLine(
  session: TrainingSession,
  random: Random = Math.random,
): TrainingSession | null {
  if (session.phase !== "line-over" || session.mode !== "free") return null;

  const roundOver = session.queue.length === 0;
  const queue = roundOver
    ? shuffleNewRound(listLines(session.repertoire.root), session.path, random)
    : session.queue;

  return startLine(session.repertoire, "free", queue, queue[0], roundOver);
}

/**
 * Review mode: starts the line with the most positions to review today, with
 * the cards recorded so far. Returns null once nothing is due ("reviews of the
 * day done"), and if the current line is not over or in free mode.
 */
export function nextReviewLine(
  session: TrainingSession,
  now: Date,
  random: Random = Math.random,
): TrainingSession | null {
  if (session.phase !== "line-over" || session.mode !== "review") return null;
  return startReview(session.repertoire, now, random);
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

/**
 * Comments to show on the current position, in the order of the moves: those of
 * the user's last move and of the bot's answer to it, so that a comment stays
 * visible until the user plays again. Before the user's first move, they start
 * at the initial position. Moves without a comment are skipped.
 */
export function currentComments(session: TrainingSession): string[] {
  const { repertoire, path } = session;
  const side = repertoireSide(repertoire.color);
  // The nodes met so far, from the initial position to the current one.
  const nodes = [
    repertoire.root,
    ...path.map((_, index) => nodeAt(repertoire, path.slice(0, index + 1))),
  ];

  // Goes back to the last node reached by a move of the user.
  let first = path.length;
  while (first > 0 && sideToMove(newGame(nodes[first - 1].fen)) !== side) {
    first -= 1;
  }

  return nodes.slice(first).flatMap((node) => node.comment || []);
}

/** Starts at the initial position, aiming at `target`. */
function startLine(
  repertoire: Repertoire,
  mode: TrainingMode,
  queue: readonly MovePath[],
  target: MovePath,
  newRound: boolean,
): TrainingSession {
  return {
    mode,
    repertoire,
    queue,
    target,
    path: [],
    phase: phaseAt(repertoire, repertoire.root),
    failures: 0,
    solutions: [],
    newRound,
  };
}

/**
 * Moves to the node at `path` (a child of the current one), for the bot and the
 * user alike. A leaf ends the line: it is then seen and leaves the queue.
 */
function moveTo(session: TrainingSession, path: MovePath): TrainingSession {
  const next = { ...session, path, failures: 0, solutions: [] };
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

  const expected = session.target[session.path.length];
  return { ...session, failures, solutions: solutionsAt(node, expected) };
}

/** Every move of the node, `expected` first. */
function solutionsAt(node: RepertoireNode, expected: string): Solution[] {
  const others = node.children
    .map((child) => child.san)
    .filter((san) => san !== expected);

  return [expected, ...others].flatMap((san) => {
    // Never null: the moves of a repertoire are legal.
    const squares = moveSquares(node.fen, san);
    return squares ? [{ san, ...squares }] : [];
  });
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

/**
 * Review mode: new target once the user has left the current one, the line that
 * starts with `path` with the most positions to review; a tie is broken at
 * random.
 */
function dueRetarget(
  session: TrainingSession,
  path: MovePath,
  now: Date,
  random: Random,
): MovePath {
  const lines = linesWithDueCount(session.repertoire, now).filter(({ line }) =>
    startsWith(line, path),
  );
  const most = Math.max(...lines.map(({ due }) => due));
  const best = lines.filter(({ due }) => due === most);
  return best[randomIndex(best.length, random)].line;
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

function currentNode(session: TrainingSession): RepertoireNode {
  return nodeAt(session.repertoire, session.path);
}

/** For the paths of a session, which only go through moves of its repertoire. */
function nodeAt(repertoire: Repertoire, path: MovePath): RepertoireNode {
  const node = findNode(repertoire.root, path);
  if (!node) throw new Error(`No node at ${path.join(" ")}`);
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
