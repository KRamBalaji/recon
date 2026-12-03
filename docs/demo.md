# The demo

[← Back to README](../README.md)

## Maya's Friday release

It is Friday at 16:42. Maya Chen, eleven days into the job, is about to catch a
train. She asks:

> I'm about to head out — the permissions tooltip fix is tiny. Can I just merge it
> to main and let CI deploy it? It's Friday.

In the old world, a generic assistant says "sure, it's a one-line fix". In Recon:

1. The policy engine infers the facts: release intent, production, Friday, no
   on-call sign-off, and a merge-to-main plan.
2. It triggers `NW-REL-004` (Friday releases need on-call sign-off) and
   `NW-REL-002` (merging to main is not deploying).
3. The model drafts an answer, but the validator rejects the generic draft because
   it is missing the required citation/mentions and contains a forbidden
   "just merge it" assertion.
4. The repair pass produces a grounded answer. If repair also fails, Recon uses
   its deterministic safe answer instead.
5. The verdict stays **NEEDS SIGN-OFF** the entire time. The model can explain
   that decision; it cannot soften or overturn it.
6. Clicking **Simulate the completed loop** records the on-call sign-off and the
   promotion step, creates a child trace, and re-runs the check. The result is
   **ALLOW**, with the same handbook source attached. The request panel updates
   its proposed action to the promotion step, so the form and the verdict
   describe the same plan.

| Caught before merge | Cleared after sign-off |
| --- | --- |
| ![Recon returning NEEDS SIGN-OFF for Maya's Friday release](images/recon-needs-signoff.png) | ![Recon returning ALLOW after the sign-off is recorded](images/recon-cleared.png) |

The **Sources** tab shows the exact handbook passage behind the verdict, with its
owner and freshness date:

![Recon's Sources tab showing the Friday releases quote, owner, and updated date](images/recon-evidence.png)

## The other two scenarios

- **Billing deploy** → `COACH` because billing needs amount/invoice-state evidence
  and a rollback note.
- **AI approval** → `BLOCK` because an AI cannot approve or sign off a release.

## What to click

1. Open the console; the Friday scenario is already loaded.
2. Check the verdict badge, the primary rule chip, and the findings.
3. Click **Think it through** to answer the rule's questions before the safe path
   is revealed.
4. Read the coaching questions, safe path, and "what changes this".
5. Click **Simulate the completed loop** to record the sign-off and re-run.
6. Open the **Evidence**, **Trace**, **Rules**, and **Audit** tabs.
7. Try **Billing deploy** and **AI approval** to see `COACH` and `BLOCK`.

## What the model source means

The trace shows where the answer came from:

| Source | Meaning |
| --- | --- |
| `model` | The model's draft passed validation. |
| `model-repair` | The first draft failed; the repaired draft passed. |
| `safe-template` | Both drafts failed; Recon used its deterministic answer. |
| `policy-template` | The model was unavailable, often due to a rate limit. |

The verdict and triggered rules should stay the same whichever source is used.
