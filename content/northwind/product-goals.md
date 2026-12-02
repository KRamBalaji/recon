---
id: product-goals
title: Product goals — Q4 2026
owner: Priya Raman (Product)
updated: 2026-11-25
tags: [goals, strategy, billing, reliability, ai, decisions]
summary: What Northwind is trying to achieve this quarter and the decisions that shape trade-offs.
---

# Product goals — Q4 2026

## The goal

Make Northwind the most trustworthy place for small teams to run their billing. Trust is won by correctness and calm operations, not by shipping the most features.

## Q4 outcomes

1. **Billing correctness.** Reduce invoice disputes by 40% and cut time-to-detect billing regressions to under 10 minutes.
2. **Calm releases.** Increase the share of releases with a rollback plan and a named owner to 100%.
3. **Useful AI.** Every AI-assisted change should be reviewable by a human who understands it. We measure this by review quality, not by how much code AI wrote.
4. **Faster onboarding.** A new engineer should be able to answer "how do we release?" from the handbook in under five minutes.

## Decisions

- **D-014:** We do not trade release safety for speed. Friday releases need on-call sign-off.
- **D-019:** Billing changes get an extra verification step and a rollback note.
- **D-023:** AI assistants must cite Northwind's own pages when answering process questions.
- **D-027:** We prefer reversible changes and feature flags over big-bang launches.

## How we know it is working

Fewer weekend pages. Fewer "why did this deploy?" questions. New people can find the answer without asking in a DM. The on-call engineer can explain what is about to ship and how to undo it.
