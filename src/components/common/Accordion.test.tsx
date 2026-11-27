import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AccordionGroup } from "./Accordion";

const items = [
  { id: "one", title: "First", summary: "first summary", detail: <p>first detail</p> },
  { id: "two", title: "Second", summary: "second summary", detail: <p>second detail</p> },
];

describe("AccordionGroup", () => {
  it("opens one item at a time and toggles with the keyboard-accessible button", async () => {
    const user = userEvent.setup();
    render(<AccordionGroup items={items} defaultOpen="one" />);

    expect(screen.getByText("first detail")).toBeTruthy();
    expect(screen.queryByText("second detail")).toBeNull();

    const second = screen.getByRole("button", { name: "Expand Second" });
    expect(second.getAttribute("aria-expanded")).toBe("false");
    await user.click(second);

    expect(screen.queryByText("first detail")).toBeNull();
    expect(screen.getByText("second detail")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collapse Second" }).getAttribute("aria-expanded")).toBe("true");
  });
});
