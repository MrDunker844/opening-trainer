import BoardEditor from "./features/editor/BoardEditor";
import RepertoireList from "./features/repertoires/RepertoireList";
import StorageStatus from "./features/repertoires/StorageStatus";
import { useRepertoires } from "./features/repertoires/useRepertoires";

function App() {
  const { repertoires, load, readOnly, saveStatus, create } = useRepertoires();

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
      <h1>Opening Trainer</h1>
      <StorageStatus load={load} saveStatus={saveStatus} />
      <RepertoireList
        repertoires={repertoires}
        readOnly={readOnly}
        onCreate={create}
      />
      {/* Not linked to a repertoire yet: that comes with the editor screen. */}
      <BoardEditor />
    </main>
  );
}

export default App;
