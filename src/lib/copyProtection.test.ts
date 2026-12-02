import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installCopyProtection } from "./copyProtection";

let stop = () => {};

beforeEach(() => {
  document.body.innerHTML = `
    <p id="text">Operating revenue <strong id="nested">R 4 820 000</strong></p>
    <a id="link" href="#/finance">Finance</a>
    <input id="input" />
    <textarea id="textarea"></textarea>
    <div contenteditable="true"><span id="editable">note</span></div>
    <div contenteditable="false"><span id="locked">note</span></div>
    <code data-allow-copy id="allowed">temporary</code>
  `;
  stop = installCopyProtection(document);
});

afterEach(() => {
  stop();
  document.body.innerHTML = "";
});

/** True when the browser's own action was allowed to go ahead. */
const allowed = (type: string, target: Node) =>
  target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

const byId = (id: string) => document.getElementById(id)!;

describe("text copy protection", () => {
  it.each(["copy", "cut", "contextmenu", "dragstart"])("blocks %s on the text of a page", (type) => {
    for (const id of ["text", "nested", "link", "locked"]) expect(allowed(type, byId(id))).toBe(false);
    expect(allowed(type, byId("nested").firstChild!)).toBe(false);
    expect(allowed(type, document.body)).toBe(false);
  });

  it.each(["copy", "cut", "contextmenu"])("leaves %s working in form fields", (type) => {
    for (const id of ["input", "textarea", "editable"]) expect(allowed(type, byId(id))).toBe(true);
  });

  it("allows what is marked as copyable", () => {
    expect(allowed("copy", byId("allowed"))).toBe(true);
    expect(allowed("copy", byId("allowed").firstChild!)).toBe(true);
  });

  it("never blocks pasting", () => {
    expect(allowed("paste", byId("text"))).toBe(true);
  });

  it("cannot be bypassed by a component that stops the event", () => {
    byId("text").addEventListener("copy", (e) => e.stopPropagation());
    expect(allowed("copy", byId("text"))).toBe(false);
  });

  it("stops when removed", () => {
    stop();
    expect(allowed("copy", byId("text"))).toBe(true);
  });
});
