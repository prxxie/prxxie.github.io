Load when procedure step 2 runs — how to choose one visual direction before the theme is locked.

# Design directions

A direction is a composition and voice decision, not a theme preset and not a source of values. Choose one
direction per project; `Tactile Micro-interactions` is an additive layer that may sit on top of one of the
others. Brand material the client supplied always wins over any direction here.

When the brief names no visual direction, read the subject world, audience, product surface, language and
constraints, then shortlist **two or three** compatible directions from this cookbook. Tell the user why each
fits and what it costs; let the user choose. Never silently pick a direction and never offer all seven at once.
If the user delegates the choice, take the first recommended direction and record `[user: delegated]` in the
theme comment. If brand material exists, skip the shortlist and build from that material.

Every direction obeys the same rules: values live only in `theme.css` as semantic or effect roles (no hex in a
page), custom CSS lives in `theme.css` and uses `var(--color-…)` through `color-mix`, pages use static HTML and
CSS with no application JavaScript, and `mockup-check.mjs` groups A–E stay the mechanical verdict. The direction
is judged in screenshots: composition, hierarchy, voice and one coherent identity.

## Surface intent

Settle the surface's job before choosing a direction. A landing page persuades a first-time visitor toward one
conversion goal; a dashboard is a tool a familiar user reads and acts on repeatedly.

| Lens | Landing page | Dashboard |
|------|--------------|-----------|
| Goal | Attract, build trust and drive one conversion action | Monitor data, spot anomalies and act quickly |
| User mindset | Skeptical, skimming, impatient — the first few seconds decide | Focused, familiar with the UI, needs accuracy |
| Visual rhythm | A storytelling arc with stronger contrast and generous whitespace | Flat and stable, denser information with strict hierarchy |
| Colour role | Guide the mood and make the call to action unmistakable | Encode data and separate good, warning and risk states |

Both surfaces share three rules: **content-first** (settle the selling message or the set of metrics before drawing),
**progressive disclosure** (the most important layer on the surface; detail in states, drawers or tabs), and **real
states** (empty, loading, error, long content and narrow viewports are designed, not left ideal).

- **Landing page:** write down one audience, one problem they have and a single conversion goal before choosing a
direction. The hero and one primary action carry that goal; proof and objections follow in reading order.
- **Dashboard:** write down the viewer's role, how often they open the screen and the **three questions** it must
  answer in the first **ten seconds**. Order the page KPI overview → trend → detail table and actions.

A mixed surface states its primary intent and follows that intent for hierarchy. The intent comes from the brief and
`screens.md`; do not invent personas, metrics or conversion goals. It is a framing step, not a new artifact or gate.

## Bento Grid

- **Fit:** dashboards, commerce home pages, workspaces and landings where several kinds of content compete for
  attention. Weak fit for a single long editorial story.
- **Composition:** an asymmetric grid of cards in two or three sizes, with one dominant card and a narrow rail;
  gaps come from the spacing scale. Hierarchy comes from size and placement, not from more colours. Stack in one
  column on small screens.
- **Type voice:** strong display numbers and headlines, quiet body copy, mono for labels and metadata. Keep
  figures tabular in data cards.
- **Colour seeds:** neutral `bg`/`surface` ground, one `primary` for the main action and the peak data mark; use
  `accent` sparingly for a second signal. Status words stay beside status dots.
- **CSS treatment and motion:** flat or lightly tinted surfaces, thin `line` borders, CSS-only hover/focus lift
  and reveal; no parallax or application behaviour.
- **Gate risks:** every card look identical (turn the grid into a table instead), tinted cards losing text
  contrast, and wide tables forcing page overflow — wrap tables in `overflow-x-auto` and give grid/flex children
  `min-w-0`.

## Dark Mode & Spatial Glow

- **Fit:** evening/editorial commerce, premium tools, focused dashboards and brands whose subject world is dark
  (night, cellar, tea roast, studio). Requires a deliberate dark set; if the brand is light, light wins.
- **Composition:** deep `bg` with one focal plate per viewport; a soft glow field sits behind the focal content
  rather than behind every card. Glass panels only over photos or glow, with a solid `surface` fallback and
  readable foreground copy.
