import { existsSync } from "node:fs";
import { DstackClientV0 } from "@phala/dstack-sdk";
import { fromHex, simulatedQuoteProvider, type QuoteProvider } from "@longproof/core";

const SOCK = process.env.DSTACK_SOCKET ?? "/var/run/dstack.sock";

/**
 * TEE_MODE=dstack  real Intel TDX quote from the dstack guest agent (Phala Cloud CVM)
 * TEE_MODE=sim     simulated quote, clearly marked, for laptops and CI
 * TEE_MODE=auto    dstack if the socket exists, else sim (default)
 */
export function quoteProvider(codeIdentity: string): { mode: "dstack" | "sim"; provider: QuoteProvider } {
  const want = (process.env.TEE_MODE ?? "auto").toLowerCase();
  const useDstack = want === "dstack" || (want === "auto" && existsSync(SOCK));
  if (!useDstack) return { mode: "sim", provider: simulatedQuoteProvider(codeIdentity) };
  const client = new DstackClientV0(SOCK);
  return {
    mode: "dstack",
    provider: async (reportData) => {
      const res = await client.getQuote(reportData);
      return { type: "tdx", quote: fromHex(res.quote) };
    },
  };
}
