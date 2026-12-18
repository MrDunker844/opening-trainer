import { beforeAll, describe, expect, it } from "vitest";
import {
  addMove,
  createRepertoire,
  Repertoire,
  setReviewCard,
} from "../domain/repertoire";
import {
  createReviewScheduler,
  ReviewCard,
  ReviewScheduler,
} from "../domain/review";
import {
  FORMAT_VERSION,
  parseRepertoires,
  serializeRepertoires,
} from "./serialization";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function play(
  repertoire: Repertoire,
  path: readonly string[],
  from: string,
  to: string,
): Repertoire {
  const result = addMove(repertoire, path, from, to);
  if (!result) throw new Error(`Cannot add ${from}-${to} in test`);
  return result.repertoire;
}

/** 1.e4 e5 2.Nf3, with 1...c5 as a variation and a comment on 1...e5. */
function italianLike(): Repertoire {
  let repertoire = createRepertoire("white-1", "Italienne", "white");
  repertoire = play(repertoire, [], "e2", "e4");
  repertoire = play(repertoire, ["e4"], "e7", "e5");
  repertoire = play(repertoire, ["e4", "e5"], "g1", "f3");
  repertoire = play(repertoire, ["e4"], "c7", "c5");
  const [e4] = repertoire.root.children;
  const [e5, c5] = e4.children;
  return {
    ...repertoire,
    root: {
      ...repertoire.root,
      children: [
        { ...e4, children: [{ ...e5, comment: "Ligne principale" }, c5] },
      ],
    },
  };
}

function caroKann(): Repertoire {
  let repertoire = createRepertoire("black-1", "Caro-Kann", "black");
  repertoire = play(repertoire, [], "e2", "e4");
  repertoire = play(repertoire, ["e4"], "c7", "c6");
  return repertoire;
}

/** Valid file content, to be broken in the tests below. */
function validFile(): { version: number; repertoires: unknown[] } {
  return JSON.parse(serializeRepertoires([italianLike()]));
}

function errorOf(text: string): string {
  const result = parseRepertoires(text);
  if (result.ok) throw new Error("Expected an error");
  return result.error;
}

describe("serializeRepertoires", () => {
  it("writes the format version", () => {
    const data = JSON.parse(serializeRepertoires([]));
    expect(data).toEqual({ version: FORMAT_VERSION, repertoires: [] });
  });

  it("round-trips repertoires with variations and comments", () => {
    const repertoires = [italianLike(), caroKann()];
    const result = parseRepertoires(serializeRepertoires(repertoires));
    expect(result).toEqual({ ok: true, repertoires });
  });

  it("round-trips an empty repertoire", () => {
    const repertoires = [createRepertoire("id", "Vide", "black")];
    const result = parseRepertoires(serializeRepertoires(repertoires));
    expect(result).toEqual({ ok: true, repertoires });
  });

  it("keeps the starting position at the root", () => {
    const result = parseRepertoires(serializeRepertoires([italianLike()]));
    expect(result.ok && result.repertoires[0].root.fen).toBe(START_FEN);
  });
});

