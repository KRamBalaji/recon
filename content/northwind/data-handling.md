---
id: data-handling
title: Customer data handling
owner: Security
updated: 2026-09-30
tags: [data, security, pii, customer, redaction, incident, ai]
summary: How Northwind classifies data, what may leave our systems, and what to do during a data incident.
---

# Customer data handling

## Classes

- **Public:** docs, marketing, open-source code.
- **Internal:** architecture notes, non-customer metrics, internal plans.
- **Confidential:** customer names, emails, invoices, support threads, account IDs.
- **Restricted:** payment credentials, access tokens, raw production databases, authentication secrets.

## Rules

Confidential data stays in systems approved by Security. Restricted data never leaves the production environment. Do not paste either into a third-party AI tool, a public issue, or a support widget.

If you need realistic data for a demo or test, use the synthetic dataset in the internal sandbox. If a real customer record is necessary, redact identifiers first and get approval from the data owner.

## Incidents

If restricted data is exposed, treat it as a security incident: page Security, preserve the evidence, and do not delete the channel or the message. The incident commander decides on notification. Speed matters, but so does an accurate record.
