import type { Repertoire } from "../../domain/repertoire";
import { COLOR_LABELS } from "../repertoires/colorLabels";
import BoardEditor from "./BoardEditor";

interface EditorScreenProps {
  repertoire: Repertoire;
  readOnly: boolean;
  onChange: (repertoire: Repertoire) => void;
  onBack: () => void;
}

function EditorScreen({ repertoire, readOnly, onChange, onBack }: EditorScreenProps) {
  return (
    <section className="editor-screen" aria-labelledby="editor-title">
      <div className="editor-screen__header">
        <button type="button" onClick={onBack}>
          ← Répertoires
        </button>
        <h2 id="editor-title">{repertoire.name}</h2>
        <p>Répertoire {COLOR_LABELS[repertoire.color]}</p>
      </div>
      <BoardEditor repertoire={repertoire} readOnly={readOnly} onChange={onChange} />
    </section>
  );
}

export default EditorScreen;
