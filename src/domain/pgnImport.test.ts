import { afterEach, describe, expect, it, vi } from "vitest";
import italianPgn from "../../docs/exemples/blancs-italienne.pgn?raw";
import caroKannPgn from "../../docs/exemples/noirs-caro-kann.pgn?raw";
import { importPgn, PgnImportResult } from "./pgnImport";
import {
  createRepertoire,
  findNode,
  listLines,
  MovePath,
  Repertoire,
  RepertoireColor,
} from "./repertoire";

/** Freezes the whole tree: any mutation then throws an error. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function empty(color: RepertoireColor = "white"): Repertoire {
  return deepFreeze(createRepertoire("rep-1", "Test", color));
}

type Success = Extract<PgnImportResult, { ok: true }>;

/** Imports and fails the test if the import is refused. */
function imported(repertoire: Repertoire, pgn: string): Success {
  const result = importPgn(repertoire, pgn);
  if (!result.ok) throw new Error(`Import refused in test: ${result.error}`);
  return result;
}

function children(repertoire: Repertoire, path: MovePath): string[] | undefined {
  return findNode(repertoire.root, path)?.children.map((child) => child.san);
}

function commentAt(repertoire: Repertoire, path: MovePath): string | undefined {
  return findNode(repertoire.root, path)?.comment;
}

describe("importPgn with the example files", () => {
  it("imports the Italian game for White", () => {
    const result = imported(empty("white"), italianPgn);

    expect(result.games).toBe(1);
    expect(result.movesAdded).toBe(39);
    expect(listLines(result.repertoire.root)).toHaveLength(3);
    expect(result.severalMoves).toEqual([]);
    expect(children(result.repertoire, ["e4", "e5", "Nf3", "Nc6", "Bc4"])).toEqual([
      "Bc5",
      "Nf6",
      "d6",
    ]);
  });

  it("imports the Caro-Kann for Black", () => {
    const result = imported(empty("black"), caroKannPgn);

    expect(result.games).toBe(1);
    expect(result.movesAdded).toBe(42);
    expect(listLines(result.repertoire.root)).toHaveLength(3);
    expect(result.severalMoves).toEqual([]);
    expect(children(result.repertoire, ["e4", "c6", "d4", "d5"])).toEqual([
      "Nc3",
      "e5",
      "exd5",
    ]);
  });

  it("keeps the name, id and color of the repertoire", () => {
    const repertoire = empty("white");
    const result = imported(repertoire, italianPgn);

    expect(result.repertoire.id).toBe(repertoire.id);
    expect(result.repertoire.name).toBe(repertoire.name);
    expect(result.repertoire.color).toBe("white");
  });
});

describe("importPgn variations", () => {
  it("reads variations nested on two levels, in the order of the PGN", () => {
    const pgn = "1. e4 e5 (1... c5 2. Nf3 (2. c3 d5) (2. Nc3) 2... d6) (1... e6) 2. Nf3 *";
    const { repertoire, movesAdded } = imported(empty("black"), pgn);

    expect(movesAdded).toBe(10);
    expect(children(repertoire, ["e4"])).toEqual(["e5", "c5", "e6"]);
    expect(children(repertoire, ["e4", "c5"])).toEqual(["Nf3", "c3", "Nc3"]);
    expect(children(repertoire, ["e4", "c5", "Nf3"])).toEqual(["d6"]);
    expect(children(repertoire, ["e4", "c5", "c3"])).toEqual(["d5"]);
    expect(children(repertoire, ["e4", "e5"])).toEqual(["Nf3"]);
  });

  it("accepts and reports several moves for the repertoire's side", () => {
    const result = imported(empty("white"), "1. e4 (1. d4 d5) 1... e5 2. Nf3 (2. Bc4) *");

    expect(children(result.repertoire, [])).toEqual(["e4", "d4"]);
    expect(result.severalMoves).toEqual([[], ["e4", "e5"]]);
  });

  it("does not duplicate a variation that repeats the main move", () => {
    const { repertoire, movesAdded } = imported(
      empty("white"),
      "1. e4 e5 2. Nf3 (2. Nf3 d6) 2... Nc6 *",
    );

    expect(movesAdded).toBe(5);
    expect(children(repertoire, ["e4", "e5"])).toEqual(["Nf3"]);
    // The main line comes first, even though the variation is written before.
    expect(children(repertoire, ["e4", "e5", "Nf3"])).toEqual(["Nc6", "d6"]);
  });
});

