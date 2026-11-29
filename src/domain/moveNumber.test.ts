import { describe, expect, it } from "vitest";
import { newGame, playMove } from "./game";
import { formatLine, moveNumberLabel } from "./moveNumber";

const START_FEN = newGame().startFen;
const AFTER_E4 = playMove(newGame(), "e2", "e4")!.moves[0].fen;
const AFTER_NF3 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";

describe("moveNumberLabel", () => {
  it("numbers a white move with a dot", () => {
    expect(moveNumberLabel(START_FEN, false)).toBe("1.");
    expect(moveNumberLabel(START_FEN, true)).toBe("1.");
  });

  it("numbers a black move only when asked", () => {
    expect(moveNumberLabel(AFTER_E4, false)).toBe("");
    expect(moveNumberLabel(AFTER_E4, true)).toBe("1…");
  });

  it("reads the move number from the position", () => {
    expect(moveNumberLabel(AFTER_NF3, true)).toBe("2…");
  });

  it("follows a custom starting position", () => {
    const fen = "4k3/8/8/8/8/8/8/4K3 b - - 0 12";
    expect(moveNumberLabel(fen, true)).toBe("12…");
  });
});

describe("formatLine", () => {
  // 1. e4 e5 2. Nf3
  const moves = (
    [
      ["e2", "e4"],
      ["e7", "e5"],
      ["g1", "f3"],
    ] as const
  ).reduce((game, [from, to]) => playMove(game, from, to)!, newGame()).moves;

  it("numbers each white move and joins the moves with spaces", () => {
    expect(formatLine(START_FEN, moves)).toBe("1. e4 e5 2. Nf3");
  });

  it("numbers a first move played by black", () => {
    expect(formatLine(AFTER_E4, moves.slice(1))).toBe("1… e5 2. Nf3");
  });

  it("gives an empty string when there is no move", () => {
    expect(formatLine(START_FEN, [])).toBe("");
  });
});
