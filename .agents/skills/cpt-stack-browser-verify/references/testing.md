# Driving the browser

Read when running a pass. The tool names below are the ones the server exposes today; after a server upgrade, check them
against its `chrome-devtools` skill or the tool reference linked from SKILL.md rather than guessing.

## Start clean

- **The server's own Chrome, not the developer's.** By default it launches Chrome with a dedicated, persistent profile
  (`~/.cache/chrome-devtools-mcp/chrome-profile`; `chrome-profile-<channel>` for a non-stable channel), shared by every
  server instance and kept between runs. The developer's everyday browser login is never available: sign in inside the
  pass (fixture user) and say so in the review.
- **`--isolated`** (in the `.mcp.json` args) uses a temporary profile deleted when the browser closes. Use it to
  reproduce a first-run flow (no cookies, no cache), when an earlier pass may have left state behind, or when two agent
  sessions run at once — they would otherwise contend for the one shared profile.
- **A visible browser** is the default and what a review wants: you can see what the reviewer sees.
- **`--headless`** is for a machine with no display (SKILL.md § Scope and versions). A headless screenshot is still evidence; say it
  was headless.

## The pass

```
new_page            → open the base URL from conventions.md
navigate_page       → the changed route
wait_for            → one or more texts that mean "loaded" (it matches text, not selectors; not a fixed sleep)
take_snapshot       → the accessibility tree: is the new control there, with a name?
take_screenshot     → the changed state, to the evidence directory
list_console_messages / get_console_message → read AFTER interacting once with the new control, before navigating
                      away (the list resets on navigation unless includePreservedMessages is set)
list_network_requests / get_network_request → status, timing, and the failing ones
```

- **Wait on a condition, not a timer.** `wait_for` on a visible string (it takes a list of texts and resolves on the
  first match) is the difference between a real pass and a race the reviewer has to guess about.
- **Interact before reading the console.** Most errors in a new feature happen on the first click, not on load.
- **One screenshot per changed state**, full page when the change affects layout below the fold.
- **Network failures are read, not counted.** `401`, `403`, `404`, `500` each mean something different; the review says
  which.

## When the change is about size or speed

- `lighthouse_audit` covers accessibility, best practices and SEO — it **excludes performance**. Run it on the changed
  screen and quote its failing audits, not its score alone.
- `performance_start_trace` / `performance_stop_trace` around one reload, then read the insights. Keep the numbers and one
  screenshot of the insight; delete the trace file.

## When the change is about auth or tracking

- `evaluate_script` to read `document.cookie` and storage **keys** — never paste values into a document.
- `cookie-debugging` covers `Set-Cookie` attributes, `SameSite`, partitioned cookies and consent banners; use it instead of
  re-deriving the rules.

## Closing the pass

1. Write the excerpt files (§ `evidence.md`) while the data is on screen — a second pass costs another server start.
2. Close the pages you opened (`close_page`); without `--isolated`, whatever the pass signed into stays in the shared
   server profile — sign out when the next pass must start clean.
3. If the server cannot start (no Chrome, port taken, `npx` offline), say so in the review as **not collected** with the
   error's first line, and use the server's `troubleshooting` skill if it is a connection problem.
