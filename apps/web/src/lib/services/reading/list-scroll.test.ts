import { describe, expect, it } from "vitest";
import { scrollTopToShow } from "./list-scroll";

// A list 300 high, scrolled to 100: rows 100–400 of its content are in view.
const list = { listScrollTop: 100, listHeight: 300 };

describe("scrollTopToShow", () => {
  it("leaves the list where it is when the item is already in view", () => {
    expect(scrollTopToShow({ ...list, itemTop: 150, itemHeight: 50 })).toBe(100);
    expect(scrollTopToShow({ ...list, itemTop: 100, itemHeight: 300 })).toBe(100);
  });

  it("scrolls up so an item above the view sits at the top", () => {
    expect(scrollTopToShow({ ...list, itemTop: 20, itemHeight: 50 })).toBe(20);
    expect(scrollTopToShow({ ...list, itemTop: 80, itemHeight: 50 })).toBe(80);
  });

  it("scrolls down so an item below the view sits at the bottom", () => {
    expect(scrollTopToShow({ ...list, itemTop: 500, itemHeight: 50 })).toBe(250);
    expect(scrollTopToShow({ ...list, itemTop: 380, itemHeight: 50 })).toBe(130);
  });

  it("shows an item taller than the list from its top", () => {
    expect(scrollTopToShow({ ...list, itemTop: 200, itemHeight: 400 })).toBe(200);
  });
});
