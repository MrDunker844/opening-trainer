import { Game, moveRows } from "../../domain/game";

function MoveList({ game }: { game: Game }) {
  const rows = moveRows(game);

  if (rows.length === 0) {
    return <p className="move-list">Aucun coup joué.</p>;
  }

  return (
    <ol className="move-list">
      {rows.map(({ number, white, black }) => (
        <li key={number}>
          <span className="move-list__number">{number}.</span>
          <span>{white ?? "…"}</span>
          <span>{black}</span>
        </li>
      ))}
    </ol>
  );
}

export default MoveList;