describe("parseRepertoires on invalid content", () => {
  it("rejects an empty file", () => {
    expect(errorOf("")).toMatch(/vide/);
    expect(errorOf("  \n")).toMatch(/vide/);
  });

  it("rejects text that is not JSON", () => {
    expect(errorOf("{ version: 1, ")).toMatch(/pas du JSON valide/);
  });

  it("rejects JSON that is not an object", () => {
    expect(errorOf("[]")).toMatch(/pas un objet/);
    expect(errorOf("null")).toMatch(/pas un objet/);
  });

  it("rejects a missing or invalid version", () => {
    expect(errorOf(JSON.stringify({ repertoires: [] }))).toMatch(/version/);
    expect(errorOf(JSON.stringify({ version: "1", repertoires: [] }))).toMatch(
      /version/,
    );
    expect(errorOf(JSON.stringify({ version: 0, repertoires: [] }))).toMatch(
      /version/,
    );
  });

  it("explains that a newer format needs a newer app", () => {
    const newer = FORMAT_VERSION + 1;
    const error = errorOf(JSON.stringify({ version: newer, repertoires: [] }));
    expect(error).toMatch(/plus récente/);
    expect(error).toMatch(new RegExp(`format ${newer}`));
  });

  it("rejects a repertoire list that is not an array", () => {
    expect(errorOf(JSON.stringify({ version: 1, repertoires: {} }))).toMatch(
      /repertoires/,
    );
  });

  it("rejects an invalid color and names the repertoire", () => {
    const data = validFile();
    data.repertoires[0] = { ...(data.repertoires[0] as object), color: "red" };
    const error = errorOf(JSON.stringify(data));
    expect(error).toMatch(/couleur/);
    expect(error).toMatch(/Italienne/);
  });

  it("rejects a repertoire without id", () => {
    const data = validFile();
    data.repertoires[0] = { ...(data.repertoires[0] as object), id: "" };
    expect(errorOf(JSON.stringify(data))).toMatch(/identifiant/);
  });

  it("rejects two repertoires with the same id", () => {
    const text = serializeRepertoires([italianLike(), italianLike()]);
    expect(errorOf(text)).toMatch(/même identifiant/);
  });

  it("rejects a node without fen and gives its path", () => {
    type RawNode = { fen?: string; children: RawNode[] };
    const data = validFile();
    const root = (data.repertoires[0] as { root: RawNode }).root;
    delete root.children[0].children[0].fen; // node 1...e5
    const error = errorOf(JSON.stringify(data));
    expect(error).toMatch(/fen/);
    expect(error).toContain("e4 > e5");
  });

  it("rejects a child that is not an object", () => {
    const data = validFile();
    const repertoire = data.repertoires[0] as { root: { children: unknown[] } };
    repertoire.root.children.push(42);
    const error = errorOf(JSON.stringify(data));
    expect(error).toMatch(/pas un objet/);
    expect(error).toContain("coup suivant n°2");
  });

  it("rejects two identical moves from the same position", () => {
    const data = validFile();
    const repertoire = data.repertoires[0] as { root: { children: unknown[] } };
    repertoire.root.children.push(repertoire.root.children[0]);
    expect(errorOf(JSON.stringify(data))).toMatch(/deux fois le même coup/);
  });

  it("rejects a comment that is not text", () => {
    const text = serializeRepertoires([italianLike()]).replace(
      '"Ligne principale"',
      "12",
    );
    expect(errorOf(text)).toMatch(/commentaire/);
  });

  it("always starts the message the same way", () => {
    expect(errorOf("oops")).toMatch(/^Fichier de répertoires illisible : /);
  });
});