- **Type voice:** a display face with an italic or serif accent for the brand line, a highly legible body face,
  mono for stamps, codes and labels.
- **Colour seeds:** solve dark `bg`, `surface`, `ink`, `muted`, `line`, `edge` and status pairs first; add
  optional effect roles such as `--color-glow-a` and `--color-glow-b` when the direction needs them. One accent
  stays the action colour; the glow is atmosphere, never a substitute for hierarchy.
- **CSS treatment and motion:** `.mesh`, `.glass`, `.seal` and similar classes live in `theme.css` after
  `@custom-variant` and use `color-mix(in srgb, var(--color-glow-a) 35%, transparent)` (or another theme role);
  copy the class CSS beside the `@theme` block in each page exactly as the motif rule says. Gentle CSS-only glow
  or shimmer must stop under `@media (prefers-reduced-motion: reduce)`.
- **Gate risks:** muted text dropping below 4.5:1 on dark, glow washing out text, glass without enough contrast,
  and overusing gradients so the identity reads as generic neon. Check both modes as the gate does.

## Immersive 3D & Scrollytelling

**Not core** for a mockup. WebGL, 3D scenes, scroll-linked animation and smooth-scroll engines need application
JavaScript and often external assets, which the mockup rule forbids. Do not add a script to fake them.

- **Fit:** launch pages, spatial product stories and campaigns where the client already has 3D or motion assets
  and will build the experience in production.
- **Composition:** in a mockup, translate the story into **static key frames**: consecutive labelled blocks or
  contract states that show each visual beat (`default`, mid-scroll reveal, end card) with a caption naming the
  trigger. Use CSS perspective or a static transform for depth only; never imply the page itself scrolls or
  renders 3D.
- **Type voice and colour:** keep the foreground readable over any image or depth layer; give text a solid
  `surface` or `bg` plate when contrast is uncertain.
- **CSS treatment and motion:** no canvas, WebGL, animation library or scroll listener; at most CSS static
  transform and `transition` on hover with a `prefers-reduced-motion` guard. Motion belongs to `cpt-ship` once
  the client approves the static frames.
- **Gate risks:** any extra `<script>` fails group D, external 3D assets are not allowed, and a static frame
  must not promise an interaction the contract does not describe.

## Interactive Product Sandbox

**Not core** for a mockup. The mockup rule says no application JavaScript: a mockup shows states, it does not
behave. Do not fake live calculation, drag-and-drop or filtering in the approval page.

- **Fit:** configurators, pricing calculators, plan comparison tools, filter-heavy catalogues and dashboards
  whose value comes from changing inputs.
- **Composition:** draw the control summary beside a result plate, then show the contract's states as separate
  `data-state` blocks (for example default, changed, empty, error). Each block names the trigger and shows the
  resulting values; forms remain labelled and real controls keep their visible labels.
- **Type voice and colour:** emphasise the changing output and the active control state with `primary`; keep
  disabled controls distinguishable by border/word, not colour alone.
- **CSS treatment and motion:** hover, focus-visible and active feedback only; no client-side calculation, no
  hidden state machine, no fake submit. If the contract requires live behaviour, record it for `cpt-ship` and
  approve the visual states here.
- **Gate risks:** inventing a state the contract does not name, unlabelled controls, and copy that sounds
  interactive when the page is a still image of the states.

## Neo-Brutalism & Kinetic Typography

- **Fit:** creative, culture, food/event or launch brands with a loud voice; not a dense regulated admin unless
  the brief explicitly asks for it.
- **Composition:** raw blocks, thick ink rules, offset hard shadows, visible grid and oversized display type;
  one or two bold moves per viewport, not every element shouting.
- **Type voice:** display-black uppercase or condensed headlines, plain body copy, mono for labels. Keep line
  length and size from the type scale so mobile does not overflow.
- **Colour seeds:** high-contrast `ink` on `bg`/`surface`, one saturated `accent` or `primary`, hard shadows via
  `color-mix(in srgb, var(--color-ink) 85%, transparent)` in a theme class. Borders and shadows still respect
  the control-boundary floor and text contrast.
