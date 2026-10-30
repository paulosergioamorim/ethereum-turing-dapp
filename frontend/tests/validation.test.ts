import { expect, it } from "vitest";
import type { Snapshot } from "~/lib/turing";
import { validateTuringAction } from "~/lib/turing-action";
const base = {
  action: "vote" as const,
  name: "alice",
  amount: "2",
  readyToWrite: true,
  hasProvider: true,
  isAdmin: false,
  username: "bob",
  address: "0xb",
  snapshot: {
    votingEnabled: true,
    students: [{ name: "alice", address: "0xa", balance: 0n }],
  } as Snapshot,
};
it("valida voto e emissão com precisão bigint", () => {
  expect(validateTuringAction(base)).toBe(2n);
  expect(
    validateTuringAction({
      ...base,
      action: "issueToken",
      isAdmin: true,
      amount: String(2n ** 255n),
    }),
  ).toBe(2n ** 255n);
});
it.each([
  { readyToWrite: false },
  { hasProvider: false },
  { username: "" },
  { snapshot: { ...base.snapshot, votingEnabled: false } },
  { name: "missing" },
  { address: "0xA" },
  { amount: "0" },
  { amount: "3" },
  { amount: "1.5" },
  { amount: String(2n ** 256n) },
  { action: "issueToken" as const },
])("rejeita pré-condição inválida", (patch) => {
  expect(() => validateTuringAction({ ...base, ...patch })).toThrow();
});
it.each(["votingOn", "votingOff"] as const)(
  "controle administrativo %s não precisa de quantidade",
  (action) => {
    expect(
      validateTuringAction({ ...base, action, isAdmin: true, amount: "" }),
    ).toBeUndefined();
    expect(() => validateTuringAction({ ...base, action })).toThrow();
  },
);
