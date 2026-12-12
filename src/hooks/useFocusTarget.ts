import { useCallback, useEffect, useRef, useState } from 'react';

export type FocusTargetId =
  | 'job-offers-section'
  | 'board-confidence-section'
  | 'trialists-section'
  | 'academy-squad-section'
  | 'incoming-offers-section'
  | 'deadline-day-section'
  | 'scouting-focuses-section'
  | 'player-concerns-section'
  | 'squad-registration-section'
  | 'sponsors-section'
  | 'medical-treatment-section'
  | 'inbox-urgent-section'
  | (string & {});

export type PlayerModalTab = 'OVERVIEW' | 'STATS' | 'TACTICS' | 'CONTRACT' | 'MEDICAL_TALK';

/**
 * Automatically scrolls to `focusTarget` when a view mounts or switches sub-tabs,
 * applies a 1.5s emerald ring highlight (`ring-2 ring-emerald-400/70`), and clears `focusTarget`.
 */
export function useFocusTarget(
  focusTarget: string | null | undefined,
  onClearFocusTarget?: () => void,
  allowedTargets?: readonly string[],
) {
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const onClearRef = useRef(onClearFocusTarget);
  onClearRef.current = onClearFocusTarget;

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!focusTarget) return;
    if (allowedTargets && !allowedTargets.includes(focusTarget)) return;

    let cancelled = false;
    let retryTimer: number | null = null;

    const triggerScrollAndHighlight = (el: HTMLElement) => {
      if (cancelled) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedTarget(focusTarget);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedTarget((cur) => (cur === focusTarget ? null : cur));
      }, 1500);
      onClearRef.current?.();
    };

    const initialTimer = window.setTimeout(() => {
      if (cancelled) return;
      const el = document.getElementById(focusTarget);
      if (el) {
        triggerScrollAndHighlight(el);
        return;
      }
      // Retry once after SubTabPanel / Suspense finishes rendering
      retryTimer = window.setTimeout(() => {
        if (cancelled) return;
        const retryEl = document.getElementById(focusTarget);
        if (retryEl) {
          triggerScrollAndHighlight(retryEl);
        } else {
          onClearRef.current?.();
        }
      }, 220);
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [focusTarget, allowedTargets]);

  const getFocusHighlightClass = useCallback(
    (targetId: string) =>
      highlightedTarget === targetId
        ? 'ring-2 ring-emerald-400/70 transition-shadow duration-300'
        : 'transition-shadow duration-300',
    [highlightedTarget],
  );

  return { highlightedTarget, getFocusHighlightClass };
}
