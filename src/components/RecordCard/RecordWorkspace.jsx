import React, { useLayoutEffect, useRef } from "react";

/** Keep summary disclosures mounted and the detail keyed across list refreshes. */
export default function RecordWorkspace({ records = [], selected, onOpen, className, detail, children }) {
  const list = useRef(null);
  const previous = useRef(selected);
  const openerTop = useRef(null);

  useLayoutEffect(() => {
    const closed = previous.current;
    previous.current = selected;
    if (selected != null || closed == null) return;

    const opener = Array.from(list.current.querySelectorAll("[data-record-opener]"))
      .find(button => button.dataset.recordOpener === String(closed));
    const target = opener || list.current;
    const card = opener?.closest("[data-record-card]");
    if (card && window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
      card.animate?.([{ backgroundColor: "var(--color-primary-a08)" }, { backgroundColor: getComputedStyle(card).backgroundColor }], { duration: 300 });
    }
    target.focus({ preventScroll: true });
    const top = openerTop.current;
    openerTop.current = null;
    if (opener && top != null && top >= 0 && top < window.innerHeight) {
      const offset = opener.getBoundingClientRect().top - top;
      if (offset) window.scrollBy(0, offset);
      opener.scrollIntoView?.({ block: "nearest" });
    } else {
      target.scrollIntoView?.({ block: "nearest" });
    }
  }, [selected]);

  const selectedIndex = records.findIndex(record => String(record.id) === String(selected));
  const rows = records.map((record, index) => children(record,
    index === selectedIndex ? { hidden: true, style: { display: "none" } } : {},
    {
      "data-record-opener": record.id,
      onClick: event => {
        openerTop.current = event.currentTarget.getBoundingClientRect().top;
        onOpen(record.id);
      },
    }
  ));

  // A schedule link or a changed filter can leave the open record outside this page.
  if (selected != null) {
    rows.splice(Math.max(0, selectedIndex), 0,
      <li data-workspace-detail="" key="detail" style={{ display: "contents" }}>{detail}</li>
    );
  }
  return <ul ref={list} tabIndex={-1} className={className}>{rows}</ul>;
}
