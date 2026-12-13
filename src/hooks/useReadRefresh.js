import { useCallback, useState } from "react";

// Related panels share a token so a single refresh updates the whole workflow.
export default function useReadRefresh() {
  const [refresh, setRefresh] = useState({ background: false });
  const reload = useCallback(() => setRefresh({ background: false }), []);
  const poll = useCallback(() => setRefresh({ background: true }), []);
  return [refresh, reload, poll];
}
