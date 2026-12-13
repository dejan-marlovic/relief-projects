import { revealEditor } from "./revealEditor";

test("centers the first field when the table is shorter than the window", () => {
  const frames = [];
  jest.spyOn(window, "requestAnimationFrame").mockImplementation(cb => frames.push(cb));
  const table = document.createElement("div");
  table.style.overflowY = "auto";
  Object.defineProperties(table, { clientHeight: { value: 300 }, scrollHeight: { value: 1500 } });
  table.innerHTML = '<form><input aria-label="Amount returned" /></form>';
  const form = table.querySelector("form");
  const input = form.querySelector("input");
  input.getBoundingClientRect = () => ({ top: 250 });
  input.scrollIntoView = jest.fn();
  document.body.append(table);
  try {
    revealEditor(form);
    frames.shift()(); frames.shift()();
    expect(input).toHaveFocus();
    expect(input.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
  } finally { table.remove(); jest.restoreAllMocks(); }
});

test("focuses the editable review note and reveals it below a long decision summary", () => {
  const frames = [];
  jest.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frames.push(callback); return frames.length; });
  const form = document.createElement("form");
  form.innerHTML = '<button>Show guidance</button><input readonly /><details><summary>History</summary><input /></details><textarea aria-label="Report review note"></textarea>';
  const note = form.querySelector("textarea");
  form.getBoundingClientRect = () => ({ top: 100 });
  note.getBoundingClientRect = () => ({ top: 1500 });
  form.scrollIntoView = jest.fn();
  note.scrollIntoView = jest.fn();
  document.body.append(form);
  try {
    revealEditor(form);
    expect(document.activeElement).toBe(note);
    frames.shift()(); frames.shift()();
    expect(note.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    expect(note.style.scrollMarginTop).toBe("16px");
    expect(form.scrollIntoView).not.toHaveBeenCalled();
  } finally { form.remove(); jest.restoreAllMocks(); }
});

test("measures the newly mounted notice after layout and cancels stale reveals", () => {
  let frames = new Map(), next = 0;
  jest.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frames.set(++next, callback); return next; });
  jest.spyOn(window, "cancelAnimationFrame").mockImplementation(id => frames.delete(id));
  const flush = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); };
  const form = document.createElement("form");
  form.innerHTML = '<input aria-label="Response" />';
  form.scrollIntoView = jest.fn();
  document.body.append(form);
  const notice = document.createElement("aside");
  notice.dataset.openEditorNotice = "";
  notice.getBoundingClientRect = () => ({ height: 84 });
  try {
    revealEditor(form);
    expect(form.scrollIntoView).not.toHaveBeenCalled();
    document.body.append(notice);
    flush();
    expect(form.scrollIntoView).not.toHaveBeenCalled();
    flush();
    expect(form.style.scrollMarginTop).toBe("100px");
    expect(form.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(form.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    const cancel = revealEditor(form);
    flush(); cancel(); flush();
    expect(form.scrollIntoView).toHaveBeenCalledTimes(1);
    revealEditor(form); form.remove(); flush(); flush();
    expect(form.scrollIntoView).toHaveBeenCalledTimes(1);
  } finally { form.remove(); notice.remove(); jest.restoreAllMocks(); }
});

test("a newly opened form wins over a pending parent record reveal", () => {
  let frames = new Map(), next = 0;
  jest.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frames.set(++next, callback); return next; });
  jest.spyOn(window, "cancelAnimationFrame").mockImplementation(id => frames.delete(id));
  const flush = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); };
  const record = document.createElement("section");
  const form = document.createElement("form");
  record.append(form); document.body.append(record);
  record.scrollIntoView = jest.fn(); form.scrollIntoView = jest.fn();
  try {
    revealEditor(record);
    revealEditor(form);
    revealEditor(record);
    flush(); flush();
    expect(record.scrollIntoView).not.toHaveBeenCalled();
    expect(form.scrollIntoView).toHaveBeenCalledTimes(1);
  } finally { record.remove(); jest.restoreAllMocks(); }
});
