import { moveNumberLabel } from "./moveNumber";
import type { MovePath, RepertoireNode } from "./repertoire";

export interface TreeMove {
  readonly kind: "move";
  readonly san: string;
  /** "2.", "2…" or empty: see moveNumberLabel. */
  readonly number: string;
  /** Path of the position reached by this move. */
  readonly path: MovePath;
}

/** Alternatives to the move just before; each one is a complete line. */
export interface TreeVariations {
  readonly kind: "variations";
  readonly lines: readonly (readonly TreeItem[])[];
}

export type TreeItem = TreeMove | TreeVariations;

function toMove(
  parent: RepertoireNode,
  child: RepertoireNode,
  path: MovePath,
  showBlackNumber: boolean,
): TreeMove {
  return {
    kind: "move",
    san: child.san,
    number: moveNumberLabel(parent.fen, showBlackNumber),
    path,
  };
}

/** Everything that follows the position of `node`, in display order. */
function layoutAfter(
  node: RepertoireNode,
  path: MovePath,
  showBlackNumber: boolean,
): TreeItem[] {
  // The first child is the main line, the others are variations.
  const [main, ...others] = node.children;
  if (!main) return [];

  const mainPath = [...path, main.san];
  const items: TreeItem[] = [toMove(node, main, mainPath, showBlackNumber)];

  if (others.length > 0) {
    const lines = others.map((child) => {
      const childPath = [...path, child.san];
      return [
        toMove(node, child, childPath, true),
        ...layoutAfter(child, childPath, false),
      ];
    });
    items.push({ kind: "variations", lines });
  }

  // After a block of variations, the main line repeats the black number.
  return [...items, ...layoutAfter(main, mainPath, others.length > 0)];
}

/**
 * Turns a repertoire tree into what is shown on screen: the main line in
 * order, interrupted by blocks of variations right after the move they replace.
 */
export function layoutTree(root: RepertoireNode): TreeItem[] {
  return layoutAfter(root, [], true);
}
