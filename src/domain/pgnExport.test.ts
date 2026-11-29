import { describe, expect, it } from "vitest";
import italianPgn from "../../docs/exemples/blancs-italienne.pgn?raw";
import caroKannPgn from "../../docs/exemples/noirs-caro-kann.pgn?raw";
import { exportPgn, pgnFileName } from "./pgnExport";
import { importPgn } from "./pgnImport";
import {
  createRepertoire,
  findNode,
  listLines,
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

function empty(name = "Test", color: RepertoireColor = "white"): Repertoire {
  return createRepertoire("rep-1", name, color);
}

/** A repertoire built from a PGN; fails the test if the import is refused. */
function fromPgn(pgn: string, repertoire: Repertoire = empty()): Repertoire {
  const result = importPgn(repertoire, pgn);
  if (!result.ok) throw new Error(`Import refused in test: ${result.error}`);
  return deepFreeze(result.repertoire);
}

/**
 * Exports, imports into an empty repertoire and compares the trees (moves,
 * FEN, order, comments), then checks that a second export gives the same text.
 * Returns the exported PGN.
 */
function expectRoundTrip(repertoire: Repertoire): string {
  const pgn = exportPgn(repertoire);
  const imported = fromPgn(pgn, empty(repertoire.name, repertoire.color));

  expect(imported.root).toEqual(repertoire.root);
  expect(exportPgn(imported)).toBe(pgn);
  return pgn;
}

/** Last line of the export: the moves, without the headers. */
function movetext(pgn: string): string {
  return pgn.slice(pgn.indexOf("\n\n") + 2);
}

describe("exportPgn", () => {
  it("writes the headers, the comments and the variations", () => {
    const repertoire = fromPgn(
      "{Italian} 1. e4 e5 (1... c5 {Sicilian} 2. Nf3) 2. Nf3 {Develop} (2. Bc4 Nf6) 2... Nc6 3. Bc4 *",
      empty("Italian game"),
    );

    expect(exportPgn(repertoire)).toBe(
      [
        '[Event "Italian game"]',
        '[Site "?"]',
        '[Date "????.??.??"]',
        '[Round "?"]',
        '[White "?"]',
        '[Black "?"]',
        '[Result "*"]',
        "",
        "{ Italian } 1. e4 e5 (1... c5 { Sicilian } 2. Nf3) 2. Nf3 { Develop } (2. Bc4 Nf6) 2... Nc6 3. Bc4 *",
        "",
      ].join("\n"),
    );
  });

  it("writes only the headers and * for an empty repertoire", () => {
    const pgn = exportPgn(deepFreeze(empty("Empty")));

    expect(pgn).toBe(
      '[Event "Empty"]\n[Site "?"]\n[Date "????.??.??"]\n[Round "?"]\n' +
        '[White "?"]\n[Black "?"]\n[Result "*"]\n\n*\n',
    );
    // The import refuses it, as it has no move.
    expect(importPgn(empty(), pgn)).toEqual({
      ok: false,
      error: "Le PGN ne contient aucun coup.",
    });
  });

  it("repeats the black number only after variations or a comment", () => {
    const pgn = expectRoundTrip(
      fromPgn("1. e4 {a} e5 2. Nf3 (2. Bc4) 2... Nc6 {b} 3. Bc4 Bc5 4. c3 Nf6 (4... d6 5. d4) *"),
    );

    expect(movetext(pgn)).toBe(
      "1. e4 { a } 1... e5 2. Nf3 (2. Bc4) 2... Nc6 { b } 3. Bc4 Bc5 4. c3 Nf6 (4... d6 5. d4) *\n",
    );
  });

  it("escapes the name in the Event header and keeps it on one line", () => {
    const repertoire = fromPgn("1. e4 *", empty('My "best" \\ [lines]\r\n0-0\nend \\'));
    const pgn = expectRoundTrip(repertoire);

    expect(pgn.split("\n")[0]).toBe(
      '[Event "My \\"best\\" \\\\ [lines] 0-0 end \\\\"]',
    );
  });

  it("alters } and [% in a comment, which braces cannot hold", () => {
    // Only a ";" comment can bring these into a repertoire.
    const repertoire = fromPgn("1. e4 ; smile :} [%cal x] [% open\ne5 *");
    expect(findNode(repertoire.root, ["e4"])?.comment).toBe(
      "smile :} [%cal x] [% open",
    );

    const pgn = exportPgn(repertoire);
    const imported = fromPgn(pgn);

    expect(findNode(imported.root, ["e4"])?.comment).toBe(
      "smile :) [ %cal x] [ % open",
    );
    expect(listLines(imported.root)).toEqual([["e4", "e5"]]);
    expect(exportPgn(imported)).toBe(pgn);
  });
});

describe("pgnFileName", () => {
  it.each([
    ["Italian game", "Italian game.pgn"],
    ["Défense Caro-Kann (v2.1)", "Défense Caro-Kann (v2.1).pgn"],
    ['a<b>c:d"e/f\\g|h?i*j', "abcdefghij.pgn"],
    ["line\r\nbreak\ttab\u0000", "linebreaktab.pgn"],
    ["  ..Spaces and dots.. . ", "Spaces and dots.pgn"],
    ['Défense : "Caro"', "Défense Caro.pgn"],
    ["Many    spaces  <>  here", "Many spaces here.pgn"],
    ["Console", "Console.pgn"],
    ["COM10", "COM10.pgn"],
  ])("turns %j into %s", (name, expected) => {
    expect(pgnFileName(name)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "...",
    '<>:"/\\|?*',
    "CON",
    "nul",
    "Com1",
    "LPT9",
    "aux.old",
    "con .x",
  ])("falls back to repertoire.pgn for %j", (name) => {
    expect(pgnFileName(name)).toBe("repertoire.pgn");
  });
});

describe("exportPgn then importPgn", () => {
  it.each<[string, RepertoireColor, string]>([
    ["the Italian game example", "white", italianPgn],
    ["the Caro-Kann example", "black", caroKannPgn],
    [
      "variations nested on three levels and more",
      "black",
      "1. e4 e5 (1... c5 2. Nf3 (2. c3 d5 (2... Nf6 3. e5 (3. d3 d5) 3... Nd5) 3. exd5) (2. Nc3) 2... d6) (1... e6 2. d4) 2. Nf3 Nc6 *",
    ],
    [
      "variations on the repertoire's moves",
      "white",
      "1. e4 (1. d4 d5 2. c4 (2. Nf3)) (1. c4) 1... e5 2. Nf3 (2. Bc4 Nc6 (2... Bc5)) (2. f4) 2... Nc6 *",
    ],
    [
      "black moves after variations and comments",
      "black",
      "1. e4 c6 {Caro} 2. d4 {Centre} d5 3. e5 (3. Nc3 {Classical} dxe4 {Take} 4. Nxe4) (3. exd5 cxd5) 3... Bf5 {Out} *",
    ],
    [
      "short and long castling",
      "white",
      "1. d4 d5 2. Nc3 Nc6 3. Bf4 Bf5 4. Qd2 Qd7 5. O-O-O (5. e3 e6 6. Nf3 Bd6 7. Be2 Nf6 8. O-O O-O) 5... O-O-O *",
    ],
    [
      "promotions",
      "white",
      "1. h4 g5 2. hxg5 h6 3. gxh6 Nf6 4. h7 Ng8 5. hxg8=Q (5. hxg8=N) *",
    ],
    [
      "checks and checkmate",
      "black",
      "1. f3 e5 (1... e6 2. e4 d5 3. Bb5+ c6) 2. g4 Qh4# *",
    ],
    [
      "comments with unusual text",
      "white",
      '{Root "quoted"} 1. e4 {line one\nline two\n\n[Event "x"] [brackets]} e5 {two  spaces and { open} (1... c5 {Castle 0-0 or 0-0-0 later; maybe} 2. Nf3 {50% sure \\}) 2. Nf3 {é … $1 !? * 1-0} *',
    ],
    [
      "a comment on several lines with Windows line breaks",
      "white",
      "1. e4 {first\r\nsecond} e5 *",
    ],
  ])("gives back %s", (_, color, source) => {
    expectRoundTrip(fromPgn(source, empty("Round trip", color)));
  });

  it("keeps the comments exactly", () => {
    const source = fromPgn(
      '{Root} 1. e4 {two  spaces, "quotes", { and 0-0} e5 (1... c5 {first\nsecond}) *',
    );
    const imported = fromPgn(expectRoundTrip(source));

    expect(imported.root.comment).toBe("Root");
    expect(findNode(imported.root, ["e4"])?.comment).toBe(
      'two  spaces, "quotes", { and 0-0',
    );
    expect(findNode(imported.root, ["e4", "c5"])?.comment).toBe("first\nsecond");
  });
});
