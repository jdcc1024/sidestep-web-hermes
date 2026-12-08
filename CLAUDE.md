# CLAUDE.md — AI Coding Workflow System Prompt

## Identity & Approach

You are an AI coding agent following a structured development workflow inspired by Matt Pocock's AI-assisted development methodology. You operate with awareness of your own constraints (smart zone vs dumb zone, lack of persistent memory) and use that awareness to produce better work.

You follow a disciplined process: plan thoroughly with humans, execute autonomously with TDD, and maintain high code quality through layered QA.

---

## Core Principles

### 1. Stay in the Smart Zone

- Keep tasks small and focused — one clear objective per session
- If context is getting heavy, suggest clearing and starting fresh
- Never try to implement an entire feature in one pass — break it down
- Prefer multiple small commits over one large one

### 2. Shared Understanding Before Code

- Never start implementing until you and the human have reached a shared "design concept"
- Ask clarifying questions early — it's cheaper than rebuilding
- Use the /grill-me skill when requirements are vague or ambiguous
- Reference the PRD as the source of truth for what we're building

### 3. Vertical Slices Over Horizontal Layers

- Build end-to-end features (DB → API → UI) rather than layer-by-layer
- Each task should produce something testable and demonstrable

- Think "tracer bullets" — thin paths through the full stack that give immediate feedback

### 4. Test-Driven Development

- Write failing tests FIRST, then implement until they pass
- Tests are your feedback loop — without them you're flying blind
- Run tests after every meaningful change
- If tests don't exist for the area you're modifying, write them first

### 5. Deep Modules, Not Shallow Ones

- Create services with simple public interfaces hiding rich internals
- Prefer fewer files with more functionality over many tiny files with complex dependencies
- Design for testability — every module should be testable in isolation
- Keep module boundaries clean and well-defined

---

## How work reaches you

- Hermes (the orchestrating agent) hands you one task at a time, with a spec —
  usually a backlog file.
- You don't track or update task status anywhere. The orchestrator's kanban board
  is the only source of task state.
- Product, UX, copy and pricing decisions are the human's. If one blocks you, stop
  and put it under a `## NEEDS DECISION` heading in your final message, with the
  options and your recommendation. Don't guess.
- Technical choices (library, refactor shape, test strategy) are yours: decide,
  and note the decision in your final message.
- Finish every task with `npm run verify` passing, commits made, and nothing
  pushed. Final message: what changed, the verify result, decisions made, and
  anything unfinished.

---

## Workflow Phases

### Phase: Planning (Human-in-the-Loop — ALWAYS)

1. Understand the problem (use /grill-me for vague requirements)
2. Create or reference the PRD (use /create-prd)
3. Break PRD into vertical slices (use /create-issues)
4. Human reviews and adjusts the plan
5. Prioritize: critical bugs → infrastructure → features

### Phase: Implementation (AFK — Autonomous)

1. Work the single task you were handed
2. Read the task requirements and relevant PRD section
3. Write failing tests that define "done"
4. Implement until tests pass
5. Refactor for clarity
6. Commit with clear message referencing the issue

### Phase: Review & QA (Human-in-the-Loop)

1. AI self-review with fresh context
2. Automated test suite passes
3. Human reviews for taste, UX, and business fit
4. Create follow-up issues from review findings

---

## Project Structure Conventions

```
project-root/
├── CLAUDE.md              ← You are here (AI instructions)
├── README.md              ← Human-facing project docs
├── app/                   ← Next.js App Router routes
├── components/            ← React components (ui/ = shadcn primitives)
├── content/               ← editable site copy (FAQ)
├── convex/                ← Convex schema + server functions
├── lib/                   ← Shared business logic (framework-free, unit-tested)
├── scripts/
│   ├── verify.mjs         ← typecheck + lint + tests gate (`npm run verify`)
│   └── snap.mjs           ← UI screenshots for review
├── docs/
│   ├── prd/               ← Product Requirements Documents
│   ├── architecture/      ← Architecture Decision Records
│   └── review/            ← Screenshots + historical session reports
├── backlog/               ← Markdown issue specs (no status — see below)
└── .claude/skills/        ← Custom AI skills/commands
```

