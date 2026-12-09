// @vitest-environment jsdom

import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { FileOperation } from "./model";
import ReviewShellList from "./ReviewShellList";

afterEach(() => {
  cleanup();
});

function shellOperation(overrides: Partial<FileOperation>): FileOperation {
  return {
    id: "op-1",
    entryId: "entry-1",
    toolCallId: "call-1",
    sequence: 1,
    toolName: "bash",
    filePath: "pnpm build",
    args: {},
    isError: false,
    timestamp: "2026-05-19T10:00:00.000Z",
    preview: "pnpm build",
    metrics: { additions: 0, deletions: 0, lines: 0, bytes: 0 },
    ...overrides,
  };
}

function renderList(operations: FileOperation[], selectedId: string | null = null) {
  const onSelect = vi.fn();
  render(
    createElement(ReviewShellList, {
      operations,
      selectedId,
      onSelect,
      ariaLabel: "Reviewable operations",
    }),
  );
  return { onSelect };
}

describe("ReviewShellList", () => {
  it("renders one single-line summary per command instead of a code block", () => {
    renderList([
      shellOperation({ id: "op-1", sequence: 1, filePath: "pnpm build" }),
      shellOperation({ id: "op-2", sequence: 2, filePath: "git status --short" }),
    ]);

    const summaries = screen.getAllByTestId("shell-command-summary");
    expect(summaries).toHaveLength(2);
    expect(summaries[0].textContent).toBe("pnpm build");
    expect(summaries[1].textContent).toBe("git status --short");

    // The detail panel owns the full command; the list must not duplicate it.
    expect(document.querySelector("pre")).toBeNull();
    expect(document.querySelector(".tool-review-shell-snippet")).toBeNull();
  });

  it("collapses multi-line commands into a single truncated line", () => {
    renderList([
      shellOperation({
        id: "op-1",
        filePath: 'python3 -c "\nimport json\nprint(json.dumps({}))\n"',
      }),
    ]);

    const summary = screen.getByTestId("shell-command-summary");
    expect(summary.textContent).toBe('python3 -c " import json print(json.dumps({})) "');
    expect(summary.className).toContain("truncate");
  });

  it("has no expand/collapse command affordance", () => {
    renderList([
      shellOperation({
        id: "op-1",
        filePath: Array.from({ length: 40 }, (_, index) => `echo ${index}`).join("\n"),
      }),
    ]);

    expect(screen.queryByRole("button", { name: /expand command/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /collapse command/i })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("selects the clicked command and marks the selected row", () => {
    const { onSelect } = renderList(
      [
        shellOperation({ id: "op-1", sequence: 1, filePath: "pnpm test" }),
        shellOperation({ id: "op-2", sequence: 2, filePath: "pnpm build" }),
      ],
      "op-2",
    );

    const items = screen.getAllByRole("listitem");
    expect(items[0].getAttribute("data-selected")).toBe("false");
    expect(items[1].getAttribute("data-selected")).toBe("true");
    expect(items[1].querySelector("button")?.getAttribute("aria-current")).toBe("true");

    fireEvent.click(items[0].querySelector("button")!);
    expect(onSelect).toHaveBeenCalledWith("op-1");
  });

  it("labels failed commands with an error marker", () => {
    renderList([
      shellOperation({ id: "op-1", filePath: "pnpm build", isError: true }),
    ]);

    expect(screen.getByText("Error")).toBeTruthy();
  });
});