- **CSS treatment and motion:** CSS-only marquee or entrance animation at most; pause or disable motion under
  `prefers-reduced-motion: reduce`, keep the resting state readable and never animate essential text
  continuously. No emoji or dingbats — type, rules and blocks carry the voice.
- **Gate risks:** accent blocks with unreadable text, oversized type causing horizontal overflow, and competing
  accents. Screenshot-review at 375px and 1280px.

## Editorial Minimalism & Swiss Grid

- **Fit:** premium content, hospitality, tea/coffee, portfolio, documentation and trust-heavy products with a
  strong editorial point of view. Weak fit for a dense operational dashboard.
- **Composition:** strict grid, generous whitespace, strong left alignment, one dominant focal image and
  asymmetric columns; `line` rules separate sections instead of a farm of cards. Let one image breathe rather
  than cropping it into uniform tiles.
- **Type voice:** serif or display for the voice line, clean sans for body, mono for metadata; italic sparingly
  for emphasis. Keep one consistent type scale.
- **Colour seeds:** near-black `ink` on a warm `bg`, restrained `surface`, one seal-like `accent` or `primary`;
  avoid pure black and pure white glare if the subject is tactile. Muted text still meets 4.5:1.
- **CSS treatment and motion:** mostly flat; underline and gentle colour transitions on links and buttons,
  visible `focus-visible` outlines, no decorative gradients needed.
- **Gate risks:** small muted labels failing contrast, whitespace collapsing into unreadability on mobile, and
  a grid that breaks when a table or long Vietnamese label is too wide.

## Tactile Micro-interactions

This is an **additive layer**, not a second composition: pair it with one visual direction above. If chosen
alone, keep the base composition simple and let affordance carry the page.

- **Fit:** commerce, forms, dashboards and any screen where people press, toggle, edit or confirm.
- **Composition and affordance:** a button looks pressable (clear edge, fill or underline), cards lift or shift
  only slightly on hover, focus-visible is obvious, and active/pressed feedback is immediate. Do not animate
  layout-shifting properties.
- **Type voice:** unchanged from the base direction; interaction never lowers the type scale or contrast.
- **Colour seeds:** `primary` marks the action, `edge` marks boundaries, `ring`/focus uses the theme's strongest
  readable accent. State is always a word plus a visual cue, never colour alone.
- **CSS treatment and motion:** Tailwind transition utilities or CSS classes with 120–200ms durations (use the
  spacing/type scale, never arbitrary values); loading skeletons use `surface`/`line` tones; all non-trivial
  motion is disabled under `@media (prefers-reduced-motion: reduce)`. No JavaScript; hover/focus/active states
  are the ceiling in a mockup.
- **Gate risks:** hover-only information, a hidden focus ring, motion that never stops, and dead controls that
  pretend to be live. A mockup shows the states; `cpt-ship` builds the real behaviour.

## Dashboard directions

Dashboard, admin, report and data-heavy screens need a second, smaller choice: **dashboard patterns** for how
they lay out and act on data. A pattern is not a second visual identity — pick **one visual direction** above
and layer **one or two dashboard patterns** from this section. Brand material and the `screens.md` contract win
over a pattern. Every state a pattern implies (drawer open, command palette or chat answer, inline edit,
confirmation) must already be named in `screens.md`; if it is missing, stop and raise the contract gap. Mockups
stay static HTML and CSS with no application JavaScript: draw each state as a labelled `data-state` block,
never as a clickable-looking control that does nothing.

### Bento & Modular Grid

- **Fit:** dashboards, analytics overviews and operations workspaces where KPI cards, charts and tables have
  different priority. Weak fit for a single narrative screen.
- **Composition and states:** a grid of cards at two or three priority ratios inside one consistent rounded
  corner language; KPI and chart cards use the spacing scale. If role customisation or drag-and-drop layout is
  in the contract, draw `default` and `customized` (per-role) states as separate static blocks — no drag script.
- **Type voice:** tabular display numbers for KPIs, quiet labels, mono for timestamps and metadata; keep one
  straight edge of alignment across the grid.
