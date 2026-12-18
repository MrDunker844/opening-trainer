import { beforeAll, describe, expect, it } from "vitest";
import type { PromotionPiece } from "./game";
import {
  addMove,
  createRepertoire,
  findNode,
  listLines,
  MovePath,
  Repertoire,
  RepertoireColor,
} from "./repertoire";
import {
  createReviewScheduler,
  dueCount,
  endOfDay,
  gradeFor,
  hasCard,
  isDue,
  linesWithDueCount,
  pickDueLine,
  recordReview,
  ReviewGrade,
  ReviewScheduler,
} from "./review";

type MoveInput = [from: string, to: string, promotion?: PromotionPiece];

/** Freezes everything: any mutation then throws an error. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function build(color: RepertoireColor, lines: MoveInput[][]): Repertoire {
  let repertoire = createRepertoire("rep-1", "Test", color);
  for (const line of lines) {
    let path: MovePath = [];
    for (const [from, to, promotion] of line) {
      const added = addMove(repertoire, path, from, to, promotion);
      if (!added) throw new Error(`Cannot add ${from}-${to} in test`);
      ({ repertoire, path } = added);
    }
  }
  return deepFreeze(repertoire);
}

function node(repertoire: Repertoire, path: MovePath) {
  const found = findNode(repertoire.root, path);
  if (!found) throw new Error(`No node at ${path.join(" ")} in test`);
  return found;
}

const E4: MoveInput = ["e2", "e4"];
const E5: MoveInput = ["e7", "e5"];
const C5: MoveInput = ["c7", "c5"];
const NF3: MoveInput = ["g1", "f3"];
const BC4: MoveInput = ["f1", "c4"];
const NC6: MoveInput = ["b8", "c6"];
const D6: MoveInput = ["d7", "d6"];

/**
 * White's cards: the root, "e4 e5" (Nf3 or Bc4) and "e4 c5" (Nf3).
 * The positions after a move of White, and the leaves, have none.
 */
const WHITE = build("white", [
  [E4, E5, NF3, NC6],
  [E4, E5, NF3, D6],
  [E4, E5, BC4, NC6],
  [E4, C5, NF3],
]);
const A = ["e4", "e5", "Nf3", "Nc6"];
const B = ["e4", "e5", "Nf3", "d6"];
const C = ["e4", "e5", "Bc4", "Nc6"];
const D = ["e4", "c5", "Nf3"];

/** Black's cards: "e4" (e5 or c5) and "e4 e5 Nf3" (Nc6). */
const BLACK = build("black", [
  [E4, E5, NF3, NC6],
  [E4, C5],
]);

// A Saturday morning, in local time like the app.
const NOW = new Date(2026, 0, 10, 9, 0);
const LATER_TODAY = new Date(2026, 0, 10, 23, 30);
const TOMORROW = new Date(2026, 0, 11, 9, 0);

let scheduler: ReviewScheduler;
beforeAll(async () => {
  scheduler = await createReviewScheduler();
});

function review(
  repertoire: Repertoire,
  path: MovePath,
  grade: ReviewGrade,
  now: Date = NOW,
): Repertoire {
  const result = recordReview(repertoire, path, grade, now, scheduler);
  if (!result) throw new Error(`No node at ${path.join(" ")} in test`);
  return deepFreeze(result);
}

describe("gradeFor", () => {
  it("gives good without failure", () => {
    expect(gradeFor(0, false)).toBe("good");
  });

  it("gives hard after a failure, before the solution", () => {
    expect(gradeFor(1, false)).toBe("hard");
  });

  it("gives again once the solution has been shown", () => {
    expect(gradeFor(2, true)).toBe("again");
    expect(gradeFor(5, true)).toBe("again");
  });
});

describe("endOfDay", () => {
  it("is the next local midnight", () => {
    expect(endOfDay(NOW)).toEqual(new Date(2026, 0, 11, 0, 0));
    expect(endOfDay(new Date(2026, 0, 10, 0, 0))).toEqual(new Date(2026, 0, 11));
  });

  it("goes over the end of a month and of a year", () => {
    expect(endOfDay(new Date(2026, 0, 31, 12))).toEqual(new Date(2026, 1, 1));
    expect(endOfDay(new Date(2026, 11, 31, 23, 59))).toEqual(new Date(2027, 0, 1));
  });
});

describe("hasCard", () => {
  it("is true for a position of the user with a prepared move", () => {
    expect(hasCard(WHITE, node(WHITE, []))).toBe(true);
    expect(hasCard(WHITE, node(WHITE, ["e4", "e5"]))).toBe(true);
    expect(hasCard(BLACK, node(BLACK, ["e4"]))).toBe(true);
  });

  it("is false when the opponent is to move", () => {
    expect(hasCard(WHITE, node(WHITE, ["e4"]))).toBe(false);
    expect(hasCard(BLACK, node(BLACK, []))).toBe(false);
  });

  it("is false at the end of a line", () => {
    expect(hasCard(WHITE, node(WHITE, D))).toBe(false);
    expect(hasCard(BLACK, node(BLACK, ["e4", "c5"]))).toBe(false);
  });
});

describe("dueCount", () => {
  it("counts every card of a repertoire never reviewed", () => {
    expect(dueCount(WHITE, NOW)).toBe(3);
    expect(dueCount(BLACK, NOW)).toBe(2);
  });

  it("is zero for an empty repertoire", () => {
    expect(dueCount(createRepertoire("rep-2", "Vide", "white"), NOW)).toBe(0);
  });

  it("no longer counts a card reviewed well", () => {
    const reviewed = review(WHITE, ["e4", "e5"], "good");
    expect(dueCount(reviewed, NOW)).toBe(2);
  });

  it("still counts a failed card, which comes back the same day", () => {
    const failed = review(WHITE, ["e4", "e5"], "again");
    expect(dueCount(failed, NOW)).toBe(3);
  });
});

