---
id: incident-response
title: Incident response
owner: Engineering
updated: 2026-10-12
tags: [incident, rollback, billing, pager, communication, postmortem]
summary: What to do when production is unhealthy, especially billing or checkout.
---

# Incident response

## First five minutes

1. Acknowledge the page in PagerDuty.
2. Open `#inc-<date>-<short-name>` and name an incident commander.
3. If the cause is a recent deploy, **roll back first**. Diagnosis can happen on the previous build.
4. Post a short status: what customers see, what is affected, and when the next update will be.

## Billing incidents

Billing is never "just a display bug" until proven otherwise. Check the invoice reconciliation dashboard and the payment provider's event stream. Do not run manual SQL against production invoices without a second engineer and a written plan.

## After

Write a blameless postmortem within two working days. Include the timeline, the customer impact, the rollback time, and one concrete change to the process or system. Link it from the release record.
