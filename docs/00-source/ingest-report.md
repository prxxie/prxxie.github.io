# Ingest report — 2026-12-12

## Sources

| File | Type | Version / date | Read | Notes |
|------|------|----------------|------|-------|
| `CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf` | PDF, 2 pages, 83 KB | V3 (from filename), undated | yes | Owner's CV. Not a product spec: it is the **content source** for the About / Portfolio sections |

The product idea itself was given in chat (2026-12-12): a personal homepage with portfolio, blog and personal projects,
hosted on GitHub Pages; each personal project hosted on Cloudflare free tier "under a subdomain of the GitHub Pages
site".

## Summary

The only file is the owner's CV (Pham Thanh Chung, Technical Lead / Senior Backend Architect, 12+ years). It supplies
portfolio content — profile, skills, employers, notable projects, education, certification, languages — but says
nothing about the site's goals, audience, scope, design, or hosting. Likely project type: `web-app` (static site).
Likely tier: `lite` (single owner, personal site).

## Conflicts

| # | Topic | Source A says | Source B says | Default taken |
|---|-------|---------------|---------------|---------------|
| 1 | Project hosting under "a subdomain of the GitHub Pages site" | Chat: projects on Cloudflare under a subdomain of the GitHub Pages site | Platform: `<user>.github.io` is a GitHub-owned domain; nobody can add DNS records such as `blog.<user>.github.io`. Subdomains require a custom domain whose DNS the owner controls | None — asked in interview Round 1 |

## Gaps

| # | Brief section | Question (from question bank id) | Why it matters |
|---|---------------|----------------------------------|----------------|
| 1 | 1. Problem | C1 — why the site, for whom | Drives content priority (job hunting vs. freelance vs. personal brand) |
| 2 | 3. Goals | C3 — success measure | No measurable target |
| 3 | 4. Scope | C4, C5 — first-release capabilities and exclusions | Only three nouns given (portfolio, blog, projects) |
| 4 | 5. Constraints | C6 — deadline, budget (domain cost), compliance | Custom domain costs money; "free tier" implies budget ≈ 0 |
| 5 | 6. Tech stack | X10 — framework preference | Owner knows React/NextJS (CV) — not confirmed for this site |
| 6 | 9. NFR | W6 — site language(s) | CV is English; owner is Vietnamese-native |
| 7 | 11. Environments | X9 — custom domain, GitHub username | Determines every URL |
| 8 | 14. web-app | W1, W2, W4 — pages, designs, brand | No designs in `00-source/` |

## Vague requirements

| # | Quote and location | Suggested concrete version |
|---|--------------------|----------------------------|
| 1 | "Cloudflare free tier" (chat) | Cloudflare Pages or Workers static assets, free plan; each project deployed as its own Cloudflare project |
| 2 | "porfolio" (chat) | About + experience timeline + selected work, built from the CV |
| 3 | "dự án cá nhân" — personal projects (chat) | A Projects index on the homepage; each project is a separate repo and deployment, linked by URL |

## Glossary candidates

| Term (as in source) | Probable meaning | Source |
|---------------------|------------------|--------|
| dự án cá nhân | personal project — a side project with its own repo and deployment | chat |
| porfolio | portfolio — showcase of career and work | chat |
| MCMP | Multi-Cloud Management Platform (SK Cloudz project) | CV p.2 |
| OMSS | Invoice management system project for a Swiss retail client | CV p.2 |
