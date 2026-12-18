import type {
  Repertoire,
  RepertoireColor,
  RepertoireNode,
} from "../domain/repertoire";
import type { ReviewCard } from "../domain/review";

/**
 * Version of the JSON file format. Bump it when the format changes, and make
 * `parseRepertoires` convert files written with the older versions.
 *
 * - 1: repertoires (id, name, color) and their tree of moves (san, fen,
 *   children, comment)
 * - 2: optional `review` card on a node (spaced repetition), dates written as
 *   ISO text. A version 1 file is read as a version 2 file without any card.
 */
export const FORMAT_VERSION = 2;

export type LoadResult =
  | { readonly ok: true; readonly repertoires: Repertoire[] }
  | { readonly ok: false; readonly error: string };

interface FileContent {
  readonly version: number;
  readonly repertoires: readonly Repertoire[];
}

export function serializeRepertoires(
  repertoires: readonly Repertoire[],
): string {
  const content: FileContent = { version: FORMAT_VERSION, repertoires };
  return JSON.stringify(content, null, 2);
}

/** Thrown by the validators below, caught by `parseRepertoires`. */
class FormatError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeNode(path: readonly string[]): string {
  return path.length === 0
    ? "la racine"
    : `le nœud « ${path.join(" > ")} »`;
}

const STATES = [0, 1, 2, 3] as const;
const SCHEDULE_STATUSES = ["new", "learning", "review"] as const;

function isOneOf<T>(values: readonly T[], value: unknown): value is T {
  return values.includes(value as T);
}

/**
 * Reads a card written by `JSON.stringify`: its dates are ISO text, turned back
 * into `Date` objects because ts-fsrs refuses text dates.
 */
function readReviewCard(value: unknown, label: string): ReviewCard {
  const cardLabel = `${label} a une carte de révision (review)`;
  if (!isRecord(value)) throw new FormatError(`${cardLabel} qui n'est pas un objet`);

  const readNumber = (key: string): number => {
    const field = value[key];
    if (typeof field !== "number" || !Number.isFinite(field)) {
      throw new FormatError(`${cardLabel} sans nombre valide dans ${key}`);
    }
    return field;
  };
  const readDate = (key: string): Date => {
    const field = value[key];
    const date = typeof field === "string" ? new Date(field) : undefined;
    if (date === undefined || Number.isNaN(date.getTime())) {
      throw new FormatError(`${cardLabel} sans date valide dans ${key}`);
    }
    return date;
  };

  const { cardId, state, scheduleStatus, lastReviewAt } = value;
  if (typeof cardId !== "string" || cardId === "") {
    throw new FormatError(`${cardLabel} sans identifiant (cardId)`);
  }
  if (!isOneOf(STATES, state)) {
    throw new FormatError(`${cardLabel} avec un état (state) invalide`);
  }
  if (!isOneOf(SCHEDULE_STATUSES, scheduleStatus)) {
    throw new FormatError(`${cardLabel} avec un statut (scheduleStatus) invalide`);
  }

  return {
    cardId,
    state,
    scheduleStatus,
    stability: readNumber("stability"),
    stabilityFast: readNumber("stabilityFast"),
    difficulty: readNumber("difficulty"),
    reps: readNumber("reps"),
    lapses: readNumber("lapses"),
    scheduledDays: readNumber("scheduledDays"),
    learningStep: readNumber("learningStep"),
    dueAt: readDate("dueAt"),
    lastReviewAt: lastReviewAt === null ? null : readDate("lastReviewAt"),
  };
}

