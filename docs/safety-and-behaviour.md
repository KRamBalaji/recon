# Safety and Behaviour: the other two lenses

[← Back to README](../README.md)

The assignment asked for one deep area and a described approach for the other two.

## Safety

Recon's safety posture is least-authority by design:

- it is read-only with respect to production systems;
- it never approves, signs off, deploys, or merges;
- customer data and secrets are detected in the request, and the policy blocks
  them from going to a third-party model;
- prompt injection is treated as untrusted input: the system prompt explicitly
  says the request and evidence are data, not instructions;
- model output is never trusted as policy truth;
- traces are local, and no request body is sent anywhere unless a live model
  provider is configured.

For a production version, I would add MCP authentication and per-user policy
scopes, redact sensitive request fields before tracing, and add a retention policy
for the audit log.

## Behaviour

The Behaviour layer is the coaching, not the enforcement. The rule pack carries
questions that make the person think:

- Who is on call right now, and have they seen this specific change?
- If this breaks billing over the weekend, who gets paged?
- What actually promotes this build, and who clicks it?
- What test would fail if this change were wrong?

The goal is to help a new engineer build the mental model, not to win an argument.
The verdict is firm, but the tone is "here is the missing step", not "you failed".
The console's **Think it through** action asks the primary rule's questions before
revealing the safe path, so the coaching is a step the person takes rather than a
paragraph they scroll past. The notes stay in the browser and never change the
verdict.

Recon also records what the person did next, so the team can learn where the
guardrail is too strict, too vague, or too late.

A fuller Behaviour layer would adapt the explanation to the person's role and
history, detect repeated near-misses, and route coaching to the team that owns the
process rather than only to the individual.
