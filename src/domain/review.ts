/**
 * Spaced repetition on a repertoire, without interface nor storage.
 *
 * A card is a position where the user is to move and has at least one prepared
 * move: the question is "what did I prepare here?". The card is stored in the
 * node of that position, so deleting a branch deletes its cards. A position
 * without a card has never been reviewed: it is new, hence due.
 *
 * ts-fsrs is imported only in this module.
 */
import { DefaultScheduler, Rating, type DefaultSchedulerCard } from "ts-fsrs";
import { newGame, sideToMove } from "./game";
import {
  findNode,
  MovePath,
  Repertoire,
  repertoireSide,
  RepertoireNode,
  setReviewCard,
} from "./repertoire";

/** Memory state of a position, as computed by FSRS (dates are `Date` objects). */
export type ReviewCard = DefaultSchedulerCard;

/** "easy" is never given: the grade only depends on the failures. */
export type ReviewGrade = "again" | "hard" | "good";

/** Computes the next state of a card. Created once by `createReviewScheduler`. */
export interface ReviewScheduler {
  /** `card` is undefined for a position never reviewed. */
  review(card: ReviewCard | undefined, grade: ReviewGrade, now: Date): ReviewCard;
}

/** Returns a number in [0, 1), like `Math.random`. */
type Random = () => number;

const RATINGS = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
} as const;

/**
 * The FSRS scheduler with its default settings, without fuzz (the random shift
 * of long intervals) so that the same answers always give the same dates.
 * Asynchronous because ts-fsrs loads its model on demand.
 */
export async function createReviewScheduler(): Promise<ReviewScheduler> {
  const scheduler = await DefaultScheduler({ enableFuzz: false });
  return {
    review(card, grade, now) {
      const current = card ?? scheduler.newCard({ now });
      return scheduler.review({ card: current, grade: RATINGS[grade], now }).card;
    },
  };
}

/** No failure: good; failures before the solution: hard; solution shown: again. */
export function gradeFor(failures: number, solutionShown: boolean): ReviewGrade {
  if (solutionShown) return "again";
  return failures === 0 ? "good" : "hard";
}

/** Local midnight at the end of the day of `now`: "today" ends there. */
export function endOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

/** True if the node is a position of the user with at least one prepared move. */
export function hasCard(repertoire: Repertoire, node: RepertoireNode): boolean {
  return (
    node.children.length > 0 &&
    sideToMove(newGame(node.fen)) === repertoireSide(repertoire.color)
  );
}

/** A position with a card is due if it is new or due before the end of today. */
export function isDue(
  repertoire: Repertoire,
  node: RepertoireNode,
  now: Date,
): boolean {
  if (!hasCard(repertoire, node)) return false;
  return node.review === undefined || node.review.dueAt < endOfDay(now);
}

/** Number of positions to review today in the whole repertoire. */
export function dueCount(repertoire: Repertoire, now: Date): number {
  const count = (node: RepertoireNode): number =>
    (isDue(repertoire, node, now) ? 1 : 0) +
    node.children.reduce((sum, child) => sum + count(child), 0);
  return count(repertoire.root);
}

/**
 * Every line with the number of positions to review today along it (the root
 * included), in the order of `listLines`.
 */
export function linesWithDueCount(
  repertoire: Repertoire,
  now: Date,
): { line: MovePath; due: number }[] {
  const found: { line: MovePath; due: number }[] = [];

  const visit = (node: RepertoireNode, path: MovePath, due: number) => {
    const total = due + (isDue(repertoire, node, now) ? 1 : 0);
    if (node.children.length === 0) {
      if (path.length > 0) found.push({ line: path, due: total });
      return;
    }
    for (const child of node.children) visit(child, [...path, child.san], total);
  };
  visit(repertoire.root, [], 0);

  return found;
}

/**
 * The line with the most positions to review today; a tie is broken at random.
 * Returns null if nothing is due.
 */
export function pickDueLine(
  repertoire: Repertoire,
  now: Date,
  random: Random = Math.random,
): MovePath | null {
  const lines = linesWithDueCount(repertoire, now);
  const most = Math.max(0, ...lines.map(({ due }) => due));
  if (most === 0) return null;

  const best = lines.filter(({ due }) => due === most);
  return best[Math.floor(random() * best.length)].line;
}

/**
 * Grades the position at `path` and stores its new card. A position that is not
 * due is left as it is: the first moves of a repertoire come back in every line,
 * they are graded only once they are due. Returns the same repertoire then.
 * Returns null if the path does not exist.
 */
export function recordReview(
  repertoire: Repertoire,
  path: MovePath,
  grade: ReviewGrade,
  now: Date,
  scheduler: ReviewScheduler,
): Repertoire | null {
  const node = findNode(repertoire.root, path);
  if (!node) return null;
  if (!isDue(repertoire, node, now)) return repertoire;

  return setReviewCard(
    repertoire,
    path,
    scheduler.review(node.review, grade, now),
  );
}
