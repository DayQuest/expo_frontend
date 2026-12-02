import { useEffect, useRef, useState } from 'react';

import { MAX_RECORD_SECONDS } from './recorder-shared';

/**
 * Counts recorded footage, not wall time: paused stretches don't count.
 * Calls `onLimit` once when the take reaches MAX_RECORD_SECONDS.
 */
export function useRecordingClock(onLimit: () => void) {
  const accumulatedMs = useRef(0);
  const segmentStart = useRef<number | null>(null);
  const limitFired = useRef(false);
  const onLimitRef = useRef(onLimit);
  const [elapsed, setElapsed] = useState(0);
  const [ticking, setTicking] = useState(false);

  useEffect(() => {
    onLimitRef.current = onLimit;
  }, [onLimit]);

  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => {
      const ms =
        accumulatedMs.current + (segmentStart.current != null ? Date.now() - segmentStart.current : 0);
      setElapsed(ms / 1000);
      if (ms >= MAX_RECORD_SECONDS * 1000 && !limitFired.current) {
        limitFired.current = true;
        onLimitRef.current();
      }
    }, 200);
    return () => clearInterval(id);
  }, [ticking]);

  const freeze = () => {
    if (segmentStart.current != null) {
      accumulatedMs.current += Date.now() - segmentStart.current;
      segmentStart.current = null;
    }
    setElapsed(accumulatedMs.current / 1000);
    setTicking(false);
  };

  return {
    /** Seconds of footage so far (updates ~5x per second). */
    elapsed,
    start() {
      accumulatedMs.current = 0;
      limitFired.current = false;
      segmentStart.current = Date.now();
      setElapsed(0);
      setTicking(true);
    },
    pause: freeze,
    resume() {
      segmentStart.current = Date.now();
      setTicking(true);
    },
    stop: freeze,
    /** Exact milliseconds of footage right now (for the min-length guard). */
    recordedMs() {
      return (
        accumulatedMs.current + (segmentStart.current != null ? Date.now() - segmentStart.current : 0)
      );
    },
  };
}
