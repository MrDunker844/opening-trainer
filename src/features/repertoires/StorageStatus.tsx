import type { SaveStatus } from "../../storage";
import type { LoadState } from "./useRepertoires";
import "./repertoires.css";

interface StorageStatusProps {
  load: LoadState;
  saveStatus: SaveStatus;
}

/** Read-only banner after a failed load, otherwise the state of the last save. */
function StorageStatus({ load, saveStatus }: StorageStatusProps) {
  if (load.kind === "loading") {
    return <p className="storage-status">Chargement des répertoires…</p>;
  }

  if (load.kind === "failed") {
    return (
      <div className="storage-status storage-status--blocked" role="alert">
        <p>
          <strong>Lecture seule.</strong> {load.message}
        </p>
        <p>
          Création, renommage, suppression et coups sont désactivés pour ne rien
          écraser. Relance l'appli une fois le problème réglé.
        </p>
      </div>
    );
  }

  switch (saveStatus.kind) {
    case "idle":
      return null;
    case "saving":
      return <p className="storage-status">Enregistrement…</p>;
    case "saved":
      return <p className="storage-status">Enregistré</p>;
    case "error":
      return (
        <p className="storage-status storage-status--error" role="alert">
          {saveStatus.message} Nouvel essai à la prochaine modification.
        </p>
      );
  }
}

export default StorageStatus;
