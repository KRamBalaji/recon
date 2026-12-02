---
id: engineering-principles
title: Engineering principles
owner: Engineering
updated: 2026-10-28
tags: [review, tests, flags, observability, migrations, billing, reversible]
summary: The defaults Northwind engineers use to keep changes small, observable and reversible.
---

# Engineering principles

## Make it reversible

Prefer changes that can be rolled back without a data migration. Use a feature flag for user-visible behaviour. If a change cannot be reversed, write down why before shipping.

## Keep the blast radius small

Small pull requests, one concern each. A release should be understandable from its title and release note. If a change touches billing, authentication, or the database, slow down and get a second pair of eyes.

## Tests are part of the change

Every production change needs a test that would fail without it. Billing changes need a test that covers the amount charged and the invoice state, not just the happy-path API response.

## Migrations are two-phase

Schema changes ship in two steps: add the new shape and write to both, then remove the old shape after the new code is live. Never drop a column in the same release that stops using it.

## Observe the outcome

A deploy is not done when CI is green. It is done when the dashboards show the expected change and no new errors. For billing, check the invoice reconciliation dashboard before calling it done.
