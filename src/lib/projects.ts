/**
 * Project ordering (US-PROJ-001, assumption OQ-02): featured projects first,
 * then name A→Z within each group. Does not mutate the input.
 */

export interface ProjectLike {
  data: { name: string; featured?: boolean };
}

export function sortProjects<T extends ProjectLike>(projects: T[]): T[] {
  return [...projects].sort((a, b) => {
    const featuredDiff = Number(b.data.featured === true) - Number(a.data.featured === true);
    return featuredDiff !== 0 ? featuredDiff : a.data.name.localeCompare(b.data.name);
  });
}

/** Featured projects by name A→Z, at most n (US-PROJ-002, assumption OQ-02). */
export function featuredProjects<T extends ProjectLike>(projects: T[], n: number): T[] {
  return sortProjects(projects.filter((project) => project.data.featured === true)).slice(0, n);
}
