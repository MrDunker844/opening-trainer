import { describe, expect, it } from "vitest";
import {
  currentFen,
  Game,
  isPromotion,
  moveRows,
  newGame,
  playMove,
  PromotionPiece,
  sideToMove,
} from "./game";

type MoveInput = [from: string, to: string, promotion?: PromotionPiece];

function play(game: Game, ...moves: MoveInput[]): Game {
  return moves.reduce((current, [from, to, promotion]) => {
    const next = playMove(current, from, to, promotion);
    if (!next) throw new Error(`Illegal move in test: ${from}-${to}`);
    return next;
  }, game);
}

// White pawn on a7, ready to promote.
const PROMOTION_FEN = "7k/P7/8/8/8/8/8/K7 w - - 0 1";

describe("playMove", () => {
  it("records the SAN and the resulting FEN of a legal move", () => {
    const game = play(newGame(), ["e2", "e4"]);

    expect(game.moves).toEqual([
      {
        san: "e4",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      },
    ]);
    expect(currentFen(game)).toBe(game.moves[0].fen);
    expect(sideToMove(game)).toBe("b");
  });

  it("does not modify the previous game", () => {
    const game = newGame();
    play(game, ["e2", "e4"]);

    expect(game.moves).toEqual([]);
  });

  it.each<MoveInput>([
    ["e2", "e5"], // pawn cannot advance three squares
    ["e7", "e5"], // not Black's turn
    ["f1", "c4"], // bishop blocked by a pawn
    ["e4", "e5"], // empty square
    ["e2", "e2"], // same square
  ])("rejects the illegal move %s-%s", (from, to) => {
    expect(playMove(newGame(), from, to)).toBeNull();
  });

  it("rejects a move that leaves the king in check", () => {
    // The bishop on c6 checks the king: a6 does not answer the check.
    const game = play(
      newGame(),
      ["e2", "e4"],
      ["d7", "d6"],
      ["f1", "b5"],
      ["c7", "c6"],
      ["b5", "c6"],
    );

    expect(playMove(game, "a7", "a6")).toBeNull();
  });

  it("writes castling in SAN", () => {
    const game = play(
      newGame(),
      ["e2", "e4"],
      ["e7", "e5"],
      ["g1", "f3"],
      ["b8", "c6"],
      ["f1", "c4"],
      ["f8", "c5"],
      ["e1", "g1"],
    );

    expect(game.moves.at(-1)?.san).toBe("O-O");
  });
});

describe("promotion", () => {
  it("is detected only for a pawn reaching the last rank", () => {
    expect(isPromotion(newGame(PROMOTION_FEN), "a7", "a8")).toBe(true);
    expect(isPromotion(newGame(PROMOTION_FEN), "a1", "a2")).toBe(false);
    expect(isPromotion(newGame(), "e2", "e4")).toBe(false);
  });

  it("requires a piece to be chosen", () => {
    expect(playMove(newGame(PROMOTION_FEN), "a7", "a8")).toBeNull();
  });

  it.each<[PromotionPiece, string]>([
    ["q", "a8=Q+"],
    ["r", "a8=R+"],
    ["b", "a8=B"],
    ["n", "a8=N"],
  ])("promotes to %s", (piece, san) => {
    const game = play(newGame(PROMOTION_FEN), ["a7", "a8", piece]);

    expect(game.moves[0].san).toBe(san);
  });
});

describe("moveRows", () => {
  it("is empty before the first move", () => {
    expect(moveRows(newGame())).toEqual([]);
  });

  it("pairs White and Black moves under one number", () => {
    const game = play(newGame(), ["e2", "e4"], ["e7", "e5"], ["g1", "f3"]);

    expect(moveRows(game)).toEqual([
      { number: 1, white: "e4", black: "e5" },
      { number: 2, white: "Nf3", black: null },
    ]);
  });

  it("starts with an empty White move when Black moves first", () => {
    const game = play(
      newGame("4k3/4p3/8/8/8/8/8/4K3 b - - 0 12"),
      ["e7", "e5"],
      ["e1", "e2"],
    );

    expect(moveRows(game)).toEqual([
      { number: 12, white: null, black: "e5" },
      { number: 13, white: "Ke2", black: null },
    ]);
  });
});
