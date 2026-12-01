import type { Verdict } from "@longproof/core";

const C = { r: "\x1b[31m", g: "\x1b[32m", y: "\x1b[33m", d: "\x1b[2m", b: "\x1b[1m", x: "\x1b[0m" };
const ICON: Record<string, string> = {
  pass: `${C.g}PASS${C.x}`,
  fail: `${C.r}FAIL${C.x}`,
  warn: `${C.y}WARN${C.x}`,
  untrusted: `${C.y}VOID${C.x}`,
  skip: `${C.d}SKIP${C.x}`,
};

export function printVerdict(v: Verdict, qday: boolean) {
  const title = v.verifier === "longproof" ? "Longproof verifier" : "Classical verifier (today's practice)";
  console.log(`\n${C.b}${title}${C.x}${qday ? `  ${C.y}[Q-Day mode: ECDSA assumed broken]${C.x}` : ""}`);
  for (const c of v.checks) console.log(`  ${ICON[c.status]}  ${c.label}  ${C.d}(${c.basis}) ${c.detail}${C.x}`);
  console.log(`  => ${v.ok ? `${C.g}${C.b}ACCEPTED${C.x}` : `${C.r}${C.b}REJECTED${C.x}`}`);
}
