// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enUS } from "@/i18n/locales/en-US";
import type { Tag } from "@/types";

const updateTag = vi.fn().mockResolvedValue(undefined);

const tags: Tag[] = [
  { id: "tag-1", name: "personal", color: "info", sortOrder: 0, isBuiltin: false, createdAt: "2026-01-01T00:00:00Z", parentId: null },
];

vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({
    tags,
    createTag: vi.fn(),
    updateTag,
    deleteTag: vi.fn(),
    updateTagAutoRules: vi.fn(),
    reorderTags: vi.fn(),
  }),
}));

import TagManagerSettings from "./TagManagerSettings";

function swatchOf(tagName: string): HTMLElement {
  const row = screen.getByText(tagName).parentElement as HTMLElement;
  return row.querySelector('button[aria-haspopup="true"]') as HTMLElement;
}

describe("TagManagerSettings color picker", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    updateTag.mockClear();
    await i18n.use(initReactI18next).init({
      lng: "en-US",
      resources: { "en-US": { translation: enUS } },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the petals open while the pointer crosses the gap to a petal", () => {
    render(<TagManagerSettings />);
    const picker = swatchOf("personal").parentElement as HTMLElement;

    fireEvent.mouseEnter(picker);
    expect(screen.getByLabelText("Purple")).toBeTruthy();

    // pointer leaves the swatch (crossing the gap) and reaches a petal shortly after
    fireEvent.mouseLeave(picker);
    act(() => { vi.advanceTimersByTime(50); });
    fireEvent.mouseEnter(picker);
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.getByLabelText("Purple")).toBeTruthy();

    // really leaving closes it after the delay
    fireEvent.mouseLeave(picker);
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByLabelText("Purple")).toBeNull();
  });

  it("opens on click as well as hover", () => {
    render(<TagManagerSettings />);
    fireEvent.click(swatchOf("personal"));
    expect(screen.getByLabelText("Purple")).toBeTruthy();
  });

  it("saves the picked color immediately without needing Save", () => {
    render(<TagManagerSettings />);
    fireEvent.click(swatchOf("personal"));
    fireEvent.click(screen.getByLabelText("Purple"));
    expect(updateTag).toHaveBeenCalledWith("tag-1", { color: "purple" });
    expect(screen.queryByText("Save")).toBeNull();
  });
});
