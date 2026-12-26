import React, { createContext, useCallback, useContext, useMemo, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { ProjectContext } from "../../context/ProjectContext";
import styles from "./ProjectCloseout.module.scss";

const ReviewContext = createContext(null);
export const useReviewTarget = () => useContext(ReviewContext);
export const reviewLink = (path, projectId, record = "", page = 0) =>
  path + "?" + new URLSearchParams({ closeoutProject: projectId, record, page });

// A link never switches the selected project or grants access to a record.
export function CloseoutDestination({ children }) {
  const { selectedProjectId } = useContext(ProjectContext);
  const { search, pathname } = useLocation();
  const target = useMemo(() => {
    const query = new URLSearchParams(search);
    if (!selectedProjectId || query.get("closeoutProject") !== String(selectedProjectId)) return null;
    const page = Number(query.get("page"));
    return { record: query.get("record"), page: Number.isSafeInteger(page) && page >= 0 && page < 100000 ? page : 0 };
  }, [selectedProjectId, search]);
  return <ReviewContext.Provider value={target}>
    {target && pathname !== "/project" && <nav className={styles.returnBar} aria-label="Closeout navigation">
      <Link to={reviewLink("/project", selectedProjectId, pathname.slice(1))}>← Return to Closeout &amp; archive</Link>
      {target.record && <span>Reviewing {pathname === "/documents" ? target.record.replaceAll("_", " ") : "record #" + target.record}</span>}
    </nav>}
    {children}
  </ReviewContext.Provider>;
}

// Reveal once, so background refreshes never move the user back to the row.
export function useReviewFocus() {
  const seen = useRef(null);
  return useCallback(node => {
    if (!node || seen.current === node) return;
    seen.current = node;
    if (node.tagName === "DETAILS") node.open = true;
    const workflow = node.querySelector("[data-risk-workflow]");
    if (workflow) workflow.open = true;
    node.classList.add(styles.highlight);
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
    node.scrollIntoView?.({ block: "start", inline: "nearest" });
  }, []);
}