- **Colour seeds:** neutral `bg`/`surface` cards with one `primary` data peak; reserve `warning`/`danger` for
  anomalies. Card size encodes priority, not louder colour.
- **CSS treatment and motion:** flat cards with `line` borders, CSS-only hover/focus lift and reduced-motion
  guard; no parallax or JavaScript layout engine.
- **Gate risks:** every card the same size (the grid becomes noise), customised state invented without a
  contract state, and dense tables overflowing at 375px.

### Monochrome & Data-First Color

- **Fit:** finance, monitoring, analytics and admin tables where the numbers are the product and colour must
  carry meaning.
- **Composition and states:** neutral ground (warm off-white or charcoal), thin 1px `line` rules, clear table
  hierarchy and one dominant figure per view. Draw the contract's normal, empty and alert states as static
  blocks; colour appears only on growth, warning or anomaly marks.
- **Type voice:** quiet sans body with strong tabular figures; mono for codes, deltas and timestamps.
- **Colour seeds:** near-neutral `bg`, `surface`, `ink`, `muted`, `line` and `edge`; spend saturated colour only
  on `primary` growth marks, `warning`/`danger` alerts and anomaly highlights. Status always has a word.
- **CSS treatment and motion:** flat surfaces, no decorative gradients; hover and focus states use `edge` and
  `ring`, no motion needed.
- **Gate risks:** muted metadata failing 4.5:1, meaning carried by colour alone, and accent colour spreading
  into backgrounds until the data-first hierarchy collapses.

### AI-Native & Command-Driven

- **Fit:** reporting and data products where users search, trigger actions or ask questions instead of tuning
  many filters. Needs contract states for the command bar and assistant panel.
- **Composition and states:** a command/search bar (Cmd+K affordance) and a conversation panel beside the data
  plate; show `default`, `loading`, `answer`, `empty` and `error` (whichever `screens.md` names) as labelled
  `data-state` blocks, with a mono caption naming the trigger. The panel keeps the data visible beside it.
- **Type voice:** input and answer copy from the contract; mono for commands/shortcuts, quiet metadata for
  sources and timestamps.
- **Colour seeds:** neutral panel and input surfaces, `primary` for the send/run action, `warning`/`danger` for
  uncertainty or failure; never colour-only status.
- **CSS treatment and motion:** static input and answer blocks; skeleton pulses stop under
  `prefers-reduced-motion`. No JavaScript, live model call or fabricated answer value not present in the
  contract/API examples.
- **Gate risks:** a live-looking input that does nothing, invented entities or AI answers, and unlabelled
  controls or panels that read as an interactive app when the page is a static state sheet.

### Progressive Disclosure & Side Drawers

