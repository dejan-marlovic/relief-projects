const pendingReveals = new WeakMap();

export function revealEditor(element) {
  if (!element) return;
  const document = element.ownerDocument;
  const pending = pendingReveals.get(document);
  // A record reveal must not overtake a newly opened editor inside it.
  if (pending && element !== pending.element && element.contains(pending.element)) return;
  pending?.cancel();
  const field = Array.from(element.querySelectorAll("input, textarea, select, button"))
    .find(control => !control.matches(":disabled, [type=hidden]") && !control.closest("[hidden]"));
  (field || element).focus({ preventScroll: true });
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
      element.style.scrollMarginTop = `${Math.ceil(notice?.getBoundingClientRect().height || 0) + 16}px`;
      element.scrollIntoView?.({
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