describe("review cards", () => {
  const FIRST_REVIEW = new Date("2026-12-18T10:00:00Z");
  const SECOND_REVIEW = new Date("2026-12-24T10:00:00Z");
  let scheduler: ReviewScheduler;

  beforeAll(async () => {
    scheduler = await createReviewScheduler();
  });

  /** Italian with cards at the start (good) and after 1.e4 e5 (good, again). */
  function withCards(): Repertoire {
    const start = scheduler.review(undefined, "good", FIRST_REVIEW);
    const afterE5 = scheduler.review(
      scheduler.review(undefined, "good", FIRST_REVIEW),
      "again",
      SECOND_REVIEW,
    );
    const first = setReviewCard(italianLike(), [], start);
    const second = first && setReviewCard(first, ["e4", "e5"], afterE5);
    if (!second) throw new Error("Cannot set cards in test");
    return second;
  }

  /** Raw JSON of the card after 1.e4 e5, to be broken in the tests below. */
  function fileWithRawCard(): {
    data: { repertoires: unknown[] };
    card: Record<string, unknown>;
  } {
    const data = JSON.parse(serializeRepertoires([withCards()]));
    type RawNode = { review?: Record<string, unknown>; children: RawNode[] };
    const root = (data.repertoires[0] as { root: RawNode }).root;
    const card = root.children[0].children[0].review;
    if (!card) throw new Error("Expected a card in test");
    return { data, card };
  }

  function cardOf(repertoire: Repertoire, path: readonly string[]): ReviewCard {
    let node = repertoire.root;
    for (const san of path) {
      const child = node.children.find((candidate) => candidate.san === san);
      if (!child) throw new Error(`No node ${san} in test`);
      node = child;
    }
    if (!node.review) throw new Error("Expected a card in test");
    return node.review;
  }

  it("writes the dates as ISO text", () => {
    const { card } = fileWithRawCard();
    expect(card.dueAt).toBe("2026-12-24T10:10:00.000Z");
    expect(card.lastReviewAt).toBe(SECOND_REVIEW.toISOString());
  });

  it("round-trips the cards with their dates as Date objects", () => {
    const repertoires = [withCards()];
    const result = parseRepertoires(serializeRepertoires(repertoires));
    expect(result).toEqual({ ok: true, repertoires });
    if (!result.ok) return;
    const card = cardOf(result.repertoires[0], ["e4", "e5"]);
    expect(card.dueAt).toBeInstanceOf(Date);
    expect(card.lastReviewAt).toBeInstanceOf(Date);
  });

  it("gives cards that ts-fsrs can review again", () => {
    const result = parseRepertoires(serializeRepertoires([withCards()]));
    if (!result.ok) throw new Error(result.error);
    const card = cardOf(result.repertoires[0], ["e4", "e5"]);
    const next = scheduler.review(card, "good", new Date("2026-12-25T10:00:00Z"));
    expect(next.reps).toBe(card.reps + 1);
    expect(next.cardId).toBe(card.cardId);
  });

  it("accepts a card never reviewed (lastReviewAt null)", () => {
    const { data, card } = fileWithRawCard();
    card.lastReviewAt = null;
    const result = parseRepertoires(JSON.stringify(data));
    if (!result.ok) throw new Error(result.error);
    expect(cardOf(result.repertoires[0], ["e4", "e5"]).lastReviewAt).toBeNull();
  });

  it("reads a version 1 file without cards", () => {
    const data = JSON.parse(serializeRepertoires([italianLike(), caroKann()]));
    data.version = 1;
    const result = parseRepertoires(JSON.stringify(data));
    expect(result).toEqual({ ok: true, repertoires: [italianLike(), caroKann()] });
  });

  it("ignores a review field in a version 1 file", () => {
    const data = JSON.parse(serializeRepertoires([withCards()]));
    data.version = 1;
    const result = parseRepertoires(JSON.stringify(data));
    expect(result).toEqual({ ok: true, repertoires: [italianLike()] });
  });

  it("rejects a card that is not an object and gives its node", () => {
    const { data } = fileWithRawCard();
    type RawNode = { review?: unknown; children: RawNode[] };
    const root = (data.repertoires[0] as { root: RawNode }).root;
    root.children[0].children[0].review = "soon";
    const error = errorOf(JSON.stringify(data));
    expect(error).toMatch(/carte de révision/);
    expect(error).toContain("e4 > e5");
  });

  it("rejects an invalid date", () => {
    const { data, card } = fileWithRawCard();
    card.dueAt = "tomorrow";
    expect(errorOf(JSON.stringify(data))).toMatch(/date valide dans dueAt/);
    card.dueAt = 1_800_000_000_000;
    expect(errorOf(JSON.stringify(data))).toMatch(/date valide dans dueAt/);
  });

  it("rejects a card without cardId", () => {
    const { data, card } = fileWithRawCard();
    delete card.cardId;
    expect(errorOf(JSON.stringify(data))).toMatch(/cardId/);
  });

  it("rejects an invalid state or schedule status", () => {
    const { data, card } = fileWithRawCard();
    card.state = 7;
    expect(errorOf(JSON.stringify(data))).toMatch(/state/);
    card.state = 2;
    card.scheduleStatus = "done";
    expect(errorOf(JSON.stringify(data))).toMatch(/scheduleStatus/);
  });

  it("rejects a number field that is missing or not a number", () => {
    const { data, card } = fileWithRawCard();
    card.stability = "high";
    expect(errorOf(JSON.stringify(data))).toMatch(/stability/);
    card.stability = 1;
    delete card.reps;
    expect(errorOf(JSON.stringify(data))).toMatch(/reps/);
  });
});
