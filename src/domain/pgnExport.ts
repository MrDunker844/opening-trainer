import { moveNumberLabel } from "./moveNumber";
import { Repertoire, RepertoireNode } from "./repertoire";

/** Characters Windows forbids in a file name, control characters included. */
const FORBIDDEN_IN_FILE_NAME = /[<>:"/\\|?*\u0000-\u001f]/g;
/** Names Windows keeps for devices, even with an extension. */
const RESERVED_FILE_NAME = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/i;

/**
 * The repertoire as a single PGN game. The first child of a node is the main
 * line, its siblings are variations written in parentheses right after it.
 * Lines are not wrapped: it would change the comments.
 */
export function exportPgn(repertoire: Repertoire): string {
  const rootComment = formatComment(repertoire.root.comment);
  const movetext = [
    ...(rootComment === null ? [] : [rootComment]),
    ...writeLine(repertoire.root, true),
    "*",
  ];

  return `${formatHeaders(repertoire.name)}\n\n${movetext.join(" ")}\n`;
}

/**
 * File name proposed for the export: the name without the characters Windows
 * forbids, nor spaces and dots at both ends, with consecutive spaces reduced to
 * one. "repertoire" if nothing usable is left, which includes the names
 * reserved by Windows (CON, NUL, COM1…).
 */
export function pgnFileName(name: string): string {
  const cleaned = name
    .replace(FORBIDDEN_IN_FILE_NAME, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  // "con.old" is reserved too: only what comes before the first dot counts.
  const stem = cleaned.split(".")[0].trimEnd();
  const usable = cleaned !== "" && !RESERVED_FILE_NAME.test(stem);

  return `${usable ? cleaned : "repertoire"}.pgn`;
}

function formatHeaders(name: string): string {
  const headers = [
    ["Event", escapeHeader(name)],
    ["Site", "?"],
    ["Date", "????.??.??"],
    ["Round", "?"],
    ["White", "?"],
    ["Black", "?"],
    ["Result", "*"],
  ];

  return headers.map(([tag, value]) => `[${tag} "${value}"]`).join("\n");
}

/** Escapes "\" and '"', and puts the value on a single line. */
function escapeHeader(value: string): string {
  return value.replace(/\r\n|\r|\n/g, " ").replace(/[\\"]/g, "\\$&");
}

/**
 * The moves that follow `start`, each with the variations that replace it.
 * The main line is followed in a loop; only the variations are recursive.
 */
function writeLine(start: RepertoireNode, numberFirst: boolean): string[] {
  const parts: string[] = [];
  let parent = start;
  let showNumber = numberFirst;

  while (parent.children.length > 0) {
    const [main, ...alternatives] = parent.children;
    parts.push(...writeMove(parent.fen, main, showNumber));

    for (const alternative of alternatives) {
      const variation = [
        ...writeMove(parent.fen, alternative, true),
        ...writeLine(alternative, hasComment(alternative)),
      ];
      parts.push(`(${variation.join(" ")})`);
    }

    // A black move is numbered again after a comment or variations.
    showNumber = hasComment(main) || alternatives.length > 0;
    parent = main;
  }

  return parts;
}

/** "3. Bc4" or "Bc5", followed by the comment of the move if it has one. */
function writeMove(
  parentFen: string,
  node: RepertoireNode,
  showBlackNumber: boolean,
): string[] {
  // PGN wants three dots where the interface shows "…".
  const number = moveNumberLabel(parentFen, showBlackNumber).replace("…", "...");
  const move = number === "" ? node.san : `${number} ${node.san}`;
  const comment = formatComment(node.comment);

  return comment === null ? [move] : [move, comment];
}

function hasComment(node: RepertoireNode): boolean {
  return formatComment(node.comment) !== null;
}

/**
 * "{ text }", or null when there is nothing to write. Two sequences cannot be
 * written between braces and are altered: "}" would close the comment, and "[%"
 * starts a command that the parser removes or refuses. An import can only keep
 * them from a ";" comment.
 */
function formatComment(comment: string | undefined): string | null {
  const text = (comment ?? "").trim();
  if (text === "") return null;
  return `{ ${text.replace(/}/g, ")").replace(/\[%/g, "[ %")} }`;
}
