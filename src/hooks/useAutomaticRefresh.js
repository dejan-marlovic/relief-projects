import { useEffect, useRef } from "react";

// Refresh visible views without interrupting drafts or overlapping requests.
export default function useAutomaticRefresh(refresh, blocked = false) {
  const latest = useRef();
  latest.current = { refresh, blocked };
  useEffect(() => {
    let last = 0;
    let focusTimer;
    const update = () => {
      if (document.visibilityState === "hidden" || latest.current.blocked || Date.now() - last < 1000) return;
      last = Date.now();
      latest.current.refresh();
    };
    // Let the click that reactivates the window open its editor before a
    // background read temporarily disables actions. Recheck blocked in update.
    const onFocus = () => {
      clearTimeout(focusTimer);
      focusTimer = setTimeout(update, 300);
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", update);
    document.addEventListener("visibilitychange", onFocus);
    const timer = setInterval(update, 30000);
    return () => {
      clearInterval(timer);
      clearTimeout(focusTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", update);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
}
