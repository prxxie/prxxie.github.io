import { describe, expect, it } from "vitest";
import { GET } from "../../src/pages/robots.txt";

describe("robots.txt endpoint (AC2, AC3)", () => {
  it("builds the Sitemap line from the configured site, not a written domain", async () => {
    const response = GET({ site: new URL("https://example.com") } as never);
    const body = await response.text();
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain("Sitemap: https://example.com/sitemap-index.xml");
    expect(body).not.toContain("prxxie");
    expect(response.headers.get("content-type")).toContain("text/plain");
  });
});
