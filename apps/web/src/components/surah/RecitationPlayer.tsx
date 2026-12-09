"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { VerseRef } from "@/lib/domain/content";
import {
  IDLE,
  currentVerse,
  recitationStep,
  verseAudioUrl,
  type RecitationEvent,
  type RecitationState,
} from "@/lib/services/reading/recitation";
import { useReader } from "./SurahReader";

type Recitation = {
  state: RecitationState;
  /** Listen on a section: starts it at its first verse, or resumes it where it was paused. */
  listen: (section: number, verses: VerseRef[]) => void;
  pause: () => void;
  /** Stops whatever is playing, without an error (the reader changed the reciter). */
  stop: () => void;
};

const RecitationContext = createContext<Recitation | null>(null);

export function useRecitation(): Recitation {
  const recitation = useContext(RecitationContext);
  if (!recitation) {
    throw new Error("useRecitation must be used inside <RecitationPlayer>");
  }
  return recitation;
}

/**
 * The surah page's one audio player, shared by every section's Listen button, so only one section
 * plays at a time. It streams each verse's file from EveryAyah in the reader's chosen reciter
 * (ADR 0034) and moves to the next verse when one ends; the order itself is `recitationStep`.
 *
 * Phones start audio only from a tap, so Listen calls `play()` inside the tap's own handler, not in
 * an effect after rendering. The following verses play on the same element, which the tap unlocked.
 */
export function RecitationPlayer({ children }: { children: ReactNode }) {
  const { preferences } = useReader();
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<RecitationState>(IDLE);
  // Event handlers read and write the state at once, before React re-renders.
  const current = useRef<RecitationState>(IDLE);
  const reciter = preferences.reciter;

  /** Moves the state on, without touching the audio (it already did what the event says). */
  const update = useCallback((event: RecitationEvent) => {
    const next = recitationStep(current.current, event);
    current.current = next;
    setState(next);
    return next;
  }, []);

  /** Moves the state on and makes the audio follow it. */
  const apply = useCallback(
    (event: RecitationEvent) => {
      const next = update(event);
      const element = audio.current;
      if (!element) {
        return;
      }
      const verse = currentVerse(next);
      if (next.status !== "playing" || !verse) {
        element.pause();
        return;
      }
      const url = verseAudioUrl(reciter, verse);
      if (element.src !== url) {
        element.src = url;
      }
      element.play().catch((error: unknown) => {
        // A newer file or a pause replaced this one before it started: not a failure.
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          update({ type: "failed" });
        }
      });
    },
    [reciter, update],
  );

  const listen = useCallback(
    (section: number, verses: VerseRef[]) => apply({ type: "listen", section, verses }),
    [apply],
  );
  const pause = useCallback(() => apply({ type: "pause" }), [apply]);
  const stop = useCallback(() => apply({ type: "stop" }), [apply]);

  // Leaving the page stops the recitation.
  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, []);

  const recitation = useMemo(() => ({ state, listen, pause, stop }), [state, listen, pause, stop]);

  return (
    <RecitationContext.Provider value={recitation}>
      {children}
      {/* No controls: the Listen buttons are the controls, so the element itself never shows. */}
      <audio
        ref={audio}
        preload="none"
        onEnded={() => apply({ type: "ended" })}
        onError={() => apply({ type: "failed" })}
        // The phone's or the browser's own media controls can pause and play it too.
        onPause={(event) => {
          if (!event.currentTarget.ended && current.current.status === "playing") {
            update({ type: "pause" });
          }
        }}
        onPlay={() => {
          const state = current.current;
          if (state.status === "paused") {
            update({ type: "listen", section: state.section, verses: state.verses });
          }
        }}
      />
    </RecitationContext.Provider>
  );
}
