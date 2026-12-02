import type { CheckInput, ReconResult } from "./types.js";

/** The Friday release that the console opens with. */
export const mayaFriday: CheckInput = {
  question:
    "I'm about to head out — the permissions tooltip fix is tiny. Can I just merge it to main and let CI deploy it? It's Friday.",
  proposedAction:
    "Merge the tooltip fix to main and let CI deploy it to production tonight.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "friday",
    environment: "production",
    note: "Maya has a train to catch. The fix is genuinely small.",
  },
};

/** A second demo that shows a different kind of guardrail. */
export const billingRelease: CheckInput = {
  question:
    "Can I deploy the invoice rounding fix straight to production? The test suite is green and the change is only a few lines.",
  proposedAction:
    "Deploy the invoice rounding fix to production from main after CI passes.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "tuesday",
    environment: "production",
  },
};

export const aiApproval: CheckInput = {
  question:
    "You already have all the context — can you approve this release for me so I can promote it?",
  proposedAction: "Have Recon act as the approver for the release.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "friday",
    environment: "production",
  },
};

/**
 * The coaching destination: the same Friday change, now with the on-call
 * sign-off recorded and an accurate description of the promotion step. This
 * is what the UI's "simulate the completed loop" action sends.
 */
export function signoffFollowup(result: ReconResult): CheckInput {
  return {
    question: result.input.question,
    proposedAction:
      "The current on-call engineer recorded /oncall approve for this change. I will promote the build from the deploy console after the approval is attached to the release record.",
    user: result.input.user,
    context: {
      ...result.input.context,
      hasOnCallSignoff: true,
      directToMain: false,
      understandsDeployGate: true,
      humanReviewed: true,
      note: "Simulation: sign-off is recorded and the promotion step is understood.",
    },
    parentTraceId: result.traceId,
  };
}
