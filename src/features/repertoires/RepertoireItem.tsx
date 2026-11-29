import { FormEvent, KeyboardEvent, useState } from "react";
import { renameRepertoire, Repertoire } from "../../domain/repertoire";

interface RepertoireItemProps {
  repertoire: Repertoire;
  readOnly: boolean;
  onOpen: (id: string) => void;
  onTrain: (id: string) => void;
  onUpdate: (repertoire: Repertoire) => void;
  onRemove: (id: string) => void;
}

type Mode =
  | { readonly kind: "view" }
  | { readonly kind: "renaming"; readonly draft: string }
  | { readonly kind: "confirming" };

/**
 * One row of the list: open, train, rename in place, or delete after a
 * confirmation.
 */
function RepertoireItem({
  repertoire,
  readOnly,
  onOpen,
  onTrain,
  onUpdate,
  onRemove,
}: RepertoireItemProps) {
  const [mode, setMode] = useState<Mode>({ kind: "view" });
  const close = () => setMode({ kind: "view" });
  const hasMoves = repertoire.root.children.length > 0;

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") close();
  }

  if (mode.kind === "renaming") {
    // null while the draft is empty: the name cannot be saved.
    const renamed = renameRepertoire(repertoire, mode.draft);

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      if (readOnly || !renamed) return;
      onUpdate(renamed);
      close();
    }

    return (
      <li key="renaming" className="repertoire-list__item">
        <form
          className="repertoire-list__rename"
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
        >
          <input
            type="text"
            aria-label={`Nouveau nom de ${repertoire.name}`}
            aria-invalid={!renamed}
            autoFocus
            value={mode.draft}
            onChange={(event) =>
              setMode({ kind: "renaming", draft: event.target.value })
            }
          />
          <button type="submit" disabled={readOnly || !renamed}>
            Enregistrer
          </button>
          <button type="button" onClick={close}>
            Annuler
          </button>
          {!renamed && (
            <span className="repertoire-list__error" role="alert">
              Le nom ne peut pas être vide.
            </span>
          )}
        </form>
      </li>
    );
  }

  if (mode.kind === "confirming") {
    return (
      // The keys make React create new elements for each mode instead of reusing
      // the buttons of the previous one: autoFocus only works on a new element.
      <li
        key="confirming"
        className="repertoire-list__item"
        onKeyDown={handleKeyDown}
      >
        <span>
          Supprimer « {repertoire.name} » et tous ses coups ? C'est définitif.
        </span>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onRemove(repertoire.id)}
        >
          Confirmer la suppression
        </button>
        {/* Focused first, so that pressing Enter twice deletes nothing. */}
        <button type="button" autoFocus onClick={close}>
          Annuler
        </button>
      </li>
    );
  }

  return (
    <li key="view" className="repertoire-list__item">
      <button
        type="button"
        className="repertoire-list__open"
        onClick={() => onOpen(repertoire.id)}
      >
        {repertoire.name}
      </button>
      <button
        type="button"
        aria-label={`S'entraîner sur ${repertoire.name}`}
        title={hasMoves ? undefined : "Ajoute d'abord des coups"}
        disabled={!hasMoves}
        onClick={() => onTrain(repertoire.id)}
      >
        S'entraîner
      </button>
      <button
        type="button"
        aria-label={`Renommer ${repertoire.name}`}
        disabled={readOnly}
        onClick={() => setMode({ kind: "renaming", draft: repertoire.name })}
      >
        Renommer
      </button>
      <button
        type="button"
        aria-label={`Supprimer ${repertoire.name}`}
        disabled={readOnly}
        onClick={() => setMode({ kind: "confirming" })}
      >
        Supprimer
      </button>
    </li>
  );
}

export default RepertoireItem;