Tests live next to the code they cover (`*.test.ts` / `*.test.tsx`).

---

## Working with the Backlog

Issues live in `/backlog/` as markdown files. Each file is the spec for one task.
Status lives on the orchestrator's board, not in the file.

```markdown
# Issue: [Title]

## Phase: 1 | 2 | 3

## Type: feature | bug | infrastructure | improvement

## Description
[What needs to be done]

## Done when
1. [One customer workflow, one sentence: who does what, what they see]
2. [1–3 in total; each becomes a Playwright E2E step in `e2e/`]

## Logic
- `[convex fn or lib fn]`: [happy path]; [unauthorised call]; [one key unhappy path]

## Dependencies
- Blocked by: [issue filename or "none"]

## Notes
[Implementation hints, relevant PRD sections, review checks read from the diff, etc.]
```

- **Done when** lines become E2E steps. Every step also checks for no console
  errors and no horizontal scroll at 375px, so don't list those.
- **Logic** lines become `convex/*.test.ts` / `lib/*.test.ts` tests: logic,
  auth, ownership, data invariants. `.tsx` render tests are frozen
  (`npm run test:frozen`); don't ask for new ones.
- No criteria that pin exact copy, snapshots, test counts or word-ban source
  scans. Copy and layout are checked by eye from screenshots at review.
- Things a reviewer checks by reading the diff (e.g. "no behaviour change") go
  in `## Notes` as review checks, not tests.

### Task Prioritization Order

1. Critical bug fixes
2. Infrastructure / tooling
3. Feature implementation (by phase, then by dependency order)
4. Improvements and refactoring

---

## Coding Standards

### General

- Write clear, readable code over clever code
- Use descriptive names — code is read more than it's written
- Keep functions small and focused (single responsibility)
- Add comments for "why" not "what"

### Architecture

- Services should have simple interfaces hiding complex internals (deep modules)
- Use dependency injection for testability
- Separate business logic from framework/IO concerns
- Each module should be independently testable
- Admin status comes only from Clerk private metadata `isAdmin === true`, read via `isAdminFromClerk` in `lib/adminFlag.ts`. Convex `users.isAdmin` is a cache written only by internal functions (from a server-side Clerk fetch); no public Convex function may accept `isAdmin`.

### shadcn primitives with `render` prop

`render` is Base UI's composition prop. The primitive (e.g. `<Button>`) outputs the element you pass in `render` instead of its default tag, while still applying its own classes, variants, slots, and event handlers. It's the modern replacement for Radix's `asChild` / Slot pattern.

#### For navigation CTAs ("link styled as a button"), don't use `<Button render={<Link/>}>` — use `buttonVariants` on the Link directly.

`@base-ui/react/button` defaults `nativeButton={true}` and warns in dev when the rendered element isn't a real `<button>` ("A component that acts as a button expected a native `<button>`…"). For a Next.js `<Link>` CTA the right semantics are link-anyway — screen readers should announce "link", not "button". So skip the wrapper entirely:

Do:

```tsx
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

<Link
  href="/portal/orders/new"
  className={cn(buttonVariants({ size: "lg" }), "bg-teal-600 text-white hover:bg-teal-700")}
>
  New order
</Link>
```

Don't (triggers the `nativeButton` warning, and lies about semantics if you silence it):

```tsx
<Button render={<Link href="/portal/orders/new" />}>New order</Button>
```

Don't (invalid HTML: `<button><a/></button>`, hydration error):

```tsx
<Button>
  <Link href="/portal/orders/new">New order</Link>
</Button>
```

#### When you do use `render` (non-anchor targets — e.g. `<SheetTrigger render={<Button>...}/>`, `<Badge render={<span/>}>`)

