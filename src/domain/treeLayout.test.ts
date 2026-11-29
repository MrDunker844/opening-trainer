import { describe, expect, it } from "vitest";
import {
  addMove,
  createRepertoire,
  listLines,
  MovePath,
  RepertoireNode,
} from "./repertoire";
import { layoutTree, TreeItem, TreeMove } from "./treeLayout";

/**
 * Builds a tree from lines of from-to moves such as "e2e4 e7e5 g1f3";
 * moves already in the tree are shared.
 */
function tree(...lines: string[]): RepertoireNode {
  let repertoire = createRepertoire("test", "Test", "white");

  for (const line of lines) {
    let path: MovePath = [];
    for (const move of line.split(" ")) {
      const from = move.slice(0, 2);
      const to = move.slice(2);
      const result = addMove(repertoire, path, from, to);
      if (!result) throw new Error(`Illegal move ${move} in test`);
      ({ repertoire, path } = result);
    }
  }
  return repertoire.root;
}

/** Compact text form: variations in parentheses. */
function format(items: readonly TreeItem[]): string {
  return items
    .map((item) =>
      item.kind === "move"
        ? item.number + item.san
        : item.lines.map((line) => `(${format(line)})`).join(" "),
    )
    .join(" ");
}

function allMoves(items: readonly TreeItem[]): TreeMove[] {
  return items.flatMap((item) =>
    item.kind === "move" ? [item] : item.lines.flatMap(allMoves),
  );
}

function countNodes(node: RepertoireNode): number {
  return node.children.reduce((sum, child) => sum + 1 + countNodes(child), 0);
}

describe("layoutTree", () => {
  it("is empty for an empty tree", () => {
    expect(layoutTree(tree())).toEqual([]);
  });

  it("writes a single line in order", () => {
    expect(format(layoutTree(tree("e2e4 e7e5 g1f3 b8c6")))).toBe(
      "1.e4 e5 2.Nf3 Nc6",
    );
  });

  it("shows a variation on a white move, then resumes with 2…", () => {
    const root = tree("e2e4 e7e5 g1f3 b8c6", "e2e4 e7e5 f1c4");
    expect(format(layoutTree(root))).toBe("1.e4 e5 2.Nf3 (2.Bc4) 2…Nc6");
  });

  it("shows a variation on a black move, numbered 1…", () => {
    const root = tree("e2e4 e7e5 g1f3", "e2e4 c7c5 g1f3 d7d6");
    expect(format(layoutTree(root))).toBe("1.e4 e5 (1…c5 2.Nf3 d6) 2.Nf3");
  });

  it("nests variations inside variations", () => {
    const root = tree(
      "e2e4 e7e5 g1f3",
      "e2e4 c7c5 g1f3 d7d6 d2d4",
      "e2e4 c7c5 b1c3 b8c6",
      "e2e4 c7c5 g1f3 b8c6",
    );
    expect(format(layoutTree(root))).toBe(
      "1.e4 e5 (1…c5 2.Nf3 (2.Nc3 Nc6) 2…d6 (2…Nc6) 3.d4) 2.Nf3",
    );
  });

  it("handles several first moves", () => {
    const root = tree("e2e4 e7e5", "d2d4 d7d5", "c2c4");
    expect(format(layoutTree(root))).toBe("1.e4 (1.d4 d5) (1.c4) 1…e5");
  });

  it("gives every move its path from the root", () => {
    const root = tree("e2e4 e7e5 g1f3", "e2e4 e7e5 f1c4");
    expect(allMoves(layoutTree(root)).map((move) => move.path)).toEqual([
      ["e4"],
      ["e4", "e5"],
      ["e4", "e5", "Nf3"],
      ["e4", "e5", "Bc4"],
    ]);
  });

  it("shows every move of the tree exactly once", () => {
    const root = tree(
      "e2e4 e7e5 g1f3 b8c6 f1b5",
      "e2e4 e7e5 g1f3 g8f6",
      "e2e4 e7e5 f1c4 g8f6",
      "e2e4 c7c5 g1f3 d7d6",
      "e2e4 c7c5 b1c3",
      "d2d4 d7d5 c2c4 e7e6",
      "d2d4 g8f6",
    );
    const paths = allMoves(layoutTree(root)).map((move) => move.path.join(" "));

    expect(paths).toHaveLength(countNodes(root));
    expect(new Set(paths).size).toBe(paths.length);
    for (const line of listLines(root)) {
      expect(paths).toContain(line.join(" "));
    }
  });
});
