import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../../auth/AuthContext";
import { DataStoreProvider } from "../../../data/DataStoreContext";
import type { ProjectContact } from "../../../types/businessDevelopment";
import { recordButton } from "../../../test/recordButtons";
import { ToastProvider } from "../../common/ToastContext";
import { BdSubmitDataModal } from "./BdSubmitDataModal";
import { PercentSlider } from "./PercentBar";
import { MAX_SCREENSHOT_BYTES, ProjectContactsEditor } from "./ProjectContactsEditor";

async function openProjects() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <AuthProvider>
        <ToastProvider>
          <DataStoreProvider>
            <BdSubmitDataModal open onClose={() => {}} />
          </DataStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
  await user.click(screen.getByRole("button", { name: /^Active Projects/ }));
  return user;
}

const openRecord = () => screen.getByRole("button", { name: "Save" }).closest("article") as HTMLElement;

describe("percent complete", () => {
  it("moves with the arrow keys and snaps a drag to a stage point", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PercentSlider percent={50} onChange={onChange} />);
    const slider = screen.getByRole("slider", { name: "Percent complete" });
    expect(slider.getAttribute("aria-valuetext")).toBe("50% complete, Implementation");

    slider.focus();
    await user.keyboard("{ArrowRight}{ArrowLeft}{Home}{End}");
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([75, 25, 25, 100]);

    onChange.mockClear();
    slider.getBoundingClientRect = () => ({ left: 0, width: 200 }) as DOMRect;
    // jsdom has no PointerEvent, so the position is carried on a mouse event.
    fireEvent(slider, new MouseEvent("pointerdown", { bubbles: true, clientX: 160 }));
    expect(onChange).toHaveBeenCalledWith(75);
  });

  it("keeps the bar and the Stage in step in a project", async () => {
    const user = await openProjects();
    await user.click(recordButton("Edit", 1));
    const stage = within(openRecord()).getByLabelText(/^Stage/) as HTMLSelectElement;
    const slider = () => within(openRecord()).getByRole("slider");

    await user.selectOptions(stage, "Maintenance");
    expect(slider().getAttribute("aria-valuenow")).toBe("75");
    slider().focus();
    await user.keyboard("{End}");
    expect(stage.value).toBe("Project close-out");
    expect(within(openRecord()).getByText("100%", { selector: "span.font-bold" })).toBeTruthy();
  });

  it("shows the percentage on the collapsed row", async () => {
    await openProjects();
    const row = recordButton("Expand", 1);
    expect(row.textContent).toContain("50% complete");
    expect(within(row).queryByRole("slider")).toBeNull();
  });
});

describe("funder contact log", () => {
  const channels = ["WhatsApp", "Email", "Phone call"];
  function Host({ start }: { start: ProjectContact[] }) {
    const [contacts, setContacts] = useState(start);
    return <ProjectContactsEditor contacts={contacts} channels={channels} onChange={setContacts} />;
  }
  const history = () => within(screen.getByRole("list", { name: "Contact history" })).getAllByRole("listitem");

  it("adds a backdated contact from the one form and lists newest first", async () => {
    const user = userEvent.setup();
    render(<Host start={[{ id: "a", date: "2026-09-01", channel: "Email", note: "Older" }]} />);
    expect(screen.getAllByLabelText(/^Channel/)).toHaveLength(1);

    fireEvent.change(screen.getByLabelText(/^Date and time/), { target: { value: "2026-10-02T14:30" } });
    await user.selectOptions(screen.getByLabelText(/^Channel/), "Phone call");
    await user.type(screen.getByLabelText(/^Notes/), "Rang the funder");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    expect(history()[0].textContent).toContain("2026-10-02 · 14:30 · Phone callRang the funder");
    expect(history()[1].textContent).toContain("2026-09-01 · 00:00 · Email");
  });

  it("filters by channel, showing a count on each chip", async () => {
    const user = userEvent.setup();
    render(
      <Host
        start={[
          { id: "a", date: "2026-09-01", channel: "Email" },
          { id: "b", date: "2026-09-02", channel: "Email" },
          { id: "c", date: "2026-09-03", channel: "WhatsApp" },
        ]}
      />
    );
    expect(screen.getByRole("button", { name: "All (3)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Phone call (0)" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Email (2)" }));
    expect(history()).toHaveLength(2);
  });

  it("asks before removing a contact", async () => {
    const user = userEvent.setup();
    render(<Host start={[{ id: "a", date: "2026-09-01", channel: "Email" }]} />);
    await user.click(screen.getByRole("button", { name: /^Remove Email contact/ }));
    expect(history()).toHaveLength(1);
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    expect(screen.getByText("No contacts recorded yet.")).toBeTruthy();
  });

  it("takes only images up to 1 MB and shows a thumbnail", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<Host start={[]} />);
    const input = () => screen.getByLabelText(/^Screenshot \(optional/) as HTMLInputElement;

    await user.upload(input(), new File(["x"], "notes.pdf", { type: "application/pdf" }));
    expect(screen.getByRole("alert").textContent).toBe("Only image files can be attached.");
    await user.upload(input(), new File([new Uint8Array(MAX_SCREENSHOT_BYTES + 1)], "big.png", { type: "image/png" }));
    expect(screen.getByRole("alert").textContent).toBe("The screenshot must be 1 MB or smaller.");

    await user.upload(input(), new File(["img"], "chat.png", { type: "image/png" }));
    await screen.findByText("chat.png ready to add");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    const thumbnail = screen.getByRole("img", { name: "Screenshot chat.png" }) as HTMLImageElement;
    expect(thumbnail.src.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("refuses a contact dated in the future", async () => {
    const user = userEvent.setup();
    render(<Host start={[]} />);
    fireEvent.change(screen.getByLabelText(/^Date and time/), { target: { value: "2099-01-01T09:00" } });
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(screen.getByRole("alert").textContent).toBe("A contact cannot be dated in the future.");
  });
});

describe("reports due strip", () => {
  const strip = () => screen.getByTestId("reports-due");

  it("sits at the top of the step and quick-submits a report", async () => {
    const user = await openProjects();
    expect(strip().textContent).toMatch(/1 to submit · 1 overdue/);
    expect(strip().textContent).toContain("Thornhill training contract");
    expect(strip().textContent).toContain("Overdue");

    await user.click(within(strip()).getByRole("button", { name: /^Quick submit Progress report for Thornhill/ }));
    await waitFor(() => expect(strip().textContent).toMatch(/0 to submit · 0 overdue/));
    await user.click(recordButton("Expand", 1));
    expect(screen.getByText("2 of 2 reports submitted", { selector: "span" })).toBeTruthy();
  });
});

describe("clients", () => {
  const client = (name: string) => screen.getByRole("button", { name: new RegExp(`^▸?▾?${name} ?\\d+ project`) });

  it("opens one client at a time and jumps to a project", async () => {
    const user = await openProjects();
    expect(screen.queryByRole("list", { name: /^Projects for/ })).toBeNull();

    await user.click(client("AgriSETA"));
    const list = screen.getByRole("list", { name: "Projects for AgriSETA" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(list.textContent).toContain("50% complete");

    await user.click(client("Nkosi Livestock"));
    expect(screen.queryByRole("list", { name: "Projects for AgriSETA" })).toBeNull();
    expect(screen.getByRole("button", { name: "Client history for Nkosi Livestock" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Go to project Kraal restock and handling training" }));
    expect(screen.getByRole("button", { name: /^Collapse record: Kraal restock/ })).toBeTruthy();
  });
});
