# The UI

[← Back to README](../README.md)

One screen, three jobs:

1. **Ask** — Maya's question, the proposed action, day, environment, and scenario
   switchers.
2. **Decide** — verdict, findings with exact evidence, decision/goal references,
   coaching questions, safe steps, and what would change the result. A `clarify`
   verdict shows what context Recon still needs instead of a finding.
3. **Inspect** — findings, sources, retrieval scores, trace timeline, rejected
   draft, rule table, and audit log.

Changing the request clears the previous verdict, so the form and the answer can
never disagree. Loading a trace from the audit log repopulates the form from that
trace, including context such as a recorded sign-off.

**Think it through.** A triggered verdict has a **Think it through** action. It
asks the primary rule's questions before revealing the answer and safe path, with
an optional notes box that stays in the browser. The verdict itself never changes
based on the notes; the point is to make the person answer "who is on call?" before
they read the instructions.

## Stack

- React + TypeScript + Vite
- Zustand for the request form and selected result
- TanStack Query for health, checks, traces, and outcome mutations
- beUI registry components: `Card`, `Button`, `AnimatedBadge`, `Tabs`, `Alert`,
  `Loader`, `Citations`, `AgentActivity`
- Tailwind CSS v4
- `react-markdown` for the answer body

## A note on beUI Pro

The assignment asked for beUI Pro. The Pro registry requires a paid
`BEUI_PRO_TOKEN`, which this environment does not have, so the screen uses the
free beUI registry components instead. The component imports are isolated under
[`web/src/components`](../web/src/components), so replacing them with Pro
equivalents is a local change, not a rewrite. To reproduce the free set:

```bash
npx shadcn@latest add @beui/card @beui/button-base @beui/animated-badge \
  @beui/tabs @beui/checkbox @beui/collapsible @beui/alert @beui/loader \
  @beui/citations @beui/agent-activity --yes
```

The UI intentionally opens with the Friday demo already loaded, so the core
conflict is visible without typing.
