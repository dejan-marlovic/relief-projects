import { useState } from "react";

export function isDateField(target) {
  return target?.type === "date" || target?.type === "datetime-local";
}

// Native pickers can emit valid intermediate dates while browsing months.
// Keep updating the draft but suspend the editor's debounce until focus leaves.
export default function useDateEditing() {
  const [dateFocused, setDateFocused] = useState(false);
  const dateEvents = {
    onFocusCapture: event => { if (isDateField(event.target)) setDateFocused(true); },
    onBlurCapture: event => { if (isDateField(event.target)) setDateFocused(false); }
  };
  return { dateFocused, dateEvents, resetDateFocus: () => setDateFocused(false) };
}

// Queued editors schedule writes outside React effects. Guard the queue itself
// so retries scheduled by a previous in-flight save also wait for the picker.
export function queuedDateEvents(session, flush) {
  return {
    onFocus() {
      if (session.current) session.current.dateFocused = true;
    },
    onBlur(event) {
      const current = session.current;
      if (!current) return;
      current.dateFocused = false;
      if (!isDateField(event.relatedTarget)) flush();
    }
  };
}
