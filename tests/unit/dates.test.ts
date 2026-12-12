import { describe, expect, it } from "vitest";
import { formatDate, formatPeriod } from "../../src/lib/dates";

describe("formatPeriod", () => {
  it("renders a null end as Present (AC2)", () => {
    expect(formatPeriod("2021-04", null)).toBe("Apr 2021 – Present");
  });

  it("renders both ends as Mon YYYY (AC2)", () => {
    expect(formatPeriod("2019-09", "2021-04")).toBe("Sep 2019 – Apr 2021");
  });

  it("formats January and December", () => {
    expect(formatPeriod("2013-06", "2018-02")).toBe("Jun 2013 – Feb 2018");
    expect(formatPeriod("2000-01", "2000-12")).toBe("Jan 2000 – Dec 2000");
  });
});

describe("formatDate (AC8)", () => {
  it("formats a UTC date as en-GB '12 Dec 2026'", () => {
    expect(formatDate(new Date(Date.UTC(2026, 11, 12)))).toBe("12 Dec 2026");
  });
});