describe("importPgn merging", () => {
  it("merges every game of the PGN into the same repertoire", () => {
    const pgn = [
      '[Event "A"]',
      "",
      "1. e4 e5 2. Nf3 *",
      "",
      '[Event "B"]',
      "",
      "1. e4 c5 2. Nf3 *",
      "",
    ].join("\n");
    const result = imported(empty("white"), pgn);

    expect(result.games).toBe(2);
    expect(result.movesAdded).toBe(5);
    expect(listLines(result.repertoire.root)).toEqual([
      ["e4", "e5", "Nf3"],
      ["e4", "c5", "Nf3"],
    ]);
  });

  it("returns the same object when the PGN adds nothing", () => {
    const first = imported(empty("white"), italianPgn);
    const second = imported(first.repertoire, italianPgn);

    expect(second.repertoire).toBe(first.repertoire);
    expect(second.movesAdded).toBe(0);
  });

  it("keeps the existing order and comments and fills a missing comment", () => {
    const existing = deepFreeze(
      imported(empty("black"), "1. e4 {Mine} e5 2. Nf3 (2. Bc4) *").repertoire,
    );
    const result = imported(
      existing,
      "{Root} 1. d4 (1. e4 {Other} c5 (1... e5 {New on e5} 2. Nc3)) *",
    );
    const { repertoire } = result;

    expect(children(repertoire, [])).toEqual(["e4", "d4"]);
    expect(children(repertoire, ["e4"])).toEqual(["e5", "c5"]);
    expect(children(repertoire, ["e4", "e5"])).toEqual(["Nf3", "Bc4", "Nc3"]);
    expect(commentAt(repertoire, [])).toBe("Root");
    expect(commentAt(repertoire, ["e4"])).toBe("Mine");
    expect(commentAt(repertoire, ["e4", "e5"])).toBe("New on e5");
    expect(result.movesAdded).toBe(3);
  });

  it("keeps a comment set by an earlier game of the same PGN", () => {
    const { repertoire } = imported(
      empty("white"),
      "1. e4 {First} *\n\n1. e4 {Second} e5 *\n",
    );

    expect(commentAt(repertoire, ["e4"])).toBe("First");
  });
});

describe("importPgn comments and annotations", () => {
  const pgn =
    "{ Start } 1. e4 {  King pawn [%cal Ge2e4] } e5 $1 {Before 2} 2. Nf3! {} " +
    "Nc6?? {[%csl Ra1][%clk 0:01:00]} ( {Intro} 2... d6 {Philidor} ) *";

  it("keeps the comments, trimmed, and joins those before and after a move", () => {
    const { repertoire } = imported(empty("white"), pgn);

    expect(commentAt(repertoire, [])).toBe("Start");
    expect(commentAt(repertoire, ["e4"])).toBe("King pawn");
    expect(commentAt(repertoire, ["e4", "e5"])).toBe("Before 2");
    expect(commentAt(repertoire, ["e4", "e5", "Nf3", "d6"])).toBe("Intro Philidor");
  });

  it("ignores empty comments, arrows and clocks", () => {
    const { repertoire } = imported(empty("white"), pgn);

    expect(findNode(repertoire.root, ["e4", "e5", "Nf3"])).not.toHaveProperty("comment");
    expect(findNode(repertoire.root, ["e4", "e5", "Nf3", "Nc6"])).not.toHaveProperty(
      "comment",
    );
  });

  it("drops the annotations from the moves", () => {
    const { repertoire } = imported(empty("white"), pgn);

    expect(listLines(repertoire.root)).toEqual([
      ["e4", "e5", "Nf3", "Nc6"],
      ["e4", "e5", "Nf3", "d6"],
    ]);
  });
});

describe("importPgn castling written with zeros", () => {
  it("reads 0-0 and 0-0-0 as castling, without changing the comments", () => {
    const { repertoire } = imported(
      empty("white"),
      "1. d4 d5 2. Nc3 Nc6 3. Bf4 Bf5 4. Qd2 Qd7 5. 0-0-0 {Not 0-0 here} 0-0-0 *",
    );
    const path = ["d4", "d5", "Nc3", "Nc6", "Bf4", "Bf5", "Qd2", "Qd7", "O-O-O"];

    expect(listLines(repertoire.root)).toEqual([[...path, "O-O-O"]]);
    expect(commentAt(repertoire, path)).toBe("Not 0-0 here");
  });

  it("reads a short castle with zeros", () => {
    const { repertoire } = imported(
      empty("white"),
      "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 ; line comment with 0-0\n4... Nf6 *",
    );

    expect(children(repertoire, ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"])).toEqual([
      "O-O",
    ]);
  });

  it("keeps the columns of a syntax error after a replaced castle", () => {
    const result = importPgn(empty(), "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5\n4. 0-0 ) *");

    expect(result).toEqual({
      ok: false,
      error: "PGN mal formé (ligne 2, colonne 8).",
    });
  });
});

describe("importPgn headers", () => {
  it("accepts the headers of a Lichess study", () => {
    const pgn = [
      '[Event "Repertoire: Italian"]',
      '[Site "https://lichess.org/study/abcd1234/efgh5678"]',
      '[Result "*"]',
      '[Variant "Standard"]',
      '[ECO "C50"]',
      '[Opening "Italian Game"]',
      '[Annotator "https://lichess.org/@/someone"]',
      '[StudyName "Repertoire"]',
      '[ChapterName "Italian"]',
      '[ChapterURL "https://lichess.org/study/abcd1234/efgh5678"]',
      '[Orientation "white"]',
      '[UTCDate "2026.11.29"]',
      '[UTCTime "10:00:00"]',
      "",
      "1. e4 { [%cal Ge2e4] } 1... e5 2. Nf3 Nc6 3. Bc4 *",
      "",
    ].join("\n");

    expect(imported(empty("white"), pgn).movesAdded).toBe(5);
  });

  it("accepts a FEN header equal to the normal starting position", () => {
    const pgn =
      '[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n\n1. e4 *';

    expect(imported(empty(), pgn).movesAdded).toBe(1);
  });
});