describe("isDue", () => {
  it("is true for a new card and false where there is no card", () => {
    expect(isDue(WHITE, node(WHITE, []), NOW)).toBe(true);
    expect(isDue(WHITE, node(WHITE, ["e4"]), NOW)).toBe(false);
  });

  it("counts a card due later today as due", () => {
    const failed = review(WHITE, [], "again");
    const card = node(failed, []).review!;
    expect(card.dueAt > NOW).toBe(true);
    expect(isDue(failed, node(failed, []), NOW)).toBe(true);
  });

  it("brings a card reviewed well back after a few days", () => {
    const reviewed = review(WHITE, [], "good");
    const card = node(reviewed, []).review!;
    expect(isDue(reviewed, node(reviewed, []), TOMORROW)).toBe(false);
    expect(isDue(reviewed, node(reviewed, []), card.dueAt)).toBe(true);
  });
});

describe("linesWithDueCount", () => {
  it("counts the cards due along every line, in the order of listLines", () => {
    const lines = linesWithDueCount(WHITE, NOW);
    expect(lines.map(({ line }) => line)).toEqual(listLines(WHITE.root));
    expect(lines.map(({ due }) => due)).toEqual([2, 2, 2, 2]);
  });

  it("follows the reviews", () => {
    const reviewed = review(WHITE, [], "good");
    const lines = linesWithDueCount(reviewed, NOW);
    expect(lines).toEqual([
      { line: A, due: 1 },
      { line: B, due: 1 },
      { line: C, due: 1 },
      { line: D, due: 1 },
    ]);
  });

  it("is empty for an empty repertoire", () => {
    const empty = createRepertoire("rep-2", "Vide", "black");
    expect(linesWithDueCount(empty, NOW)).toEqual([]);
  });
});

describe("pickDueLine", () => {
  it("picks the line with the most cards due", () => {
    // Only "e4 c5" is left: line D is the only one with a card due.
    let reviewed = review(WHITE, [], "good");
    reviewed = review(reviewed, ["e4", "e5"], "good");
    expect(pickDueLine(reviewed, NOW, () => 0)).toEqual(D);
  });

  it("breaks a tie at random", () => {
    const reviewed = review(WHITE, ["e4", "c5"], "good");
    // A, B and C have two cards due, D has one.
    expect(pickDueLine(reviewed, NOW, () => 0)).toEqual(A);
    expect(pickDueLine(reviewed, NOW, () => 0.5)).toEqual(B);
    expect(pickDueLine(reviewed, NOW, () => 0.999)).toEqual(C);
  });

  it("returns null when nothing is due, then a line once a card is due again", () => {
    let reviewed = review(WHITE, [], "good");
    reviewed = review(reviewed, ["e4", "e5"], "good");
    reviewed = review(reviewed, ["e4", "c5"], "good");
    expect(pickDueLine(reviewed, NOW)).toBeNull();
    expect(pickDueLine(reviewed, TOMORROW)).toBeNull();

    const nextDue = node(reviewed, []).review!.dueAt;
    expect(pickDueLine(reviewed, nextDue, () => 0)).toEqual(A);
  });

  it("returns null for an empty repertoire", () => {
    expect(pickDueLine(createRepertoire("rep-2", "Vide", "white"), NOW)).toBeNull();
  });
});

describe("recordReview", () => {
  it("creates the card of a new position", () => {
    const reviewed = review(BLACK, ["e4"], "good");
    const card = node(reviewed, ["e4"]).review!;
    expect(card.reps).toBe(1);
    expect(card.lastReviewAt).toEqual(NOW);
    expect(card.dueAt > endOfDay(NOW)).toBe(true);
  });

  it("does not change the original repertoire nor the other nodes", () => {
    const reviewed = review(BLACK, ["e4"], "good");
    expect(node(BLACK, ["e4"]).review).toBeUndefined();
    expect(node(reviewed, ["e4", "e5", "Nf3"]).review).toBeUndefined();
    expect(node(reviewed, ["e4", "c5"])).toBe(node(BLACK, ["e4", "c5"]));
  });

  it("gives a shorter interval to hard than to good", () => {
    const hard = node(review(BLACK, ["e4"], "hard"), ["e4"]).review!;
    const good = node(review(BLACK, ["e4"], "good"), ["e4"]).review!;
    expect(hard.dueAt < good.dueAt).toBe(true);
  });

  it("reviews a failed card again the same day", () => {
    const failed = review(BLACK, ["e4"], "again");
    const again = review(failed, ["e4"], "good", LATER_TODAY);
    expect(node(again, ["e4"]).review!.reps).toBe(2);
  });

  it("leaves a card that is not due unchanged", () => {
    const reviewed = review(BLACK, ["e4"], "good");
    expect(review(reviewed, ["e4"], "again", TOMORROW)).toBe(reviewed);
  });

  it("ignores a position without card", () => {
    expect(review(BLACK, [], "good")).toBe(BLACK);
    expect(review(BLACK, ["e4", "c5"], "good")).toBe(BLACK);
  });

  it("returns null for a path that does not exist", () => {
    expect(recordReview(BLACK, ["d4"], "good", NOW, scheduler)).toBeNull();
  });
});
