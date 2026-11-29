import { useEffect, useRef } from "react";
import type { MovePath, RepertoireNode } from "../../domain/repertoire";
import { layoutTree, TreeItem } from "../../domain/treeLayout";

interface VariationTreeProps {
  root: RepertoireNode;
  currentPath: MovePath;
  onSelect: (path: MovePath) => void;
}

interface LineProps {
  items: readonly TreeItem[];
  currentKey: string;
  onSelect: (path: MovePath) => void;
}

/** Identifies a line by its first move, which no other line starts with. */
function lineKey(line: readonly TreeItem[] | undefined): string {
  const first = line?.[0];
  return first?.kind === "move" ? first.path.join(" ") : "";
}

/** One line of moves. Renders itself again for each variation inside it. */
function Line({ items, currentKey, onSelect }: LineProps) {
  return items.map((item) => {
    if (item.kind === "move") {
      const key = item.path.join(" ");
      return (
        <button
          key={key}
          type="button"
          className="variation-tree__move"
          aria-current={key === currentKey ? "true" : undefined}
          onClick={() => onSelect(item.path)}
        >
          {item.number && (
            <span className="variation-tree__number">{item.number}</span>
          )}
          {item.san}
        </button>
      );
    }

    return (
      <div
        key={`block ${lineKey(item.lines[0])}`}
        className="variation-tree__block"
      >
        {item.lines.map((line) => (
          <div key={lineKey(line)} className="variation-tree__line">
            <Line items={line} currentKey={currentKey} onSelect={onSelect} />
          </div>
        ))}
      </div>
    );
  });
}

/** Every move of the repertoire: the main line, with variations indented. */
function VariationTree({ root, currentPath, onSelect }: VariationTreeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const items = layoutTree(root);
  const currentKey = currentPath.join(" ");

  // Keeps the current move visible, after a move and when the box changes size
  // (window resized, delete confirmation shown). Only this box is scrolled:
  // scrollIntoView could also move the page and push the board out of the window.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    function showCurrentMove(box: HTMLDivElement) {
      const current = box.querySelector('[aria-current="true"]');
      if (!current) {
        box.scrollTop = 0; // Starting position.
        return;
      }

      // clientTop and clientHeight leave out the border of the box.
      const top = box.getBoundingClientRect().top + box.clientTop;
      const bottom = top + box.clientHeight;
      const move = current.getBoundingClientRect();
      if (move.top < top) {
        box.scrollTop -= top - move.top;
      } else if (move.bottom > bottom) {
        box.scrollTop += move.bottom - bottom;
      }
    }

    // A ResizeObserver also calls its function once when it starts observing.
    const observer = new ResizeObserver(() => showCurrentMove(container));
    showCurrentMove(container);
    observer.observe(container);
    return () => observer.disconnect();
  }, [currentKey]);

  return (
    <div ref={containerRef} className="variation-tree">
      {items.length === 0 ? (
        <p className="variation-tree__empty">
          Aucun coup pour l'instant. Joue le premier coup des Blancs sur
          l'échiquier.
        </p>
      ) : (
        <Line items={items} currentKey={currentKey} onSelect={onSelect} />
      )}
    </div>
  );
}

export default VariationTree;
