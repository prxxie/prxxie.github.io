import { describe, expect, it } from "vitest";
import { profile } from "../../src/data/profile";
import { sortExperience } from "../../src/lib/profile";

describe("profile.experience (AC1)", () => {
  it("holds exactly the four CV employers with role and start/end", () => {
    expect(profile.experience).toHaveLength(4);
    expect(
      profile.experience.map(({ company, role, start, end }) => ({ company, role, start, end })),
    ).toEqual([
      {
        company: "FPT Software",
        role: "Technical Lead / Senior Backend Developer",
        start: "2021-04",
        end: null,
      },
      {
        company: "IFI Solution",
        role: "Technical Team Lead / Fullstack Developer",
        start: "2019-09",
        end: "2021-04",
      },
      {
        company: "Relipa Software",
        role: "Senior Fullstack Developer",
        start: "2018-02",
        end: "2019-08",
      },
      {
        company: "VNPT Technology",
        role: "Backend Developer",
        start: "2013-06",
        end: "2018-02",
      },
    ]);
  });

  it("carries the CV work projects and highlights", () => {
    const names = profile.experience.flatMap((e) => e.projects.map((p) => p.name));
    expect(names).toEqual(["SK Cloudz MCMP", "OMSS", "iProfile", "ITSM", "Kireilign", "TVOD2"]);
    for (const entry of profile.experience) {
      for (const project of entry.projects) {
        expect(project.highlights.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("profile.certifications (CR-2026-12-13)", () => {
  it("lists CCARF and CCARP, both passed in 2026", () => {
    expect(profile.certifications).toEqual([
      { name: "CCARF", year: 2026 },
      { name: "CCARP", year: 2026 },
    ]);
  });
});

describe("profile.linkedinUrl", () => {
  it("points at the owner's LinkedIn profile", () => {
    expect(profile.linkedinUrl).toBe("https://www.linkedin.com/in/prxxie");
  });
});

describe("sortExperience (AC3)", () => {
  it("returns entries by start descending regardless of input order", () => {
    const shuffled = [
      profile.experience[2],
      profile.experience[3],
      profile.experience[0],
      profile.experience[1],
    ];
    expect(sortExperience(shuffled).map((e) => e.company)).toEqual([
      "FPT Software",
      "IFI Solution",
      "Relipa Software",
      "VNPT Technology",
    ]);
  });

  it("does not mutate its input", () => {
    const input = [...profile.experience].reverse();
    const before = input.map((e) => e.company);
    sortExperience(input);
    expect(input.map((e) => e.company)).toEqual(before);
  });
});
