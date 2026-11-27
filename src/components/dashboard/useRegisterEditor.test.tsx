import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useRegisterEditor, type RecordEditState } from "./useRegisterEditor";

type Row = { id: string; name: string; updatedAt?: string };

const ROWS: Row[] = [
  { id: "a", name: "First" },
  { id: "b", name: "Second" },
];

function harness(validate: (draft: Row) => string[] = () => []) {
  const commit = vi.fn();
  const dropRow = vi.fn();
  const rendered = renderHook(() => {
    const [edit, setEdit] = useState<RecordEditState<Row> | null>(null);
    const editor = useRegisterEditor<Row>({
      edit,
      setEdit,
      validate,
      commit,
      dropRow,
    });
    return { edit, ...editor };
  });
  return { ...rendered, commit, dropRow };
}

describe("shared register editor", () => {
  it("38.1 opens one block at a time", () => {
    const { result } = harness();
    act(() => result.current.toggle("a"));
    expect(result.current.expanded).toEqual(["a"]);
    act(() => result.current.toggle("b"));
    expect(result.current.expanded).toEqual(["b"]);
  });

  it("38.2 blocks another block while a changed edit is open", () => {
    const { result } = harness();
    act(() => result.current.startEdit(ROWS[0]));
    act(() => result.current.patchDraft({ name: "Half typed" }));
    act(() => result.current.toggle("b"));
    expect(result.current.blockedMessage).toBe("Save or cancel the open record first.");
    expect(result.current.highlightId).toBe("a");
    expect(result.current.expanded).toEqual(["a"]);
    expect(result.current.edit?.id).toBe("a");
  });

  it("38.2 cancels an untouched edit and opens the requested block", () => {
    const { result } = harness();
    act(() => result.current.startEdit(ROWS[0]));
    act(() => result.current.toggle("b"));
    expect(result.current.edit).toBeNull();
    expect(result.current.expanded).toEqual(["b"]);
    expect(result.current.blockedMessage).toBeNull();
  });

  it("38.2 refuses to edit another record while a changed draft is open", () => {
    const { result } = harness();
    act(() => result.current.startEdit(ROWS[0]));
    act(() => result.current.patchDraft({ name: "Half typed" }));
    act(() => result.current.startEdit(ROWS[1]));
    expect(result.current.edit?.id).toBe("a");
    expect(result.current.blockedMessage).toBe("Save or cancel the open record first.");
  });

  it("38.3 validates, commits and collapses on Save", () => {
    const { result, commit } = harness((draft) => (draft.name ? [] : ["Name is required"]));
    act(() => result.current.startEdit(ROWS[0]));
    act(() => result.current.patchDraft({ name: "" }));
    act(() => result.current.saveEdit());
    expect(result.current.errors).toEqual(["Name is required"]);
    expect(commit).not.toHaveBeenCalled();

    act(() => result.current.patchDraft({ name: "Renamed" }));
    act(() => result.current.saveEdit());
    expect(commit).toHaveBeenCalledWith("a", expect.objectContaining({ name: "Renamed", updatedAt: expect.any(String) }));
    expect(result.current.expanded).toEqual([]);
    expect(result.current.edit).toBeNull();
  });

  it("38.3 reverts on Cancel and drops a never-saved row", () => {
    const { result, dropRow } = harness();
    act(() => result.current.startEdit(ROWS[0]));
    act(() => result.current.patchDraft({ name: "Temporary" }));
    act(() => result.current.discardEdit());
    expect(result.current.edit).toBeNull();
    expect(dropRow).not.toHaveBeenCalled();

    act(() => result.current.startEdit({ id: "new", name: "" }, true));
    act(() => result.current.discardEdit());
    expect(dropRow).toHaveBeenCalledWith("new");
  });
});
