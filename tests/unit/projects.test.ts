import { describe, expect, it } from "vitest";
import { featuredProjects, sortProjects } from "../../src/lib/projects";

const proj = (name: string, featured?: boolean) => ({
  id: name,
  data: { name, ...(featured === undefined ? {} : { featured }) },
});

describe("sortProjects (AC3)", () => {
  it("returns b, c, a for b(featured), a, c(featured): featured first, then name A-Z", () => {
    const projects = [proj("b", true), proj("a"), proj("c", true)];
    expect(sortProjects(projects).map((p) => p.id)).toEqual(["b", "c", "a"]);
  });

  it("orders non-featured by name A-Z and does not mutate its input", () => {
    const projects = [proj("zeta"), proj("alpha")];
    expect(sortProjects(projects).map((p) => p.id)).toEqual(["alpha", "zeta"]);
    expect(projects.map((p) => p.id)).toEqual(["zeta", "alpha"]);
  });
});

describe("featuredProjects (AC1)", () => {
  it("returns 3 featured projects by name A-Z from 4 featured + 2 non-featured", () => {
    const projects = [
      proj("delta", true),
      proj("bravo", true),
      proj("alpha", true),
      proj("charlie", true),
      proj("echo"),
      proj("foxtrot"),
    ];
    expect(featuredProjects(projects, 3).map((p) => p.id)).toEqual(["alpha", "bravo", "charlie"]);
  });

  it("returns [] when no project is featured", () => {
    expect(featuredProjects([proj("alpha"), proj("beta")], 3)).toEqual([]);
  });
});
