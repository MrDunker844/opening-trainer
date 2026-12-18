import { beforeAll, describe, expect, it } from "vitest";
import { moveSquares, PromotionPiece } from "./game";
import {
  addMove,
  createRepertoire,
  findNode,
  listLines,
  MovePath,
  Repertoire,
  RepertoireColor,
  setCommentIfMissing,
} from "./repertoire";
import {
  createReviewScheduler,
  dueCount,
  endOfDay,
  ReviewCard,
  ReviewGrade,
  ReviewScheduler,
} from "./review";
import {
  currentComments,
  FAILURES_BEFORE_SOLUTION,
  Grading,
  nextLine,
  nextReviewLine,
  playBotMove,
  playUserMove,
  roundProgress,
  startReview,
  startTraining,
  TrainingSession,
  UserMoveResult,
} from "./training";

type MoveInput = [from: string, to: string, promotion?: PromotionPiece];

/** Never swaps in a shuffle (lines keep their order) and picks the last item. */
const inOrder = () => 0.999;

/** Returns the given numbers one after the other. */
function sequence(...values: number[]): () => number {
  let next = 0;
  return () => {
    if (next >= values.length) throw new Error("No random number left in test");
    return values[next++];
  };
}

/** Pseudo-random generator that always gives the same numbers for a seed. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Freezes everything: any mutation then throws an error. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** The invariant of a session: the target line goes through the current node. */
function expectOnTarget(session: TrainingSession): void {
  expect(session.target.slice(0, session.path.length)).toEqual(session.path);
}

/** Applied to every session returned by the helpers below. */
function checked(session: TrainingSession | null): TrainingSession {
  if (!session) throw new Error("No session in test");
  expectOnTarget(session);
  return deepFreeze(session);
}

function start(
  repertoire: Repertoire,
  random: () => number = inOrder,
): TrainingSession {
  return checked(startTraining(repertoire, random));
}

function bot(session: TrainingSession): TrainingSession {
  return checked(playBotMove(session));
}

function user(
  session: TrainingSession,
  [from, to, promotion]: MoveInput,
  random: () => number = inOrder,
  grading?: Grading,
): UserMoveResult {
  const result = playUserMove(session, from, to, promotion, random, grading);
  if (!result) throw new Error(`Not the user's turn for ${from}-${to}`);
  checked(result.session);
  return result;
}

function next(
  session: TrainingSession,
  random: () => number = inOrder,
): TrainingSession {
  return checked(nextLine(session, random));
}

/** Follows the target line, for both sides, until the line is over. */
function finishLine(
  session: TrainingSession,
  grading?: Grading,
): TrainingSession {
  let current = session;
  while (current.phase !== "line-over") {
    if (current.phase === "bot") {
      current = bot(current);
      continue;
    }
    const node = findNode(current.repertoire.root, current.path)!;
    const squares = moveSquares(node.fen, current.target[current.path.length])!;
    current = user(current, [squares.from, squares.to], inOrder, grading).session;
  }
  return current;
}

