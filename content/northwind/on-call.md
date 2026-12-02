---
id: on-call
title: On-call
owner: Engineering
updated: 2026-11-04
tags: [on-call, approval, sign-off, incidents, escalation, pager]
summary: Who is on call, what they own, and how release sign-off works.
---

# On-call

One engineer is on call each week, Monday 09:00 to Monday 09:00. The rotation lives in PagerDuty and is mirrored in `#eng-oncall`.

## What on-call owns

- The production pager and the first response to incidents.
- Approving Friday production releases (`/oncall approve <change>`).
- Deciding whether to roll back during an incident.

Being on call is not a rubber stamp. The on-call engineer should ask what changed, what the rollback is, and what would tell us the change is unhealthy. If they are not confident, the release waits.

## Getting sign-off

1. Post the change link, the user impact, and the rollback plan in `#eng-oncall`.
2. Wait for the current on-call engineer to reply with `/oncall approve <change>`.
3. Paste the approval link into the release record before promoting.

If there is no reply in 15 minutes, escalate to the engineering manager. Never self-approve because you are the only one online.

## During an incident

Rollback first, diagnose second. Do not ship a speculative fix to production while billing or checkout is failing. Open an incident channel, name a commander, and write the timeline as you go.
