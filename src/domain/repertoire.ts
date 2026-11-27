import { Game, newGame, playMove, PromotionPiece } from "./game";

export type RepertoireColor = "white" | "black";

export interface RepertoireNode {
  /** Move that leads to this position; empty string for the root. */
  readonly san: string;
  /** Position reached after the move (the starting position for the root). */
  readonly fen: string;
  readonly children: readonly RepertoireNode[];
  readonly comment?: string;
}

export interface Repertoire {
  readonly id: string;
  readonly name: string;
  readonly color: RepertoireColor;
  /** Starting position: its children are the first moves of the repertoire. */
  readonly root: RepertoireNode;
}

/** SAN moves from the root, e.g. ["e4", "e5", "Nf3"]. The root is []. */
export type MovePath = readonly string[];

export interface AddMoveResult {
  repertoire: Repertoire;
  /** Path of the node reached by the move (new or already present). */
  path: MovePath;
}

const START_FEN = newGame().startFen;

/** The id is given by the caller so that this function stays pure. */
export function createRepertoire(
  id: string,
  name: string,
  color: RepertoireColor,
): Repertoire {
  return { id, name, color, root: { san: "", fen: START_FEN, children: [] } };
}

/** Trims the new name. Returns null if nothing is left. */
export function renameRepertoire(
  repertoire: Repertoire,
  name: string,
): Repertoire | null {
  const trimmed = name.trim();
  if (trimmed === "") return null;
  return { ...repertoire, name: trimmed };
}

/** Returns the node reached by the path, or null if the path does not exist. */
export function findNode(
  root: RepertoireNode,
  path: MovePath,
): RepertoireNode | null {
  let node = root;
  for (const san of path) {
    const child = node.children.find((candidate) => candidate.san === san);
    if (!child) return null;
    node = child;
  }
  return node;
}

/**
 * The moves from the root to the node at `path`, as a game
 * (so it can be shown with the same helpers as a free game).
 * Returns null if the path does not exist.
 */
export function lineAt(root: RepertoireNode, path: MovePath): Game | null {
  const game = newGame(root.fen);
  let node = root;
  for (const san of path) {
    const child = node.children.find((candidate) => candidate.san === san);
    if (!child) return null;
    game.moves.push({ san: child.san, fen: child.fen });
    node = child;
  }
  return game;
}

/**
 * Rebuilds the nodes along the path with `update` applied to the last one.
 * Subtrees off the path are shared with the original tree, not copied.
 * Returns null if the path does not exist or if `update` returns null.
 */
function updateAt(
  node: RepertoireNode,
  path: MovePath,
  update: (target: RepertoireNode) => RepertoireNode | null,
): RepertoireNode | null {
  const [san, ...rest] = path;
  if (san === undefined) return update(node);

  const child = node.children.find((candidate) => candidate.san === san);
  if (!child) return null;

  const updated = updateAt(child, rest, update);
  if (!updated) return null;

  return {
    ...node,
    children: node.children.map((candidate) =>
      candidate === child ? updated : candidate,
    ),
  };
}

/**
 * Adds the move from-to under the node at `path`.
 * If the move already exists there, the repertoire is returned unchanged.
 * Returns null if the path does not exist or the move is illegal.
 */
export function addMove(
  repertoire: Repertoire,
  path: MovePath,
  from: string,
  to: string,
  promotion?: PromotionPiece,
): AddMoveResult | null {
  const parent = findNode(repertoire.root, path);
  if (!parent) return null;

  const played = playMove(newGame(parent.fen), from, to, promotion)?.moves[0];
  if (!played) return null;

  const childPath = [...path, played.san];
  if (parent.children.some((child) => child.san === played.san)) {
    return { repertoire, path: childPath };
  }

  const root = updateAt(repertoire.root, path, (node) => ({
    ...node,
    children: [
      ...node.children,
      { san: played.san, fen: played.fen, children: [] },
    ],
  }));
  if (!root) return null;

  return { repertoire: { ...repertoire, root }, path: childPath };
}

/** Every line from the root to a leaf, in the order the moves were added. */
export function listLines(root: RepertoireNode): MovePath[] {
  return root.children.flatMap((child) => {
    const tails = listLines(child);
    if (tails.length === 0) return [[child.san]];
    return tails.map((tail) => [child.san, ...tail]);
  });
}

/**
 * Removes the node at `path` and everything below it.
 * Returns null for the root (empty path) or a path that does not exist.
 */
export function deleteBranch(
  repertoire: Repertoire,
  path: MovePath,
): Repertoire | null {
  const san = path.at(-1);
  if (san === undefined) return null;

  const root = updateAt(repertoire.root, path.slice(0, -1), (parent) =>
    parent.children.some((child) => child.san === san)
      ? {
          ...parent,
          children: parent.children.filter((child) => child.san !== san),
        }
      : null,
  );
  if (!root) return null;

  return { ...repertoire, root };
}