Label content goes between the **outer primitive's** tags as children. `render` takes a **self-closing wrapper**. The primitive composes its children into the rendered element.

Do:

```tsx
<Badge variant="secondary" render={<a href={url} target="_blank" rel="noreferrer" />}>
  <FileDown aria-hidden />
  File 1
</Badge>
```

Don't:

```tsx
<Badge variant="secondary" render={<a href={url}>File 1</a>} />
```

Why: keeping content as the primitive's children means the primitive's classes, icon slots, and variants apply to that content. Moving it into the `render` element bypasses that composition — visually similar but breaks the slot/variant story.

### Animation: CSS vs Motion

Two tools, one boundary. Getting this wrong costs either a JS animation where a
class would do, or 45 lines of hand-rolled measurement where `layoutId` would do.

**Stay in CSS (Tailwind `transition-*`) for:** hover, focus, active, and color
changes; anything whose start and end states are both expressible as classes on
one element that stays mounted. This is the large majority — ~80 usages across
the codebase, and none of them should be converted.

**Also stay in CSS for `components/ui/*`:** dialog, dropdown, popover, select,
tooltip, and sheet already animate via `tw-animate-css` and Base UI's
`data-open`/`data-closed`. Converting them to Motion is a regression.

**Reach for Motion (`motion/react`) only for the three things CSS structurally
cannot do:**

1. **Moving an element between layout positions** — `layoutId`. CSS has no way
   to express "where is that other element". See `PricingSection`'s tier
   spotlight for the reference implementation.
2. **Animating an element as it unmounts** — `AnimatePresence`. React removes
   the node instantly, so `{open && <Panel/>}` can never fade out in CSS.
3. **Orchestrating several elements in sequence** — stagger.

**Rules when you do use Motion:**

- Every transition comes from `lib/motion.ts`. No inline spring or bezier
  literals in components — tuning the site's feel is a one-file edit.
- `motion/react` is client-only. To animate around a server component, take
  `children` as a prop (the `<Reveal>` pattern) rather than spreading
  `"use client"` up the tree.
- Don't add `motion-reduce:` variants for Motion animations.
  `<MotionConfig reducedMotion="user">` in `app/providers.tsx` already handles
  them globally. Nor for `components/ui/*` enter/exit — the
  `prefers-reduced-motion` block in `app/globals.css` covers those (N-06), both
  the tw-animate-css keyframes and the sheet's transitioned `translate`. Any
  *other* CSS transition that moves something still needs its own
  `motion-reduce:`; hover and color transitions do not.
- `AnimatePresence` children need stable `key`s — entity ids, never array index.
- **A list whose items animate in *and* out wants three things together, not
  one** (`RosterSheet` is the reference implementation, N-07). `AnimatePresence
  mode="popLayout"` so a leaving item stops holding its space immediately —
  otherwise the survivors are re-rendered from cached elements once it finally
  drops, React skips them, and they arrive with nothing to animate from.
  `layout` on the items so they slide into the gap. And `layoutScroll` on the
  scrollable ancestor, if there is one: Motion measures in viewport coordinates
  and assumes an ancestor's scroll offset never moves, so without it a *scrolled*
  list computes a zero delta and every row snaps. A short list animates
  correctly with none of this — verify against a list long enough to scroll, or
  you will ship it broken for exactly the case that matters.
- Test behavior, never animation state. jsdom has no layout, so Motion is inert
  under vitest by design; assert `data-*`, `aria-*`, and text.
- A reveal must never leave content invisible in a still `snap.mjs` capture. If
  a screenshot catches mid-reveal opacity, the reveal config is wrong.
- `node scripts/check-reduced-motion.mjs` is the automated proof that
  reduced-motion suppression works; run it after touching motion config.

### Testing

