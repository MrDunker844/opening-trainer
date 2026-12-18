import { useState } from "react";
import EditorScreen from "./features/editor/EditorScreen";
import RepertoireList from "./features/repertoires/RepertoireList";
import StorageStatus from "./features/repertoires/StorageStatus";
import { useRepertoires } from "./features/repertoires/useRepertoires";
import TrainingScreen from "./features/training/TrainingScreen";

/** Which screen is shown. There is no router. */
type Screen =
  | { readonly kind: "list" }
  | { readonly kind: "editor"; readonly id: string }
  | {
      readonly kind: "training";
      readonly id: string;
      /** The screen the training was started from, shown again on leaving. */
      readonly from: "list" | "editor";
    };

function App() {
  const {
    repertoires,
    load,
    readOnly,
    saveStatus,
    create,
    insert,
    update,
    remove,
  } = useRepertoires();
  const [screen, setScreen] = useState<Screen>({ kind: "list" });
  // Undefined on the list, and if the repertoire of the screen does not exist.
  const open =
    screen.kind === "list"
      ? undefined
      : repertoires.find((repertoire) => repertoire.id === screen.id);

  const showList = () => setScreen({ kind: "list" });
  const showEditor = (id: string) => setScreen({ kind: "editor", id });

  function renderScreen() {
    // Nothing while loading: an empty list would look like lost data.
    if (load.kind === "loading") return null;

    if (screen.kind === "training" && open) {
      const { id, from } = screen;
      return (
        <TrainingScreen
          // Each training starts from zero.
          key={id}
          repertoire={open}
          onChange={update}
          onQuit={() => (from === "editor" ? showEditor(id) : showList())}
        />
      );
    }

    if (screen.kind === "editor" && open) {
      return (
        <EditorScreen
          // A new editor for each repertoire: path, orientation and pending
          // promotion start again from zero.
          key={open.id}
          repertoire={open}
          readOnly={readOnly}
          onChange={update}
          onBack={showList}
          onTrain={() =>
            setScreen({ kind: "training", id: open.id, from: "editor" })
          }
        />
      );
    }

    return (
      <RepertoireList
        repertoires={repertoires}
        readOnly={readOnly}
        onCreate={create}
        onInsert={insert}
        onOpen={showEditor}
        onTrain={(id) => setScreen({ kind: "training", id, from: "list" })}
        onUpdate={update}
        onRemove={remove}
      />
    );
  }

  return (
    <main className="app">
      <header className="app__header">
        <h1>Opening Trainer</h1>
        <StorageStatus load={load} saveStatus={saveStatus} />
      </header>
      {renderScreen()}
    </main>
  );
}

export default App;
