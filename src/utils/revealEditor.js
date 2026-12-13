const pendingReveals = new WeakMap();

export function revealEditor(element, { focusContainer = false } = {}) {
  if (!element) return;
  const document = element.ownerDocument;
  const pending = pendingReveals.get(document);
  // A record reveal must not overtake a newly opened editor inside it.
  if (pending && element !== pending.element && element.contains(pending.element)) return;
  pending?.cancel();
  const available = control => !control.matches(":disabled, [type=hidden], [readonly]") &&
    !control.closest('[hidden], [aria-hidden="true"]') &&
    !Array.from(element.querySelectorAll("details:not([open])")).some(details => details.contains(control));
  // Read-only review panels can contain disclosure and guidance buttons before
  // the actual note field. Prefer editable fields over those supporting controls.
  const field = Array.from(element.querySelectorAll("[data-reveal-focus]")).find(available) ||
    Array.from(element.querySelectorAll("input, textarea, select")).find(available) ||
    Array.from(element.querySelectorAll("button")).find(available);
  (focusContainer ? element : field || element).focus({ preventScroll: true });
  // Registration adds the editor notice in a separate React commit. Wait for
  // that layout to paint before measuring it and starting smooth scrolling.
  let frame;
  const clear = () => {
    if (pendingReveals.get(document)?.cancel === cancel) pendingReveals.delete(document);
  };
  const cancel = () => { cancelAnimationFrame(frame); clear(); };
  pendingReveals.set(document, { element, cancel });
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      clear();
      if (!element.isConnected) return;
      const notice = element.ownerDocument.querySelector("[data-open-editor-notice]");
      const inset = Math.ceil(notice?.getBoundingClientRect().height || 0) + 16;
      // Keep short form headings visible, but do not leave the focused field
      // below the viewport when a long captured decision precedes it.
      const target = element.matches("form") && field &&
        field.getBoundingClientRect().top - element.getBoundingClientRect().top > Math.max(0, window.innerHeight - inset) / 2 ? field : element;
      target.style.scrollMarginTop = `${inset}px`;
      target.scrollIntoView?.({
        // Newly opened forms also insert notices and disabled-action hints.
        // Avoid an animated scroll that browser anchoring can interrupt as
        // those controls settle. Record navigation can still scroll smoothly.
        behavior: element.matches("form") || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth",
        block: "start",
      });
    });
  });
  return cancel;
}

