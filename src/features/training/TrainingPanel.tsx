import { formatLine, moveNumberLabel } from "../../domain/moveNumber";
import { findNode, lineAt } from "../../domain/repertoire";
import { dueCount } from "../../domain/review";
import {
  currentComments,
  FAILURES_BEFORE_SOLUTION,
  roundProgress,
  TrainingSession,
} from "../../domain/training";

interface TrainingPanelProps {
  session: TrainingSession;
  /** The last move was prepared but was not the one of the target line. */
  leftTarget: boolean;
  onNext: () => void;
}

/** The messages shown next to the board during a training session. */
function TrainingPanel({ session, leftTarget, onNext }: TrainingPanelProps) {
  const { repertoire, path, phase, failures, solutions, newRound } = session;
  const node = findNode(repertoire.root, path) ?? repertoire.root;
  const line = lineAt(repertoire.root, path);
  const { done, total } = roundProgress(session);
  const lineOver = phase === "line-over";

  return (
    <div className="training-panel">
      {session.mode === "review" ? (
        <p className="training-panel__progress">
          À réviser aujourd'hui : {dueCount(repertoire, new Date())}
        </p>
      ) : (
        <p className="training-panel__progress">
          Lignes faites : {done} / {total}{" "}
          {newRound && <strong>(Nouveau tour)</strong>}
        </p>
      )}

      {/* Always present, so that screen readers announce what appears in it. */}
      <div className="training-panel__messages" role="status">
        {!lineOver && (
          <p className="training-panel__turn">
            {phase === "user" ? "À toi de jouer" : "L'adversaire joue…"}
          </p>
        )}
        {leftTarget && (
          <p className="training-panel__info">
            Coup du répertoire, mais pas celui de la ligne prévue.
          </p>
        )}
        {failures > 0 && (
          <p className="training-panel__error">
            Ce coup n'est pas dans le répertoire (
            {Math.min(failures, FAILURES_BEFORE_SOLUTION)}/
            {FAILURES_BEFORE_SOLUTION}).
          </p>
        )}
        {solutions.length > 0 && (
          <p className="training-panel__solution">
            {solutions.length === 1 ? "Solution" : "Solutions"} :{" "}
            {solutions
              .map(({ san }) => moveNumberLabel(node.fen, true) + san)
              .join(", ")}
          </p>
        )}
        {lineOver && line && (
          <>
            <p className="training-panel__turn">Ligne terminée</p>
            <p>{formatLine(line.startFen, line.moves)}</p>
          </>
        )}
      </div>

      {lineOver && (
        <button type="button" autoFocus onClick={onNext}>
          Ligne suivante
        </button>
      )}

      {currentComments(session).map((comment, index) => (
        <p key={index} className="training-panel__comment">
          {comment}
        </p>
      ))}
    </div>
  );
}

export default TrainingPanel;
