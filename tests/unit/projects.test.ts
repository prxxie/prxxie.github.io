import { describe, expect, it } from "vitest";
import { sortProjects } from "../../src/lib/projects";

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
