import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FarmerSupport } from "./FarmerSupport";

describe("Farmer Support page", () => {
  it("renders a demo Project Tracker with the agreed columns", () => {
    render(<FarmerSupport />);
    expect(screen.getByRole("heading", { name: "Farmer Support" })).toBeTruthy();
    expect(screen.getByText(/Demo - requirements to be confirmed with the client/)).toBeTruthy();

    for (const column of [
      "Project",
      "Funder",
      "Farmers contracted",
      "Farmers recruited",
      "Dropped out",
      "Replaced",
      "Start date",
      "End date",
      "Status",
      "Flag",
    ]) {
      expect(screen.getByRole("columnheader", { name: column })).toBeTruthy();
    }
  });

  it("flags the seven-contracted, six-recruited project ending soon", () => {
    render(<FarmerSupport />);
    expect(screen.getByText(/Fewer farmers recruited than contracted and the project ends soon/)).toBeTruthy();
    expect(screen.getByText(/Farmers dropped out without replacement/)).toBeTruthy();
  });
});
