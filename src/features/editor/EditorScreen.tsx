import type { Repertoire } from "../../domain/repertoire";
import { COLOR_LABELS } from "../repertoires/colorLabels";
import BoardEditor from "./BoardEditor";

interface EditorScreenProps {
  repertoire: Repertoire;
  onBack: () => void;
}

function EditorScreen({ repertoire, onBack }: EditorScreenProps) {
  return (
    <section aria-labelledby="editor-title">
      <button type="button" onClick={onBack}>
        ← Répertoires
      </button>
      <h2 id="editor-title">{repertoire.name}</h2>
      <p>Répertoire {COLOR_LABELS[repertoire.color]}</p>
      {/* Not linked to the repertoire yet: moves played here are not saved. */}
      <BoardEditor />
    </section>
  );
}

export default EditorScreen;
