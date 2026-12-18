import { useEffect, useState } from "react";
import type { PromotionPiece } from "../../domain/game";
import { listLines, Repertoire } from "../../domain/repertoire";
import { createReviewScheduler, ReviewScheduler } from "../../domain/review";
import {
  nextLine,
  nextReviewLine,
  playBotMove,
  playUserMove,
  startReview,
  startTraining,
  TrainingSession,
} from "../../domain/training";

/** Time the opponent takes to answer. */
const BOT_DELAY_MS = 500;

/** Loading of the spaced repetition scheduler (ts-fsrs loads its model). */
export type SchedulerStatus = "loading" | "ready" | "failed";

export type TrainingState =
  /** The repertoire has no moves. */
  | { readonly kind: "empty" }
  /** Nothing left to review today: free training may start. */
  | { readonly kind: "reviews-done" }
  | {
      readonly kind: "training";
      readonly session: TrainingSession;
      /** My last move was prepared but was not the one of the target line. */
      readonly leftTarget: boolean;
    };

function initialState(repertoire: Repertoire): TrainingState {
  if (listLines(repertoire.root).length === 0) return { kind: "empty" };
  const session = startReview(repertoire, new Date());
  return session
    ? { kind: "training", session, leftTarget: false }
    : { kind: "reviews-done" };
}

/**
 * A training session on a repertoire: reviews first, then free training once
 * nothing is due. Holds the current state, makes the bot answer after a delay
 * and passes the user's actions to the domain. Every graded move gives a new
 * repertoire, passed to `onChange` to be saved.
 *
 * The actions of the domain draw random numbers, so they are never called inside
 * a function given to `setState` (React calls those twice in StrictMode).
 */
export function useTraining(
  repertoire: Repertoire,
  onChange: (repertoire: Repertoire) => void,
) {
  const [state, setState] = useState<TrainingState>(() =>
    initialState(repertoire),
  );
  // The repertoire with the cards recorded so far, for the free training.
  const [latest, setLatest] = useState(repertoire);
  const [scheduler, setScheduler] = useState<ReviewScheduler | null>(null);
  const [schedulerStatus, setSchedulerStatus] =
    useState<SchedulerStatus>("loading");
  const session = state.kind === "training" ? state.session : null;

  useEffect(() => {
    let cancelled = false;
    createReviewScheduler().then(
      (created) => {
        if (cancelled) return;
        setScheduler(created);
        setSchedulerStatus("ready");
      },
      (error: unknown) => {
        console.error("Cannot create the review scheduler", error);
        if (!cancelled) setSchedulerStatus("failed");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // The cleanup cancels the pending move when the screen is left, and when
  // StrictMode runs the effect a second time: only one move is played.
  useEffect(() => {
    if (session?.phase !== "bot") return;

    const timer = window.setTimeout(() => {
      const next = playBotMove(session);
      if (next) {
        setState((current) =>
          current.kind === "training" ? { ...current, session: next } : current,
        );
      }
    }, BOT_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [session]);

  /** Returns true if the move was accepted. */
  function play(from: string, to: string, promotion?: PromotionPiece): boolean {
    if (!session) return false;

    const grading = scheduler ? { scheduler, now: new Date() } : undefined;
    const result = playUserMove(
      session,
      from,
      to,
      promotion,
      Math.random,
      grading,
    );
    // An illegal move changes nothing, not even the messages.
    if (!result || result.outcome === "illegal") return false;

    setState({
      kind: "training",
      session: result.session,
      leftTarget: result.leftTarget,
    });
    if (result.session.repertoire !== session.repertoire) {
      setLatest(result.session.repertoire);
      onChange(result.session.repertoire);
    }
    return result.outcome === "correct";
  }

  function next() {
    if (!session) return;

    if (session.mode === "free") {
      const started = nextLine(session);
      if (started) setState({ kind: "training", session: started, leftTarget: false });
      return;
    }
    if (session.phase !== "line-over") return;
    const started = nextReviewLine(session, new Date());
    setState(
      started
        ? { kind: "training", session: started, leftTarget: false }
        : { kind: "reviews-done" },
    );
  }

  /** Free training, which records nothing. */
  function startFree() {
    const started = startTraining(latest);
    if (started) setState({ kind: "training", session: started, leftTarget: false });
  }

  return { state, schedulerStatus, play, next, startFree };
}
