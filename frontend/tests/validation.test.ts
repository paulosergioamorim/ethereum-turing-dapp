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
    decimals: 1,
    students: [{ name: "alice", address: "0xa", balance: 0n }],
  } as Snapshot,
};
it("valida voto e emissão com precisão bigint", () => {
  expect(validateTuringAction(base)).toBe(20n);
  expect(validateTuringAction({ ...base, amount: "0,1" })).toBe(1n);
  expect(validateTuringAction({ ...base, amount: "1.5" })).toBe(15n);
  expect(
    validateTuringAction({
      ...base,
      action: "issueToken",
      isAdmin: true,
      amount: String(2n ** 200n),
    }),
  ).toBe(2n ** 200n * 10n);
});
it("usa os decimals do contrato na conversão", () => {
  const snapshot = (decimals: number) =>
    ({ ...base.snapshot, decimals }) as Snapshot;
  expect(
    validateTuringAction({ ...base, amount: "1", snapshot: snapshot(0) }),
  ).toBe(1n);
  expect(() =>
    validateTuringAction({ ...base, amount: "0.5", snapshot: snapshot(0) }),
  ).toThrow();
  expect(
    validateTuringAction({ ...base, amount: "0.05", snapshot: snapshot(2) }),
  ).toBe(5n);
  expect(() =>
    validateTuringAction({ ...base, amount: "0.21", snapshot: snapshot(2) }),
  ).toThrow();
});
it.each([
  { readyToWrite: false },
  { hasProvider: false },
  { username: "" },
  { snapshot: { ...base.snapshot, votingEnabled: false } },
  { name: "missing" },
  { address: "0xA" },
  { amount: "0" },
  { amount: "2.1" },
  { amount: "0.0" },
  { amount: "0.15" },
  { amount: "abc" },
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
