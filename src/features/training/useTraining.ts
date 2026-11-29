import { useEffect, useState } from "react";
import type { PromotionPiece } from "../../domain/game";
import type { Repertoire } from "../../domain/repertoire";
import {
  nextLine,
  playBotMove,
  playUserMove,
  startTraining,
  TrainingSession,
} from "../../domain/training";

/** Time the opponent takes to answer. */
const BOT_DELAY_MS = 500;

interface TrainingState {
  readonly session: TrainingSession;
  /** My last move was prepared but was not the one of the target line. */
  readonly leftTarget: boolean;
}

/**
 * A training session on a repertoire: holds the current state, makes the bot
 * answer after a delay and passes the user's actions to the domain.
 * `session` is null if the repertoire has no moves.
 *
 * The actions of the domain draw random numbers, so they are never called inside
 * a function given to `setState` (React calls those twice in StrictMode).
 */
export function useTraining(repertoire: Repertoire) {
  const [state, setState] = useState<TrainingState | null>(() => {
    const session = startTraining(repertoire);
    return session && { session, leftTarget: false };
  });
  const session = state?.session ?? null;

  // The cleanup cancels the pending move when the screen is left, and when
  // StrictMode runs the effect a second time: only one move is played.
  useEffect(() => {
    if (session?.phase !== "bot") return;

    const timer = window.setTimeout(() => {
      const next = playBotMove(session);
      if (next) {
        setState((current) => current && { ...current, session: next });
      }
    }, BOT_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [session]);

  /** Returns true if the move was accepted. */
  function play(from: string, to: string, promotion?: PromotionPiece): boolean {
    if (!session) return false;

    const result = playUserMove(session, from, to, promotion);
    // An illegal move changes nothing, not even the messages.
    if (!result || result.outcome === "illegal") return false;

    setState({ session: result.session, leftTarget: result.leftTarget });
    return result.outcome === "correct";
  }

  function next() {
    if (!session) return;
    const started = nextLine(session);
    if (started) setState({ session: started, leftTarget: false });
  }

  return { session, leftTarget: state?.leftTarget ?? false, play, next };
}
