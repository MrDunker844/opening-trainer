import { describe, expect, it } from "vitest";
import { addMove, createRepertoire, Repertoire } from "../domain/repertoire";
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
    const error = errorOf(JSON.stringify({ version: 2, repertoires: [] }));
    expect(error).toMatch(/plus récente/);
    expect(error).toMatch(/format 2/);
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
