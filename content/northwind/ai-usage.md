---
id: ai-usage
title: Using AI at Northwind
owner: Arjun Mehta (CTO)
updated: 2026-11-21
tags: [ai, assistant, review, verification, security, data, prompts]
summary: What AI assistants may and may not do, and how to check their answers.
---

# Using AI at Northwind

AI assistants are allowed and encouraged. They are not a source of authority. Northwind's handbook, decisions, and release records are.

## The three rules

1. **Verify process answers against the handbook.** If an assistant tells you how to release, deploy, handle customer data, or approve a change, open the linked page and check it. An answer without a source is a draft, not a decision.
2. **AI may draft; a human reviews.** AI-written code needs a human reviewer and the same tests as any other change. AI cannot approve its own work or sign off a release.
3. **Do not paste customer data or secrets into a third-party model.** Redact names, emails, account IDs, access tokens, and raw production rows. Use the internal sandbox for realistic data.

## Good use

- Summarising a design doc you already have open.
- Drafting tests and docs for a change a human will review.
- Asking "what am I missing?" before a release.
- Turning a handbook page into a checklist.

## Bad use

- "Just tell me the command" without checking the release process.
- Pasting a production database dump to debug a customer issue.
- Treating a confident answer as an approved decision.
- Asking AI to approve, sign off, or merge on your behalf.

When an assistant's answer conflicts with a handbook page, the handbook wins. Tell the team so the assistant or the page can be fixed.
