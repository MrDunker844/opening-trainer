import { useState } from "react";
import EditorScreen from "./features/editor/EditorScreen";
import RepertoireList from "./features/repertoires/RepertoireList";
import StorageStatus from "./features/repertoires/StorageStatus";
import { useRepertoires } from "./features/repertoires/useRepertoires";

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
  // Which screen is shown: the list (null) or the editor of one repertoire.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = repertoires.find((repertoire) => repertoire.id === openId);

  return (
    <main className="app">
      <header className="app__header">
        <h1>Opening Trainer</h1>
        <StorageStatus load={load} saveStatus={saveStatus} />
      </header>
      {/* Nothing while loading: an empty list would look like lost data. */}
      {load.kind === "loading" ? null : open ? (
        <EditorScreen
          // A new editor for each repertoire: path, orientation and pending
          // promotion start again from zero.
          key={open.id}
          repertoire={open}
          readOnly={readOnly}
          onChange={update}
          onBack={() => setOpenId(null)}
        />
      ) : (
        <RepertoireList
          repertoires={repertoires}
          readOnly={readOnly}
          onCreate={create}
          onInsert={insert}
          onOpen={setOpenId}
          onUpdate={update}
          onRemove={remove}
        />
      )}
    </main>
  );
}

export default App;