function build(
  color: RepertoireColor,
  lines: MoveInput[][],
  startFen?: string,
): Repertoire {
  let repertoire = createRepertoire("rep-1", "Test", color);
  if (startFen) {
    repertoire = {
      ...repertoire,
      root: { san: "", fen: startFen, children: [] },
    };
  }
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

const E4: MoveInput = ["e2", "e4"];
const E5: MoveInput = ["e7", "e5"];
const C5: MoveInput = ["c7", "c5"];
const NF3: MoveInput = ["g1", "f3"];
const BC4: MoveInput = ["f1", "c4"];
const NC6: MoveInput = ["b8", "c6"];
const D6: MoveInput = ["d7", "d6"];

// The four lines of the White repertoire, in the order of `listLines`.
const A = ["e4", "e5", "Nf3", "Nc6"];
const B = ["e4", "e5", "Nf3", "d6"];
const C = ["e4", "e5", "Bc4", "Nc6"];
/** The only line that ends on a move of the user. */
const D = ["e4", "c5", "Nf3"];

const white = build("white", [
  [E4, E5, NF3, NC6],
  [E4, E5, NF3, D6],
  [E4, E5, BC4, NC6],
  [E4, C5, NF3],
]);

const black = build("black", [
  [E4, ["c7", "c6"], ["d2", "d4"], ["d7", "d5"]],
  [["d2", "d4"], ["d7", "d5"]],
]);

/** White to move after 1. e4 e5, with the line A as target. */
function afterE5(): TrainingSession {
  return bot(user(start(white), E4).session);
}

describe("startTraining", () => {
  it("starts at the initial position, aiming at the first shuffled line", () => {
    expect(listLines(white.root)).toEqual([A, B, C, D]);
    expect(start(white)).toEqual({
      mode: "free",
      repertoire: white,
      queue: [A, B, C, D],
      target: A,
      path: [],
      phase: "user",
      failures: 0,
      solutions: [],
      newRound: false,
    });
  });

  it("shuffles the lines with the random numbers it is given", () => {
    const session = start(white, sequence(0.999, 0, 0.999));

    expect(session.queue).toEqual([C, B, A, D]);
    expect(session.target).toEqual(C);
  });

  it("uses Math.random by default", () => {
    const session = checked(startTraining(white));

    expect([...session.queue].sort()).toEqual([A, B, C, D].sort());
  });

  it("returns null for a repertoire without moves", () => {
    const empty = createRepertoire("rep-2", "Empty", "white");

    expect(startTraining(empty, inOrder)).toBeNull();
  });
});

describe("a Black repertoire", () => {
  it("lets the bot play the first move of the target line", () => {
    const session = start(black);
    expect(session.phase).toBe("bot");

    const afterBot = bot(session);
    expect(afterBot.path).toEqual(["e4"]);
    expect(afterBot.phase).toBe("user");

    const result = user(afterBot, ["c7", "c6"]);
    expect(result.outcome).toBe("correct");
    expect(result.session.phase).toBe("bot");
  });

  it("makes the bot follow the target when it has several moves", () => {
    const session = start(black, sequence(0));

    expect(bot(session).path).toEqual(["d4"]);
  });

  it("can end a line on the first move of the bot", () => {
    const session = bot(start(build("black", [[E4]])));

    expect(session.phase).toBe("line-over");
    expect(session.queue).toEqual([]);
  });
});

describe("a correct move", () => {
  it("keeps the target when it is the expected move", () => {
    const session = afterE5();
    const result = user(session, NF3);

    expect(result.outcome).toBe("correct");
    expect(result.session.path).toEqual(["e4", "e5", "Nf3"]);
    expect(result.session.target).toBe(session.target);
    expect(result.session.queue).toBe(session.queue);
    expect(result.session.phase).toBe("bot");
  });

  it("aims at an unseen line when another prepared move is played", () => {
    const result = user(afterE5(), BC4);

    expect(result.outcome).toBe("correct");
    expect(result.session.target).toEqual(C);
    expect(result.session.queue).toEqual([A, B, C, D]);
    expect(bot(result.session).path).toEqual(C);
  });

  it("takes the first unseen line in the order of the queue", () => {
    // Queue C, B, A, D: after Nf3, B comes before A.
    const session = start(white, sequence(0.999, 0, 0.999));
    const atNf3 = bot(user(session, E4).session);

    expect(user(atNf3, NF3).session.target).toEqual(B);
  });

  it.each([
    [0, A],
    [0.999, B],
  ])("picks a seen line at random (%d) if none is unseen", (value, line) => {
    const afterA = next(finishLine(start(white)));
    const afterB = next(finishLine(afterA));
    expect(afterB.target).toEqual(C);
    const atE5 = bot(user(afterB, E4).session);

    const result = user(atE5, NF3, sequence(value));

    expect(result.session.target).toEqual(line);
    expect(result.session.queue).toEqual([C, D]);
  });

  it("leaves the queue unchanged when a seen line is played to its end", () => {
    const afterA = next(finishLine(start(white)));
    const afterB = next(finishLine(afterA));
    expect(afterB.target).toEqual(C);
    const atE5 = bot(user(afterB, E4).session);

    const finished = bot(user(atE5, NF3, sequence(0)).session);

    expect(finished.phase).toBe("line-over");
    expect(finished.path).toEqual(A);
    expect(finished.queue).toEqual([C, D]);
    // The line first aimed at is still to be seen, and comes next.
    expect(next(finished).target).toEqual(C);
  });
});

describe("a wrong move", () => {
  it("is counted and leaves the position unchanged", () => {
    const session = start(white);
    const result = user(session, ["d2", "d4"]);

    expect(result.outcome).toBe("wrong");
    expect(result.session).toEqual({ ...session, failures: 1 });
  });

  /** Two wrong moves for White, on the first or the second move. */
  function failTwice(session: TrainingSession): TrainingSession {
    return user(user(session, ["d2", "d3"]).session, ["a2", "a3"]).session;
  }

  it("shows no solution after one failure", () => {
    const once = user(afterE5(), ["d2", "d4"]).session;

    expect(once.solutions).toEqual([]);
  });

  it("shows the only prepared move after two failures", () => {
    const failed = failTwice(start(white));

    expect(failed.failures).toBe(2);
    expect(failed.solutions).toEqual([{ san: "e4", from: "e2", to: "e4" }]);
    expect(failed.path).toEqual([]);
  });

  it("shows every prepared move of the position", () => {
    expect(failTwice(afterE5()).solutions).toEqual([
      { san: "Nf3", from: "g1", to: "f3" },
      { san: "Bc4", from: "f1", to: "c4" },
    ]);
  });

  it("puts the move of the target line first", () => {
    // Queue C, B, A, D: the target plays Bc4, second in the tree.
    const session = start(white, sequence(0.999, 0, 0.999));
    const atE5 = bot(user(session, E4).session);

    expect(failTwice(atE5).solutions.map((solution) => solution.san)).toEqual([
      "Bc4",
      "Nf3",
    ]);
  });

  it("keeps the order of the tree after the move of the target", () => {
    const three = build("white", [[E4], [["d2", "d4"]], [["c2", "c4"]]]);
    // Queue d4, e4, c4.
    const session = start(three, sequence(0.999, 0));

    const failed = user(
      user(session, ["a2", "a3"]).session,
      ["h2", "h3"],
    ).session;

    expect(failed.solutions.map((solution) => solution.san)).toEqual([
      "d4",
      "e4",
      "c4",
    ]);
  });

  it("keeps the solution on further failures", () => {
    let session = start(white);
    for (const move of [["d2", "d4"], ["c2", "c4"], ["a2", "a3"]] as MoveInput[]) {
      session = user(session, move).session;
    }

    expect(session.failures).toBe(FAILURES_BEFORE_SOLUTION + 1);
    expect(session.solutions).toEqual([{ san: "e4", from: "e2", to: "e4" }]);
  });

  it.each<[string, MoveInput]>([
    ["the solution", NF3],
    ["another prepared move", BC4],
  ])("is forgotten once %s is played", (_, move) => {
    const failed = user(
      user(afterE5(), ["d2", "d4"]).session,
      ["b1", "c3"],
    ).session;

    const result = user(failed, move);

    expect(result.outcome).toBe("correct");
    expect(result.session.failures).toBe(0);
    expect(result.session.solutions).toEqual([]);
  });

  it("does not count towards the next position", () => {
    const failed = user(start(white), ["d2", "d4"]).session;
    const atE5 = bot(user(failed, E4).session);

    expect(user(atE5, ["d2", "d4"]).session.failures).toBe(1);
    expect(user(atE5, ["d2", "d4"]).session.solutions).toEqual([]);
  });
});

describe("an illegal move", () => {
  it.each<MoveInput>([
    ["e2", "e5"], // pawn cannot advance three squares
    ["e7", "e5"], // not White's piece
    ["e4", "e5"], // empty square
  ])("%s-%s is refused and not counted", (from, to) => {
    const failed = user(start(white), ["d2", "d4"]).session;

    const result = user(failed, [from, to]);

    expect(result.outcome).toBe("illegal");
    expect(result.session).toBe(failed);
  });

  it("includes a promotion without a piece", () => {
    const promotion = build(
      "white",
      [[["a7", "a8", "q"]]],
      "7k/P7/8/8/8/8/8/K7 w - - 0 1",
    );
    const session = start(promotion);

    expect(user(session, ["a7", "a8"]).outcome).toBe("illegal");
    expect(user(session, ["a7", "a8", "n"]).outcome).toBe("wrong");
    expect(user(session, ["a7", "a8", "q"]).outcome).toBe("correct");
  });
});

describe("the end of a line", () => {
  it("can come from a move of the bot: the line leaves the queue", () => {
    const atNf3 = user(afterE5(), NF3).session;

    const finished = bot(atNf3);

    expect(finished.phase).toBe("line-over");
    expect(finished.path).toEqual(A);
    expect(finished.queue).toEqual([B, C, D]);
  });

  it("can come from a move of the user: the line leaves the queue", () => {
    // Queue D, B, C, A.
    const session = start(white, sequence(0, 0.999, 0.999));
    const atC5 = bot(user(session, E4).session);

    const finished = user(atC5, NF3).session;

    expect(finished.phase).toBe("line-over");
    expect(finished.path).toEqual(D);
    expect(finished.queue).toEqual([B, C, A]);
  });

  it("waits for nextLine before starting again", () => {
    const finished = finishLine(start(white));

    expect(playBotMove(finished)).toBeNull();
    expect(playUserMove(finished, "e2", "e4")).toBeNull();
    expect(next(finished)).toEqual({
      mode: "free",
      repertoire: white,
      queue: [B, C, D],
      target: B,
      path: [],
      phase: "user",
      failures: 0,
      solutions: [],
      newRound: false,
    });
  });
});

describe("leftTarget", () => {
  it("is false for the move of the target line", () => {
    expect(user(afterE5(), NF3).leftTarget).toBe(false);
  });

  it("is true for another prepared move", () => {
    expect(user(afterE5(), BC4).leftTarget).toBe(true);
  });

  it("is true when another prepared move follows the solution", () => {
    const once = user(afterE5(), ["d2", "d4"]).session;
    const twice = user(once, ["b1", "c3"]).session;

    expect(user(twice, BC4).leftTarget).toBe(true);
  });

  it.each<MoveInput>([
    ["d2", "d4"], // not prepared
    ["e4", "e6"], // illegal
  ])("is false for the refused move %s-%s", (from, to) => {
    expect(user(afterE5(), [from, to]).leftTarget).toBe(false);
  });
});

describe("currentComments", () => {
  /** The white repertoire with each given node commented by its path. */
  function commented(repertoire: Repertoire, ...paths: MovePath[]): Repertoire {
    return paths.reduce(
      (current, path) =>
        setCommentIfMissing(current, path, path.join(" ") || "start")!,
      repertoire,
    );
  }

  const whiteComments = commented(
    white,
    [],
    ["e4"],
    ["e4", "e5"],
    ["e4", "e5", "Nf3"],
    A,
  );

  it("shows the comment of the initial position before the first move", () => {
    expect(currentComments(start(whiteComments))).toEqual(["start"]);
  });

  it("shows the comment of the user's move while the bot answers", () => {
    const afterE4 = user(start(whiteComments), E4).session;

    expect(currentComments(afterE4)).toEqual(["e4"]);
  });

  it("keeps it after the answer, followed by the comment of the answer", () => {
    const atE5 = bot(user(start(whiteComments), E4).session);

    expect(currentComments(atE5)).toEqual(["e4", "e4 e5"]);
  });

  it("drops them once the user plays again", () => {
    const atE5 = bot(user(start(whiteComments), E4).session);

    expect(currentComments(user(atE5, NF3).session)).toEqual(["e4 e5 Nf3"]);
  });

  it("does not change after a wrong move", () => {
    const atE5 = bot(user(start(whiteComments), E4).session);
    const failed = user(atE5, ["d2", "d4"]).session;

    expect(currentComments(failed)).toEqual(["e4", "e4 e5"]);
  });

  it("shows both on a line ending on a move of the bot", () => {
    const finished = finishLine(start(whiteComments));

    // Nf3 (the user's last move) then Nc6, which ends the line A.
    expect(currentComments(finished)).toEqual(["e4 e5 Nf3", A.join(" ")]);
  });

  it("skips the moves without a comment", () => {
    const repertoire = commented(white, ["e4", "e5"]);
    const atE5 = bot(user(start(repertoire), E4).session);

    expect(currentComments(start(repertoire))).toEqual([]);
    expect(currentComments(atE5)).toEqual(["e4 e5"]);
  });

  it("starts at the initial position until a Black user has moved", () => {
    const repertoire = commented(black, [], ["e4"], ["e4", "c6"]);
    const atE4 = bot(start(repertoire));

    expect(currentComments(atE4)).toEqual(["start", "e4"]);
    expect(currentComments(user(atE4, ["c7", "c6"]).session)).toEqual([
      "e4 c6",
    ]);
  });
});

describe("roundProgress", () => {
  it("counts the lines seen in the current round", () => {
    const session = start(white);
    expect(roundProgress(session)).toEqual({ done: 0, total: 4 });

    const afterA = finishLine(session);
    expect(roundProgress(afterA)).toEqual({ done: 1, total: 4 });
    expect(roundProgress(next(afterA))).toEqual({ done: 1, total: 4 });
  });

  it("does not count a line seen before", () => {
    const afterA = next(finishLine(start(white)));
    const afterB = next(finishLine(afterA));
    const atE5 = bot(user(afterB, E4).session);

    const replayed = bot(user(atE5, NF3, sequence(0)).session);

    expect(roundProgress(replayed)).toEqual({ done: 2, total: 4 });
  });

  it("starts again from zero with a new round", () => {
    const single = build("white", [[E4, E5]]);
    const finished = finishLine(start(single));
    expect(roundProgress(finished)).toEqual({ done: 1, total: 1 });

    expect(roundProgress(next(finished))).toEqual({ done: 0, total: 1 });
  });
});

describe("newRound", () => {
  it("is true during the whole first line of a new round only", () => {
    let session = start(white);
    for (let line = 0; line < 4; line += 1) {
      session = finishLine(session);
      expect(session.newRound).toBe(false);
      session = next(session);
    }

    expect(session.newRound).toBe(true);
    const finished = finishLine(session);
    expect(finished.newRound).toBe(true);
    expect(next(finished).newRound).toBe(false);
  });
});

describe("rounds", () => {
  /** Plays a whole round of the White repertoire, in the order of the lines. */
  function endOfRound(): TrainingSession {
    let session = finishLine(start(white));
    while (session.queue.length > 0) session = finishLine(next(session));
    return session;
  }

  it("does not start a new round with the line just played", () => {
    const finished = endOfRound();
    expect(finished.path).toEqual(D);

    // The shuffle gives D, B, C, A: D is then swapped with the second line.
    const session = next(finished, sequence(0, 0.999, 0.999, 0));

    expect(session.queue).toEqual([B, D, C, A]);
    expect(session.target).toEqual(B);
  });

  it("keeps a shuffle that starts with another line", () => {
    expect(next(endOfRound()).queue).toEqual([A, B, C, D]);
  });

  it.each([1, 2, 3, 42, 1234, 98765])(
    "sees every line once per round (seed %d)",
    (seed) => {
      const random = seeded(seed);
      let session = start(white, random);
      const played: MovePath[] = [];

      for (let line = 0; line < 20; line += 1) {
        session = finishLine(session);
        played.push(session.path);
        session = next(session, random);
      }

      for (let first = 0; first < played.length; first += 4) {
        const round = played.slice(first, first + 4);
        expect([...round].sort()).toEqual([A, B, C, D].sort());
        if (first > 0) expect(round[0]).not.toEqual(played[first - 1]);
      }
    },
  );

  it("replays the only line of a repertoire", () => {
    const single = build("white", [[E4, E5]]);
    const finished = finishLine(start(single));
    expect(finished.queue).toEqual([]);

    const again = next(finished);

    expect(again.queue).toEqual([["e4", "e5"]]);
    expect(again.target).toEqual(["e4", "e5"]);
    expect(again.path).toEqual([]);
  });
});

describe("an action out of turn", () => {
  it("returns null on the user's turn", () => {
    const session = start(white);

    expect(playBotMove(session)).toBeNull();
    expect(nextLine(session)).toBeNull();
  });

  it("returns null on the bot's turn", () => {
    const session = start(black);

    expect(playUserMove(session, "e7", "e5")).toBeNull();
    expect(nextLine(session)).toBeNull();
  });
});

describe("review mode", () => {
  const NOW = new Date("2026-12-18T10:00:00Z");
  let scheduler: ReviewScheduler;
  let grading: Grading;

  beforeAll(async () => {
    scheduler = await createReviewScheduler();
    grading = { scheduler, now: NOW };
  });

  /** Picks the first of the lines with the most due positions. */
  const first = () => 0;

  function review(repertoire: Repertoire = white): TrainingSession {
    return checked(startReview(repertoire, NOW, first));
  }

  function cardAt(session: TrainingSession, path: MovePath): ReviewCard | undefined {
    return findNode(session.repertoire.root, path)?.review;
  }

  /** The card a position new before `NOW` gets with this grade. */
  function expected(grade: ReviewGrade): ReviewCard {
    return scheduler.review(undefined, grade, NOW);
  }

  function withoutId(card: ReviewCard | undefined) {
    expect(card).toBeDefined();
    const { cardId: _ignored, ...rest } = card!;
    return rest;
  }

  it("starts on the line with the most due positions", () => {
    // A, B, C and D all have two positions of the user: the first is picked.
    expect(review()).toEqual({
      mode: "review",
      repertoire: white,
      queue: [],
      target: A,
      path: [],
      phase: "user",
      failures: 0,
      solutions: [],
      newRound: false,
    });
  });

  it("starts with the bot in a Black repertoire", () => {
    expect(review(black).phase).toBe("bot");
  });

  it("returns null when nothing is due", () => {
    const empty = createRepertoire("rep-2", "Empty", "white");
    expect(startReview(empty, NOW, first)).toBeNull();
  });

  it("grades a move played without failure as good", () => {
    const { session } = user(review(), E4, inOrder, grading);

    expect(withoutId(cardAt(session, []))).toEqual(withoutId(expected("good")));
    expect(cardAt(session, [])!.dueAt > endOfDay(NOW)).toBe(true);
  });

  it("grades a move played after one failure as hard", () => {
    const failed = user(review(), ["d2", "d4"]).session;
    const { session } = user(failed, E4, inOrder, grading);

    expect(withoutId(cardAt(session, []))).toEqual(withoutId(expected("hard")));
  });

  it("grades a move played after the solution as again", () => {
    let session = review();
    for (let i = 0; i < FAILURES_BEFORE_SOLUTION; i += 1) {
      session = user(session, ["d2", "d4"]).session;
    }
    expect(session.solutions).not.toEqual([]);
    session = user(session, E4, inOrder, grading).session;

    expect(withoutId(cardAt(session, []))).toEqual(withoutId(expected("again")));
  });

  it("records nothing without grading", () => {
    const { session } = user(review(), E4);
    expect(session.repertoire).toBe(white);
  });

  it("records nothing in free mode", () => {
    const { session } = user(start(white), E4, inOrder, grading);
    expect(session.repertoire).toBe(white);
  });

  it("records nothing for a wrong move", () => {
    const { session } = user(review(), ["d2", "d4"], inOrder, grading);
    expect(session.repertoire).toBe(white);
  });

  it("does not grade again a position that is not due any more", () => {
    let session = finishLine(review(), grading);
    const card = cardAt(session, []);
    session = checked(nextReviewLine(session, NOW, first));
    session = user(session, E4, inOrder, grading).session;

    expect(cardAt(session, [])).toBe(card);
  });

  it("goes on with the line that has the most due positions left", () => {
    // Line A grades the start and 1. e4 e5: only the position after 1...c5 is
    // still due, on the line D.
    const done = finishLine(review(), grading);
    expect(dueCount(done.repertoire, NOW)).toBe(1);

    const session = checked(nextReviewLine(done, NOW, first));
    expect(session.target).toEqual(D);
    expect(session.mode).toBe("review");
    expect(session.repertoire).toBe(done.repertoire);
  });

  it("returns null once every position has been reviewed", () => {
    let session = finishLine(review(), grading);
    session = finishLine(checked(nextReviewLine(session, NOW, first)), grading);

    expect(dueCount(session.repertoire, NOW)).toBe(0);
    expect(nextReviewLine(session, NOW, first)).toBeNull();
  });

  it("brings back a position graded again on the same day", () => {
    let session = review(build("white", [[E4, E5]]));
    for (let i = 0; i < FAILURES_BEFORE_SOLUTION; i += 1) {
      session = user(session, ["d2", "d4"]).session;
    }
    session = finishLine(session, grading);

    expect(nextReviewLine(session, NOW, first)).not.toBeNull();
  });

  it("aims at the line with the most due positions when the target is left", () => {
    // X: 1. e4 e5 2. Nf3 Nc6 3. Bb5 / Y: 2. Bc4 Nf6 3. d3 / Z: 2. Bc4 Bc5.
    const X = ["e4", "e5", "Nf3", "Nc6", "Bb5"];
    const Y = ["e4", "e5", "Bc4", "Nf6", "d3"];
    const repertoire = build("white", [
      [E4, E5, NF3, NC6, ["f1", "b5"]],
      [E4, E5, BC4, ["g8", "f6"], ["d2", "d3"]],
      [E4, E5, BC4, ["f8", "c5"]],
    ]);
    let session = review(repertoire);
    expect(session.target).toEqual(X);

    session = bot(user(session, E4, inOrder, grading).session);
    // Through 2. Bc4, Y has the position after 2...Nf6 to review, Z nothing:
    // Y is the target, whatever the random number.
    const result = user(session, BC4, inOrder, grading);

    expect(result.leftTarget).toBe(true);
    expect(result.session.target).toEqual(Y);
  });

  it("refuses the actions of the other mode", () => {
    const reviewOver = finishLine(review(), grading);
    expect(nextLine(reviewOver, inOrder)).toBeNull();

    const freeOver = finishLine(start(white));
    expect(nextReviewLine(freeOver, NOW, first)).toBeNull();
  });
});