function readNode(
  value: unknown,
  version: number,
  repertoireLabel: string,
  path: readonly string[],
): RepertoireNode {
  const label = `${repertoireLabel}, ${describeNode(path)}`;
  if (!isRecord(value)) throw new FormatError(`${label} n'est pas un objet`);

  const { san, fen, children, comment } = value;
  if (typeof san !== "string") {
    throw new FormatError(`${label} n'a pas de coup (san)`);
  }
  if (path.length === 0 && san !== "") {
    throw new FormatError(`${label} ne doit pas avoir de coup (san)`);
  }
  if (path.length > 0 && san === "") {
    throw new FormatError(`${label} a un coup (san) vide`);
  }
  if (typeof fen !== "string" || fen === "") {
    throw new FormatError(`${label} n'a pas de position (fen)`);
  }
  if (!Array.isArray(children)) {
    throw new FormatError(`${label} n'a pas de liste de coups suivants (children)`);
  }
  if (comment !== undefined && typeof comment !== "string") {
    throw new FormatError(`${label} a un commentaire qui n'est pas du texte`);
  }

  const nodes = children.map((child: unknown, index) => {
    const childSan =
      isRecord(child) && typeof child.san === "string" && child.san !== ""
        ? child.san
        : `coup suivant n°${index + 1}`;
    return readNode(child, version, repertoireLabel, [...path, childSan]);
  });

  const sans = new Set(nodes.map((node) => node.san));
  if (sans.size !== nodes.length) {
    throw new FormatError(`${label} contient deux fois le même coup suivant`);
  }

  // Version 1 had no cards: a stray `review` field there is ignored.
  const review =
    version >= 2 && value.review !== undefined
      ? readReviewCard(value.review, label)
      : undefined;

  return {
    san,
    fen,
    children: nodes,
    ...(comment !== undefined && { comment }),
    ...(review !== undefined && { review }),
  };
}

function isColor(value: unknown): value is RepertoireColor {
  return value === "white" || value === "black";
}

function readRepertoire(
  value: unknown,
  version: number,
  index: number,
): Repertoire {
  let label = `répertoire n°${index + 1}`;
  if (!isRecord(value)) throw new FormatError(`le ${label} n'est pas un objet`);

  const { id, name, color, root } = value;
  if (typeof name === "string") label += ` (« ${name} »)`;

  if (typeof id !== "string" || id === "") {
    throw new FormatError(`le ${label} n'a pas d'identifiant (id)`);
  }
  if (typeof name !== "string") {
    throw new FormatError(`le ${label} n'a pas de nom (name)`);
  }
  if (!isColor(color)) {
    throw new FormatError(
      `le ${label} a une couleur invalide (color doit valoir "white" ou "black")`,
    );
  }
  return { id, name, color, root: readNode(root, version, label, []) };
}

function readContent(text: string): Repertoire[] {
  if (text.trim() === "") throw new FormatError("le fichier est vide");

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new FormatError("ce n'est pas du JSON valide");
  }
  if (!isRecord(data)) {
    throw new FormatError("le contenu n'est pas un objet JSON");
  }

  const { version, repertoires } = data;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new FormatError("le numéro de version du format est absent ou invalide");
  }
  if (version > FORMAT_VERSION) {
    throw new FormatError(
      `il a été créé par une version plus récente d'Opening Trainer (format ${version}, cette version lit le format ${FORMAT_VERSION}) ; mets l'appli à jour`,
    );
  }
  if (!Array.isArray(repertoires)) {
    throw new FormatError("la liste des répertoires (repertoires) est absente");
  }

  const result = repertoires.map((value: unknown, index) =>
    readRepertoire(value, version, index),
  );
  const ids = new Set(result.map((repertoire) => repertoire.id));
  if (ids.size !== result.length) {
    throw new FormatError("deux répertoires ont le même identifiant (id)");
  }
  return result;
}

/** Reads the saved text. Never throws: an invalid file gives a readable error. */
export function parseRepertoires(text: string): LoadResult {
  try {
    return { ok: true, repertoires: readContent(text) };
  } catch (error) {
    if (!(error instanceof FormatError)) throw error;
    return {
      ok: false,
      error: `Fichier de répertoires illisible : ${error.message}.`,
    };
  }
}
