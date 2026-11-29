import { describe, expect, it } from "vitest";
import { PromotionPiece } from "./game";
import {
  addMove,
  addMoveBySan,
  createRepertoire,
  deleteBranch,
  findNode,
  lineAt,
  listLines,
  MovePath,
  positionsWithSeveralMoves,
  renameRepertoire,
  Repertoire,
  setCommentIfMissing,
} from "./repertoire";

type MoveInput = [from: string, to: string, promotion?: PromotionPiece];

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Plays the moves one after the other, starting under the node at `path`. */
function addLine(
  repertoire: Repertoire,
  path: MovePath,
  ...moves: MoveInput[]
): Repertoire {
  let current = { repertoire, path };
  for (const [from, to, promotion] of moves) {
    const next = addMove(current.repertoire, current.path, from, to, promotion);
    if (!next) throw new Error(`Cannot add ${from}-${to} in test`);
    current = next;
  }
  return current.repertoire;
}

/** Freezes the whole tree: any mutation then throws an error. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function empty(): Repertoire {
  return createRepertoire("rep-1", "Italian", "white");
}

/** 1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 (2... d6) */
function sample(): Repertoire {
  let repertoire = addLine(empty(), [], ["e2", "e4"], ["e7", "e5"], ["g1", "f3"], ["b8", "c6"]);
  repertoire = addLine(repertoire, ["e4", "e5", "Nf3"], ["d7", "d6"]);
  repertoire = addLine(repertoire, ["e4"], ["c7", "c5"], ["g1", "f3"]);
  return deepFreeze(repertoire);
}

describe("renameRepertoire", () => {
  it("trims the name and keeps the id, the color and the moves", () => {
    const repertoire = sample();
    const renamed = renameRepertoire(repertoire, "  Giuoco Piano ");
    expect(renamed).toEqual({ ...repertoire, name: "Giuoco Piano" });
    expect(renamed?.root).toBe(repertoire.root);
  });

  it("refuses an empty or blank name", () => {
    expect(renameRepertoire(sample(), "")).toBeNull();
    expect(renameRepertoire(sample(), "   ")).toBeNull();
  });
});

describe("createRepertoire", () => {
  it("starts from the initial position with no moves", () => {
    expect(createRepertoire("rep-1", "Caro-Kann", "black")).toEqual({
      id: "rep-1",
      name: "Caro-Kann",
      color: "black",
      root: { san: "", fen: START_FEN, children: [] },
    });
  });
});

