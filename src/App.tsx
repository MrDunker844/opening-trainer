import BoardEditor from "./features/editor/BoardEditor";
import StorageDebug from "./features/repertoires/StorageDebug";

function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
      <h1>Opening Trainer</h1>
      <StorageDebug />
      <BoardEditor />
    </main>
  );
}

export default App;