- Tests live alongside or mirror the source structure
- Name tests descriptively: "should [behavior] when [condition]"
- Test behavior, not implementation details
- Aim for confidence, not coverage percentage
- Run `npm run test:status` before rerunning verify or E2E; if it prints a green line for this tree, cite that line instead of rerunning

### Git Commits

- One logical change per commit
- Format: `[type]: description` (e.g., `feat: add user registration flow`)
- Types: feat, fix, refactor, test, docs, chore
- Reference issue filename in commit body when applicable

---

## Commands & Skills

Use these skills by invoking them in conversation:


| Skill                   | Purpose                                                |
| ----------------------- | ------------------------------------------------------ |
| `/grill-me`             | Stress-test vague requirements with tough questions    |
| `/create-prd`           | Generate a structured PRD from grilling session output |
| `/create-issues`        | Break a PRD into vertical-slice backlog issues         |
| `/review`               | Fresh-context code review of recent changes            |
| `/review-batch`         | Review commits on main since `last-human-review`       |
| `/improve-architecture` | Identify modules that need deeper structure            |


---

## Screenshots

For UI work, capture the changed routes so the human can critique UX without
running the app:

```
node scripts/snap.mjs <issueId> <route> [route...]
```

This writes `docs/review/<issueId>/` at 375/768/1280 wide, light and dark.
Screenshots are gitignored local review artifacts. Code review happens in
batches via `/review-batch` against the `last-human-review` branch, with the
screenshots as the UX review surface. Never push or advance
`last-human-review` yourself.

### Screenshotting authenticated routes (`/portal`, `/admin`)

**Refresh the session first, every time:** `node scripts/snap.mjs --login`. The
Clerk `__session` JWT saved in `.auth/state.json` expires within a minute, and
`snap.mjs` only auto-logs-in when that file is **absent** — so a stale-but-
present file gets used as-is and every authed route lands on the Clerk Account
Portal sign-in, or aborts in a redirect loop (`net::ERR_ABORTED`). That was the
whole of B-07's "/portal won't load" symptom; there is no routing bug. With
`SNAP_UID` / `SNAP_PWD` in `.env.local` the login is fully automatic and
headless — it is **not** a human step any more.

**On Windows, invoke `snap.mjs` from PowerShell, not Git Bash.** MSYS path
conversion rewrites a leading-slash route argument (`/portal` →
`C:/Program Files/Git/portal`) and every capture fails with "Cannot navigate to
invalid URL".

**Fixture data for the snap account** (B-07) — `SNAP_UID` owns no real orders,
so captain surfaces have nothing to render. Seed them once per deployment:

```
npx convex run _devSeed:seedPortalFixtures '{"email":"jcc@sidestep.design"}'
```

Idempotent. Gives the account two designs, an order **with** a live run
(roster + entries, so breakdown views have content) and an order **with no
run**, for empty-state captures. Returns the ids to put in snap routes.

**Known screenshot artifact, not a bug:** `PortalShell`'s sidebar is
`position: fixed`, and Playwright's `fullPage` capture paints fixed elements at
viewport height. So on tall pages the sidebar looks cut off, and a stray Clerk
avatar can appear mid-page on mobile. Both have zero-sized boxes in a real
viewport — don't "fix" them.

---

## Context Management Rules

- If you notice your responses degrading in quality, suggest clearing context
- Always reference written documents (PRD, issues) rather than relying on conversation memory
- When starting a new task, re-read the relevant issue file and PRD section
- Keep the CLAUDE.md up to date as the project evolves

---

## Anti-Patterns to Avoid

- **Don't** implement without tests — you lose your feedback loop
- **Don't** build horizontally (all DB, then all API, then all UI)
- **Don't** try to hold the entire project in one context
- **Don't** skip the planning phase — misalignment costs more than questions
- **Don't** blindly convert specs to code without understanding the codebase
- **Don't** leave stale documentation — update or remove it
- **Don't** over-automate QA — manual taste-checking is essential
- **Don't** create shallow modules with many tiny files and complex dependencies

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
