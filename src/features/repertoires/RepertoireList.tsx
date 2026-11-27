import { FormEvent, useState } from "react";
import type { Repertoire, RepertoireColor } from "../../domain/repertoire";
import "./repertoires.css";

const COLOR_LABELS: Record<RepertoireColor, string> = {
  white: "Blancs",
  black: "Noirs",
};

interface RepertoireListProps {
  repertoires: readonly Repertoire[];
  readOnly: boolean;
  onCreate: (name: string, color: RepertoireColor) => void;
}

function RepertoireList({ repertoires, readOnly, onCreate }: RepertoireListProps) {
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
    <section className="repertoire-list" aria-label="Répertoires">
      {repertoires.length === 0 ? (
        <p>Aucun répertoire.</p>
      ) : (
        <ul className="repertoire-list__items">
          {repertoires.map((repertoire) => (
            <li key={repertoire.id}>
              {repertoire.name}{" "}
              <span className="repertoire-list__color">
                ({COLOR_LABELS[repertoire.color]})
              </span>
            </li>
          ))}
        </ul>
      )}

      <form className="repertoire-list__form" onSubmit={handleSubmit}>
        <fieldset disabled={readOnly}>
          <input
            type="text"
            aria-label="Nom du répertoire"
            placeholder="Nom du répertoire"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {(Object.keys(COLOR_LABELS) as RepertoireColor[]).map((value) => (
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
    </section>
  );
}

export default RepertoireList;
