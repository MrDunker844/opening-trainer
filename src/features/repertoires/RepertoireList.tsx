import { FormEvent, useState } from "react";
import type { Repertoire, RepertoireColor } from "../../domain/repertoire";
import { COLOR_LABELS, COLORS } from "./colorLabels";
import RepertoireItem from "./RepertoireItem";
import "./repertoires.css";

interface RepertoireListProps {
  repertoires: readonly Repertoire[];
  readOnly: boolean;
  onCreate: (name: string, color: RepertoireColor) => void;
  onOpen: (id: string) => void;
  onUpdate: (repertoire: Repertoire) => void;
  onRemove: (id: string) => void;
}

function RepertoireList({
  repertoires,
  readOnly,
  onCreate,
  onOpen,
  onUpdate,
  onRemove,
}: RepertoireListProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<RepertoireColor>("white");
  const canCreate = !readOnly && name.trim() !== "";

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
    </div>
  );
}

export default RepertoireList;
