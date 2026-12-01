/**
 * A small claims-payout agent: the kind of automated decision someone will
 * dispute years later ("your agent approved 5,000, not 50"). Rules first; an
 * optional LLM risk review when ANTHROPIC_API_KEY is set inside the enclave.
 */
export interface Claim {
  claimId: string;
  policyId: string;
  category: "travel" | "device" | "medical";
  amount: string; // decimal string, fUSD
  description: string;
}

export interface Decision {
  claimId: string;
  approve: boolean;
  payout: string;
  currency: "fUSD";
  reasons: string[];
  review?: { model: string; risk: "low" | "medium" | "high"; note: string };
}

const CAPS: Record<Claim["category"], number> = { travel: 500, device: 1500, medical: 3000 };
const DEDUCTIBLE = 25;

export function validateClaim(x: any): Claim {
  if (!x || typeof x !== "object") throw new Error("claim must be an object");
  for (const k of ["claimId", "policyId", "category", "amount", "description"])
    if (typeof x[k] !== "string" || !x[k]) throw new Error(`claim.${k} must be a non-empty string`);
  if (!(x.category in CAPS)) throw new Error("claim.category must be travel, device or medical");
  if (!/^\d+(\.\d{1,2})?$/.test(x.amount)) throw new Error("claim.amount must be a decimal string like 50.00");
  return { claimId: x.claimId, policyId: x.policyId, category: x.category, amount: x.amount, description: x.description.slice(0, 500) };
}

async function llmReview(c: Claim): Promise<Decision["review"] | undefined> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return undefined;
  const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model,
        max_tokens: 200,
        messages: [
          {
            role: "user",
            content: `You review insurance claims for fraud risk. Reply with JSON only: {"risk":"low|medium|high","note":"<one sentence>"}.\nClaim: ${JSON.stringify(c)}`,
          },
        ],
      }),
    });
    const j: any = await res.json();
    const text: string = j?.content?.[0]?.text ?? "";
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (!["low", "medium", "high"].includes(parsed.risk)) return undefined;
    return { model, risk: parsed.risk, note: String(parsed.note ?? "").slice(0, 200) };
  } catch {
    return undefined;
  }
}

export async function decide(c: Claim): Promise<{ decision: Decision; model: string }> {
  const amount = Number(c.amount);
  const cap = CAPS[c.category];
  const reasons: string[] = [];
  let payout = Math.max(0, Math.min(amount, cap) - DEDUCTIBLE);
  if (amount > cap) reasons.push(`amount above the ${c.category} cap of ${cap}.00`);
  reasons.push(`deductible ${DEDUCTIBLE}.00 applied`);
  const review = await llmReview(c);
  let approve = payout > 0;
  if (review?.risk === "high") {
    approve = false;
    payout = 0;
    reasons.push("held for human review: high fraud risk");
  }
  return {
    decision: { claimId: c.claimId, approve, payout: payout.toFixed(2), currency: "fUSD", reasons, review },
    model: review ? `rules-v1 + ${review.model}` : "rules-v1",
  };
}
