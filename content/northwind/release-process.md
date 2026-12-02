---
id: release-process
title: Release process
owner: Engineering
updated: 2026-11-18
tags: [release, deploy, production, friday, on-call, ci, rollback, hotfix, billing]
summary: How code gets to production at Northwind, including the Friday sign-off rule.
---

# Release process

Northwind ships from `main` with a release train. A merge to `main` starts CI, but **CI does not deploy to production on its own**. Deployment happens when the release train is promoted by the person on call.

## Normal releases

The release train runs on **Tuesday and Thursday at 14:00 UTC**. A change must have:

- a green CI run on `main`
- at least one human review (not the author)
- a short release note in `#eng-releases`

Promotion is a two-step action in the deploy console: build, then promote. If the build is older than 24 hours, rebuild before promoting.

## Friday releases

**Production releases on Friday require sign-off from the current on-call engineer.** This is NW-REL-004 and it is not optional, including for one-line fixes and hotfixes.

The sign-off is recorded in `#eng-oncall` with `/oncall approve <change>` before the promote step. "The fix is small" is not a reason to skip it. The on-call engineer is the person who will be paged if the change breaks something over the weekend.

If the on-call engineer cannot be reached within 15 minutes, escalate to the engineering manager. Do not promote while waiting.

## Hotfixes

A hotfix uses the same release train with an `hotfix/` branch prefix. It skips the normal train schedule, but it does **not** skip review, CI, or the Friday sign-off rule.

## Rollback

Every production change must have a rollback path. The default is to promote the previous build. Billing changes additionally require a rollback note in the release record because a bad billing deploy can mis-charge customers even after the code is rolled back.

## What good looks like

Boring, reversible releases. Small diffs. A named human who owns the outcome. If a release needs a persuasive story about why the usual process does not apply, that is a signal to stop and ask.
