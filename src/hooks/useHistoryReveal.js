import { useEffect, useRef } from "react";
import { revealEditor } from "../utils/revealEditor";

// Only an explicit opening/selection changes this key, not history refreshes.
export default function useHistoryReveal(selection) {
  const ref = useRef(null);
  useEffect(() => {
    if (selection) return revealEditor(ref.current, { focusContainer: true });
  }, [selection]);
  return ref;
}