describe("importPgn refusals", () => {
  // A repertoire that already has moves, to check that nothing is changed.
  const existing = deepFreeze(imported(empty("white"), "1. e4 e5 2. Nf3 {Main} *").repertoire);
  const before = structuredClone(existing);

  afterEach(() => {
    expect(existing).toEqual(before);
  });

  it.each<[string, string, string | RegExp]>([
    [
      "an illegal move in a variation of the second game",
      "1. d4 d5 *\n\n1. e4 e5 2. Nf3 Nc6 (2... Qh3) 3. Bc4 *\n",
      "Partie 2 : coup 2… Qh3 illégal ou ambigu après 1. e4 e5 2. Nf3.",
    ],
    [
      "an illegal first move",
      "1. e5 *",
      "Partie 1 : coup 1. e5 illégal ou ambigu au début de la partie.",
    ],
    [
      "an ambiguous move",
      "1. d4 d5 2. Nf3 Nf6 3. Nd2 *",
      "Partie 1 : coup 3. Nd2 illégal ou ambigu après 1. d4 d5 2. Nf3 Nf6.",
    ],
    [
      "a null move",
      "1. e4 -- 2. d4 *",
      "Partie 1 : coup 1… -- illégal ou ambigu après 1. e4.",
    ],
    ["an unclosed variation", "1. e4 e5 (1... c5 2. Nf3", "PGN mal formé (ligne 1, colonne 25)."],
    ["any text", "hello world", /^PGN mal formé \(ligne 1, colonne \d+\)\.$/],
    ["an empty text", "", "Le PGN ne contient aucun coup."],
    ["blank text", "  \n\n ", "Le PGN ne contient aucun coup."],
    ["headers without moves", '[Event "Empty"]\n\n*', "Le PGN ne contient aucun coup."],
    [
      "a custom starting position",
      '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *',
      "Partie 1 : une position de départ personnalisée (en-tête FEN) n'est pas prise en charge.",
    ],
    [
      "Chess960",
      '[Event "A"]\n\n1. e4 *\n\n[Variant "Chess960"]\n\n1. e4 *',
      "Partie 2 : la variante « Chess960 » n'est pas prise en charge (seuls les échecs classiques le sont).",
    ],
  ])("refuses %s and changes nothing", (_, pgn, error) => {
    const result = importPgn(existing, pgn);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(error);
  });

  it("gives the line and column of a syntax error on a later line", () => {
    const result = importPgn(existing, '[Event "A"]\n\n1. e4 e5\n2. Nf3 ) *');

    expect(result).toEqual({ ok: false, error: "PGN mal formé (ligne 4, colonne 8)." });
  });
});

// Limits of the parser, not corrected in v1: these tests record what happens.
describe("importPgn limits of the parser", () => {
  it("puts a comment written after a variation of the first move on the root", () => {
    const { repertoire } = imported(empty(), "1. e4 (1. d4) {After} *");

    expect(commentAt(repertoire, [])).toBe("After");
    expect(commentAt(repertoire, ["e4"])).toBeUndefined();
    expect(commentAt(repertoire, ["d4"])).toBeUndefined();
  });

  it("loses that comment when the root already has one", () => {
    const existing = deepFreeze(imported(empty(), "{Mine} 1. e4 *").repertoire);
    const { repertoire } = imported(existing, "1. e4 (1. d4) {After} *");

    expect(commentAt(repertoire, [])).toBe("Mine");
    expect(commentAt(repertoire, ["e4"])).toBeUndefined();
    expect(commentAt(repertoire, ["d4"])).toBeUndefined();
  });

  it.each([
    ["between two sibling variations", "1. e4 e5 (1... c5) {x} (1... e6) *"],
    [
      "at the end of a variation, after a sub-variation",
      "1. e4 e5 (1... c5 2. Nf3 (2. c3) {x}) *",
    ],
  ])("refuses a comment %s", (_, pgn) => {
    const result = importPgn(empty(), pgn);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/^PGN mal formé/);
  });
});

describe("importPgn with a parser error without location", () => {
  afterEach(() => {
    vi.doUnmock("@mliebelt/pgn-parser");
    vi.resetModules();
  });

  it("says the PGN is malformed without a line or column", async () => {
    vi.resetModules();
    vi.doMock("@mliebelt/pgn-parser", () => ({
      parseGames: () => {
        throw new Error("Unexpected failure");
      },
    }));
    const { importPgn: importWithMock } = await import("./pgnImport");

    expect(importWithMock(empty(), "1. e4 *")).toEqual({
      ok: false,
      error: "PGN mal formé.",
    });
  });
});