- **Fit:** tables, queues and lists with rich row detail; keeps the main monitoring context visible.
- **Composition and states:** keep only overview metrics on the main screen; when a row is opened, a
  slide-over drawer sits on the right. Draw both the default screen and the open-drawer state as separate
  `data-state` blocks (using the contract's state name) with the same row context visible; no click script.
- **Type voice:** overview at a glance, drawer titled with the row's identifier, field labels in mono or
  quiet caps; keep drawer headings at the body/heading scale, not oversized.
- **Colour seeds:** main screen stays neutral; drawer uses `surface` with a clear `edge` or shadow boundary and
  one `primary` action; dimming overlay must keep the underlying context legible.
- **CSS treatment and motion:** static open/closed states, CSS-only transition on the drawer if desired with
  `prefers-reduced-motion`; never hide required data behind hover alone.
- **Gate risks:** the open-drawer state missing from `screens.md`, a drawer invented with no trigger content,
  and the overlay making the rest of the screen unreadable or overflowing on mobile.

### Actionable Workspace

- **Fit:** operations, approvals, moderation, inventory and support queues where acting in place beats leaving
  the table.
- **Composition and states:** table rows with inline-editable fields, status selectors or approve/reject
  actions; draw the default row, editing state, confirmation and success/error result as contract states,
  each tagged `data-state`. Keep controls labelled and within the row's column rhythm.
- **Type voice:** table body stays compact and scannable; action labels are verbs from the contract; mono for
  IDs and timestamps.
- **Colour seeds:** `primary` for the row action, `edge` for inputs, `success`/`warning`/`danger` beside words
  for state changes; edited cells get a subtle `surface` or `line` cue, not a colour-only flash.
- **CSS treatment and motion:** static edit/confirm blocks, focus-visible rings and CSS hover/focus feedback
  with reduced-motion guard; no JavaScript mutation, fake save or fake toast.
- **Gate risks:** implying a live mutation the contract does not define, unlabelled inline inputs, status
  changing by colour alone, and action columns crushed on narrow screens.

### Inline Sparklines & Micro-Charts

- **Fit:** KPI cards, summary strips and table headers where a trend beside the total gives immediate context.
- **Composition and states:** put a small sparkline, progress bar or delta chip beside the KPI value, with the
  period and value labelled in words; draw only the values the API contract/screen examples supply. No chart
  library and no invented series.
- **Type voice:** large tabular KPI value, quiet period label, mono axis/extremes only when shown; keep labels
  attached to the mark.
- **Colour seeds:** `primary` for the trend mark, `success`/`warning`/`danger` for anomaly or threshold, `line`
  for track/axis; never rely on the sparkline colour alone.
- **CSS treatment and motion:** static inline SVG or CSS bars over theme role classes/tokens (for example
  `text-primary` + `stroke-current` or `bg-primary`), width/height from the theme scale; no literal colours,
  no animation required.
- **Gate risks:** thin low-contrast strokes, unreadable SVG without a text value, literal SVG colours failing
  token discipline, and a trend drawn from invented numbers.

### Low-Glare Dark Mode

- **Fit:** real-time monitoring, night-shift operations and long-session analytics where a pure black screen
  causes glare and eye strain.
- **Composition:** dark slate/charcoal ground with one focal data region per viewport; cards use dark `surface`
  and `line` layers rather than white-on-black glare; keep density calm and hierarchy obvious.
- **Type voice:** unchanged from the visual direction; ensure dark `muted` and metadata stay readable at small
  sizes.
- **Colour seeds:** dark `bg`, `surface`, `ink`, `muted`, `line`, `edge` and status pairs from slate/charcoal
  roles — never `#000` black or `#fff` white; check contrast against the dark surface, not the light one.
- **CSS treatment and motion:** avoid heavy glow and bloom; use borders, elevation steps and restrained
  `color-mix` highlights; keep CSS-only motion under a `prefers-reduced-motion` guard.
- **Gate risks:** dark-mode contrast failures on `muted`/status text, reusing light tokens on dark, and glow
  or pure-black backgrounds destroying the low-glare intent.

## Choosing and recording

1. **Read the brief's cues.** Subject world, audience, product surface, language, constraints and existing brand
   material decide which directions are compatible. If brand material exists, it wins outright.
2. **Shortlist two or three visual directions.** Each option gets one sentence on fit and one on trade-off. Do
   not mix two visual directions in one theme; `Tactile Micro-interactions` may layer onto one.
3. **Add one or two dashboard patterns for data-heavy screens.** For a dashboard, admin, report or data-heavy
   screen, shortlist one or two patterns from **Dashboard directions** that fit the data and the contract
   states; never turn a pattern into a second visual identity. A pattern needing a state absent from
   `screens.md` is a contract gap — raise it, do not draw it.
4. **Let the user choose.** A delegated choice takes the first recommended direction and records
   `[user: delegated]` in the theme comment. Never offer all seven visual directions or all seven patterns at
   once, never decide silently.
5. **Lock one identity line.** Name subject world, palette roles, shape language, type voice and one memorable
   motif; write the tokens in `theme.css` and keep every page on those roles.
6. **Translate, don't fake.** `Immersive 3D & Scrollytelling` becomes labelled static key frames; `Interactive
   Product Sandbox` becomes static contract states. Dashboard drawers, command/chat panels and inline edits are
   labelled static `data-state` blocks too. Non-core behaviour is `cpt-ship`'s work, never a script in the
   mockup.
