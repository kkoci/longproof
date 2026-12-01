import { createPublicClient, http, type Address, type Hex as VHex, type PublicClient } from "viem";
import { qorechainTestnet } from "@qorechain/evm";
import type { Hex, RegistryView } from "@longproof/core";
import abi from "../abi/LongproofRegistry.json" with { type: "json" };

export const REGISTRY_ABI = abi;
export const PQC_VERIFY_ADDRESS = "0x0000000000000000000000000000000000000a01" as const;
export const PQC_VERIFY_ABI = [
  {
    type: "function",
    name: "pqcVerify",
    stateMutability: "view",
    inputs: [
      { name: "pubkey", type: "bytes" },
      { name: "sig", type: "bytes" },
      { name: "message", type: "bytes" },
    ],
    outputs: [{ type: "bool" }],
  },
] as const;

const hex = (b: Uint8Array) => `0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}` as VHex;

export function publicClient(rpc?: string): PublicClient {
  return createPublicClient({ chain: qorechainTestnet, transport: http(rpc) }) as PublicClient;
}

/** RegistryView backed by the deployed LongproofRegistry on QoreChain testnet. */
export class ChainRegistry implements RegistryView {
  readonly label: string;
  constructor(
    readonly address: Address,
    readonly client: PublicClient = publicClient(),
  ) {
    this.label = `QoreChain testnet ${address.slice(0, 10)}… (precompile 0x…0a01)`;
  }
  private read(functionName: string, args: unknown[] = []) {
    return this.client.readContract({ address: this.address, abi: REGISTRY_ABI as any, functionName, args }) as Promise<any>;
  }
  async qdayAt() {
    return Number(await this.read("qdayAt"));
  }
  async enclave(id: Hex) {
    const [enrolledAt, quoteHash, measurement] = (await this.read("enclaves", [id])) as [bigint, Hex, Hex];
    return enrolledAt ? { enrolledAt: Number(enrolledAt), quoteHash, measurement } : null;
  }
  async anchoredAt(digest: Hex) {
    return Number(await this.read("anchoredAt", [digest]));
  }
  async pqcVerify(pk: Uint8Array, sig: Uint8Array, msg: Uint8Array) {
    return (await this.client.readContract({
      address: PQC_VERIFY_ADDRESS,
      abi: PQC_VERIFY_ABI,
      functionName: "pqcVerify",
      args: [hex(pk), hex(sig), hex(msg)],
    })) as boolean;
  }
}
