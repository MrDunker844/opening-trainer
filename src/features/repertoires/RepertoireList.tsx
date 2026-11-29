import { FormEvent, useRef, useState } from "react";
import type { Repertoire, RepertoireColor } from "../../domain/repertoire";
import { COLOR_LABELS, COLORS } from "./colorLabels";
import NewRepertoireImport from "./NewRepertoireImport";
import RepertoireItem from "./RepertoireItem";
import "./repertoires.css";

interface RepertoireListProps {
  repertoires: readonly Repertoire[];
  readOnly: boolean;
  onCreate: (name: string, color: RepertoireColor) => void;
  onInsert: (repertoire: Repertoire) => Repertoire | null;
  onOpen: (id: string) => void;
  onTrain: (id: string) => void;
  onUpdate: (repertoire: Repertoire) => void;
  onRemove: (id: string) => void;
}

function RepertoireList({
  repertoires,
  readOnly,
  onCreate,
  onInsert,
  onOpen,
  onTrain,
  onUpdate,
  onRemove,
}: RepertoireListProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<RepertoireColor>("white");
  const canCreate = !readOnly && name.trim() !== "";
  const [importing, setImporting] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);

  function closeImport() {
    setImporting(false);
    // The focus was in the panel, which disappears.
    importButton.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate) return;
    onCreate(name, color);
    setName("");
  }

  return (
    <div className="repertoire-list">
      {/* Read-only means the load failed: we do not know that there is none. */}
      {repertoires.length === 0 && !readOnly && (
        <p className="repertoire-list__empty">
          Aucun répertoire pour l'instant. Écris un nom, choisis ta couleur et
          clique sur « Créer ».
        </p>
      )}

      {repertoires.length > 0 && COLORS.map((section) => {
        const items = repertoires.filter((item) => item.color === section);
        const headingId = `repertoires-${section}`;
        return (
          <section key={section} aria-labelledby={headingId}>
            <h2 id={headingId}>{COLOR_LABELS[section]}</h2>
            {items.length === 0 ? (
              <p className="repertoire-list__empty">Aucun répertoire.</p>
            ) : (
              <ul className="repertoire-list__items">
                {items.map((repertoire) => (
                  <RepertoireItem
                    key={repertoire.id}
                    repertoire={repertoire}
                    readOnly={readOnly}
                    onOpen={onOpen}
                    onTrain={onTrain}
                    onUpdate={onUpdate}
                    onRemove={onRemove}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <form className="repertoire-list__form" onSubmit={handleSubmit}>
        <fieldset disabled={readOnly}>
          <input
            type="text"
            aria-label="Nom du répertoire"
            placeholder="Nom du répertoire"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {COLORS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="color"
                value={value}
                checked={color === value}
                onChange={() => setColor(value)}
              />
              {COLOR_LABELS[value]}
            </label>
          ))}
          <button type="submit" disabled={!canCreate}>
            Créer
          </button>
        </fieldset>
      </form>

      <button
        ref={importButton}
        type="button"
        aria-expanded={importing}
        disabled={readOnly}
        onClick={() => (importing ? closeImport() : setImporting(true))}
      >
        Importer un PGN
      </button>
      {importing && !readOnly && (
        <div className="repertoire-list__import">
          <NewRepertoireImport
            onInsert={onInsert}
            onOpen={onOpen}
            onClose={closeImport}
          />
        </div>
      )}
    </div>
  );
}

export default RepertoireList;
