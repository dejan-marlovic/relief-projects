import { useEffect, useRef } from "react";
import useAutomaticRefresh from "./useAutomaticRefresh";

// Explicit reads own the loading UI. Polls keep the last snapshot interactive
// and yield to an editor, a mutation, or a new query before applying results.
export default function useAutomaticRead(read, blocked) {
  const poll = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    read(controller, false);
    return () => controller.abort();
  }, [read]);

  useEffect(() => () => {
    poll.current?.abort();
    poll.current = null;
  }, [read, blocked]);

  useAutomaticRefresh(async () => {
    if (poll.current) return;
    const controller = new AbortController();
    poll.current = controller;
    try {
      await read(controller, true);
    } finally {
      if (poll.current === controller) poll.current = null;
    }
  }, blocked);
}
