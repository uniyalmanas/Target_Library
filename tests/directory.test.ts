import { describe, it, expect } from "vitest";
import {
  cityToSlug,
  getLibraryPublicUrl,
  groupLibrariesByCity,
  isHiddenDirectorySlug,
  normalizeCity,
} from "@/lib/directory";

describe("local SEO directory helpers", () => {
  it("normalizes neighborhood-prefixed cities under their parent city", () => {
    expect(normalizeCity("Nehru Colony,Dehradun")).toEqual({
      slug: "dehradun",
      name: "Dehradun",
    });
    expect(normalizeCity("new delhi")).toEqual({
      slug: "new-delhi",
      name: "New Delhi",
    });
    expect(normalizeCity("")).toBeNull();
  });

  it("slugifies city names cleanly", () => {
    expect(cityToSlug("Dehradun")).toBe("dehradun");
    expect(cityToSlug("Greater  Noida!")).toBe("greater-noida");
  });

  it("hides demo, system, and testing slugs", () => {
    expect(isHiddenDirectorySlug("demo-library")).toBe(true);
    expect(isHiddenDirectorySlug("sys-expenses-target-library")).toBe(true);
    expect(isHiddenDirectorySlug("testing-library-1")).toBe(true);
    expect(isHiddenDirectorySlug("target-library")).toBe(false);
    expect(isHiddenDirectorySlug("students-library")).toBe(false);
  });

  it("prefers short subdomain URLs when available", () => {
    expect(getLibraryPublicUrl({ slug: "students-library", subdomain: "students" })).toBe(
      "https://students.karopadhai.com"
    );
    expect(getLibraryPublicUrl({ slug: "custom-hall", subdomain: null })).toContain(
      "/l/custom-hall/site"
    );
  });

  it("groups libraries cleanly by normalized city", () => {
    const groups = groupLibrariesByCity([
      { id: "1", slug: "target-library", name: "Target", city: "Dehradun" },
      { id: "2", slug: "students-library", name: "Students", city: "Nehru Colony,Dehradun" },
      { id: "3", slug: "abc", name: "ABC", city: "Jaipur" },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0].slug).toBe("dehradun");
    expect(groups[0].libraries).toHaveLength(2);
    expect(groups[1].slug).toBe("jaipur");
  });
});