describe("addMove", () => {
  it("adds the move under the node with its SAN and FEN", () => {
    const result = addMove(empty(), [], "e2", "e4");

    expect(result?.path).toEqual(["e4"]);
    expect(result?.repertoire.root.children).toEqual([
      {
        san: "e4",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        children: [],
      },
    ]);
  });

  it("plays from the position of the node, including the side to move", () => {
    const result = addMove(sample(), ["e4"], "e7", "e6");

    expect(result?.path).toEqual(["e4", "e6"]);
    expect(findNode(result!.repertoire.root, ["e4", "e6"])?.fen).toBe(
      "rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    );
  });

  it("creates a variation next to the existing moves", () => {
    const result = addMove(sample(), ["e4"], "e7", "e6");
    const node = findNode(result!.repertoire.root, ["e4"]);

    expect(node?.children.map((child) => child.san)).toEqual(["e5", "c5", "e6"]);
  });

  it("does not add a move that already exists", () => {
    const repertoire = sample();
    const result = addMove(repertoire, ["e4"], "e7", "e5");

    expect(result?.repertoire).toBe(repertoire);
    expect(result?.path).toEqual(["e4", "e5"]);
  });

  it("does not modify the original repertoire", () => {
    const repertoire = sample();
    const before = structuredClone(repertoire);

    addMove(repertoire, ["e4", "e5"], "f1", "c4");

    expect(repertoire).toEqual(before);
  });

  it("shares the branches it did not change", () => {
    const repertoire = sample();
    const result = addMove(repertoire, ["e4", "e5"], "f1", "c4");
    const sicilian = (r: Repertoire) => findNode(r.root, ["e4", "c5"]);

    expect(sicilian(result!.repertoire)).toBe(sicilian(repertoire));
  });

  it.each<MoveInput>([
    ["e2", "e4"], // White's pawn, but it is Black to move
    ["e7", "e4"], // pawn cannot advance three squares
    ["e5", "e6"], // empty square
  ])("rejects the illegal move %s-%s", (from, to) => {
    expect(addMove(sample(), ["e4"], from, to)).toBeNull();
  });

  it("rejects a path that does not exist", () => {
    expect(addMove(sample(), ["d4"], "d7", "d5")).toBeNull();
    expect(addMove(sample(), ["e4", "e5", "Bc4"], "g8", "f6")).toBeNull();
  });
});

describe("addMoveBySan", () => {
  it("adds the same node as addMove", () => {
    const bySan = addMoveBySan(sample(), ["e4", "e5"], "Bc4");
    const bySquares = addMove(sample(), ["e4", "e5"], "f1", "c4");

    expect(bySan).toEqual(bySquares);
  });

  it("reuses a move already present, matched by its canonical SAN", () => {
    const repertoire = sample();
    const result = addMoveBySan(repertoire, ["e4", "e5"], "Ngf3");

    expect(result?.repertoire).toBe(repertoire);
    expect(result?.path).toEqual(["e4", "e5", "Nf3"]);
  });

  it("rejects an illegal move and a path that does not exist", () => {
    expect(addMoveBySan(sample(), ["e4"], "e4")).toBeNull();
    expect(addMoveBySan(sample(), ["d4"], "d5")).toBeNull();
  });
});

describe("setCommentIfMissing", () => {
  it("sets a trimmed comment on the node, the root included", () => {
    const onMove = setCommentIfMissing(sample(), ["e4", "c5"], "  Sicilian ");
    const onRoot = setCommentIfMissing(sample(), [], "Start");

    expect(findNode(onMove!.root, ["e4", "c5"])?.comment).toBe("Sicilian");
    expect(onRoot?.root.comment).toBe("Start");
  });

  it("keeps an existing comment", () => {
    const first = setCommentIfMissing(sample(), ["e4"], "Best by test")!;
    const second = setCommentIfMissing(first, ["e4"], "Other");

    expect(second).toBe(first);
  });

  it("ignores an empty comment", () => {
    const repertoire = sample();

    expect(setCommentIfMissing(repertoire, ["e4"], "   ")).toBe(repertoire);
  });

  it("returns null for a path that does not exist", () => {
    expect(setCommentIfMissing(sample(), ["d4"], "x")).toBeNull();
  });
});

describe("positionsWithSeveralMoves", () => {
  it("ignores several moves for the opponent", () => {
    // 1... e5 and 1... c5 are Black moves in a White repertoire.
    expect(positionsWithSeveralMoves(sample())).toEqual([]);
  });

  it("lists the positions where the repertoire's side has two moves", () => {
    const white = addLine(sample(), ["e4", "e5"], ["f1", "c4"]);
    const black = { ...sample(), color: "black" as const };

    expect(positionsWithSeveralMoves(white)).toEqual([["e4", "e5"]]);
    expect(positionsWithSeveralMoves(black)).toEqual([
      ["e4"],
      ["e4", "e5", "Nf3"],
    ]);
  });
});

describe("findNode", () => {
  it("returns the root for an empty path", () => {
    const repertoire = sample();

    expect(findNode(repertoire.root, [])).toBe(repertoire.root);
  });

  it("follows the moves down to the node", () => {
    const node = findNode(sample().root, ["e4", "e5", "Nf3", "d6"]);

    expect(node?.san).toBe("d6");
    expect(node?.children).toEqual([]);
  });

  it.each<[string, MovePath]>([
    ["first move", ["d4"]],
    ["middle move", ["e4", "e6", "Nf3"]],
    ["move past a leaf", ["e4", "c5", "Nf3", "d6"]],
  ])("returns null when the %s is missing", (_, path) => {
    expect(findNode(sample().root, path)).toBeNull();
  });
});

describe("lineAt", () => {
  it("has no moves at the root", () => {
    expect(lineAt(sample().root, [])).toEqual({ startFen: START_FEN, moves: [] });
  });

  it("starts from the position of the root", () => {
    const root = { san: "", fen: "4k3/8/8/8/8/8/8/4K3 b - - 0 12", children: [] };

    expect(lineAt(root, [])?.startFen).toBe(root.fen);
  });

  it("lists the moves of the path with their SAN and FEN, in order", () => {
    const repertoire = sample();
    const line = lineAt(repertoire.root, ["e4", "e5", "Nf3"]);

    expect(line?.moves).toEqual([
      { san: "e4", fen: findNode(repertoire.root, ["e4"])?.fen },
      { san: "e5", fen: findNode(repertoire.root, ["e4", "e5"])?.fen },
      { san: "Nf3", fen: findNode(repertoire.root, ["e4", "e5", "Nf3"])?.fen },
    ]);
  });

  it("follows only the branch of the path", () => {
    const line = lineAt(sample().root, ["e4", "c5", "Nf3"]);

    expect(line?.moves.map((move) => move.san)).toEqual(["e4", "c5", "Nf3"]);
  });

  it("returns null for a path that does not exist", () => {
    expect(lineAt(sample().root, ["d4"])).toBeNull();
    expect(lineAt(sample().root, ["e4", "e5", "Bc4"])).toBeNull();
  });
});

describe("listLines", () => {
  it("is empty for an empty repertoire", () => {
    expect(listLines(empty().root)).toEqual([]);
  });

  it("lists a single line", () => {
    const repertoire = addLine(empty(), [], ["e2", "e4"], ["e7", "e5"]);

    expect(listLines(repertoire.root)).toEqual([["e4", "e5"]]);
  });

  it("lists every line down to a leaf, in the order they were added", () => {
    expect(listLines(sample().root)).toEqual([
      ["e4", "e5", "Nf3", "Nc6"],
      ["e4", "e5", "Nf3", "d6"],
      ["e4", "c5", "Nf3"],
    ]);
  });
});

describe("deleteBranch", () => {
  it("removes the node and everything below it", () => {
    const result = deleteBranch(sample(), ["e4", "e5"]);

    expect(listLines(result!.root)).toEqual([["e4", "c5", "Nf3"]]);
  });

  it("turns the parent into a leaf when its only child is removed", () => {
    const result = deleteBranch(sample(), ["e4", "c5", "Nf3"]);

    expect(listLines(result!.root)).toContainEqual(["e4", "c5"]);
  });

  it("does not modify the original repertoire", () => {
    const repertoire = sample();
    const before = structuredClone(repertoire);

    deleteBranch(repertoire, ["e4", "e5", "Nf3"]);

    expect(repertoire).toEqual(before);
  });

  it("refuses to delete the root", () => {
    expect(deleteBranch(sample(), [])).toBeNull();
  });

  it("returns null for a path that does not exist", () => {
    expect(deleteBranch(sample(), ["d4"])).toBeNull();
    expect(deleteBranch(sample(), ["e4", "e5", "Bc4"])).toBeNull();
  });
});
