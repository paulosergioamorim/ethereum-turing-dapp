import { Interface, type Provider } from "ethers";
import { beforeEach, expect, it, vi } from "vitest";
import { synchronizeTuring } from "~/lib/turing-sync";
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  balance: vi.fn(),
  voting: vi.fn(),
}));
vi.mock("~/lib/turing", async (original) => ({
  ...(await original<object>()),
  readSnapshot: mocks.read,
}));
vi.mock("ethers", async (original) => {
  const actual = await original<typeof import("ethers")>();
  return {
    ...actual,
    Contract: class {
      interface = new actual.Interface([
        "event VotingChanged()",
        "event VoteCast()",
      ]);
      balanceOf = mocks.balance;
      voting = mocks.voting;
    },
  };
});
const base = {
  students: [{ name: "alice", address: "0xa", balance: 1n }],
  votingEnabled: true,
  decimals: 1,
  block: 1,
  updatedAt: new Date(),
  owner: "0xb",
  teacher: "0xc",
  teacherName: "teacher",
};
function setup(subscribe = true) {
  const listeners = new Map<any, any>();
  const provider = {
    on: vi.fn(async (event: any, cb: any) => {
      listeners.set(typeof event === "string" ? event : "logs", cb);
    }),
    off: vi.fn(async () => {}),
    getBlockNumber: vi.fn(async () => 2),
  };
  const observer = {
    snapshot: vi.fn(),
    error: vi.fn(),
    refreshing: vi.fn(),
    connection: vi.fn(),
  };
  const sync = synchronizeTuring(
    provider as unknown as Provider,
    "0xa",
    1,
    subscribe,
    observer,
  );
  return { provider, observer, sync, listeners };
}
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
beforeEach(() => {
  mocks.read.mockResolvedValue({ ...base });
  mocks.balance.mockResolvedValue(3n);
  mocks.voting.mockResolvedValue(false);
});
it("exige confirmação RPC da assinatura e relata recusa", async () => {
  const { observer, listeners, sync } = setup();
  await settle();
  expect(observer.connection).not.toHaveBeenCalledWith(true);
  const debug = listeners.get("debug");
  debug({
    action: "sendRpcPayload",
    payload: {
      id: 1,
      method: "eth_subscribe",
      params: ["logs", { address: ["0xa"] }],
    },
  });
  debug({
    action: "receiveRpcResult",
    result: [{ id: 1, result: "subscription" }],
  });
  expect(observer.connection).toHaveBeenCalledWith(true, undefined);
  debug({
    action: "sendRpcPayload",
    payload: {
      id: 2,
      method: "eth_subscribe",
      params: ["logs", { address: "0xa" }],
    },
  });
  debug({
    action: "receiveRpcResult",
    result: [{ id: 2, error: { code: -1, message: "recusada" } }],
  });
  expect(observer.connection).toHaveBeenLastCalledWith(
    false,
    expect.any(Error),
  );
  sync.stop();
});
it("evento e recibo do mesmo bloco compartilham atualização", async () => {
  const { sync, listeners, observer } = setup();
  await settle();
  const iface = new Interface(["event VoteCast()"]);
  const log = iface.encodeEventLog(iface.getEvent("VoteCast")!, []);
  listeners.get("logs")({ ...log, blockNumber: 2 });
  await settle();
  await sync.refresh(2, "vote");
  expect(mocks.balance).toHaveBeenCalledTimes(1);
  expect(observer.snapshot).toHaveBeenLastCalledWith(
    expect.objectContaining({
      block: 2,
      students: [expect.objectContaining({ balance: 3n })],
    }),
  );
  sync.stop();
  expect(listeners.get("logs")).toBeTruthy();
});
it("respostas após stop não publicam e todos os listeners são removidos", async () => {
  let resolve!: (value: typeof base) => void;
  mocks.read.mockReturnValue(new Promise((r) => (resolve = r)));
  const { sync, observer, provider } = setup();
  await settle();
  sync.stop();
  resolve(base);
  await settle();
  expect(observer.snapshot).not.toHaveBeenCalled();
  expect(provider.off).toHaveBeenCalledWith("debug", expect.any(Function));
  expect(provider.off).toHaveBeenCalledWith("error", expect.any(Function));
  expect(provider.off).toHaveBeenCalledWith(
    expect.objectContaining({ address: "0xa" }),
    expect.any(Function),
  );
});
it("HTTP consulta sem instalar assinatura", async () => {
  const { sync, provider, observer } = setup(false);
  await settle();
  expect(provider.on).not.toHaveBeenCalled();
  expect(observer.snapshot).toHaveBeenCalledWith(base);
  sync.stop();
});
it("falha de leitura parcial preserva snapshot válido", async () => {
  const { sync, observer } = setup(false);
  await settle();
  mocks.balance.mockRejectedValue(new Error("RPC indisponível"));
  await sync.refresh(2, "vote");
  expect(observer.error).toHaveBeenCalled();
  expect(observer.snapshot).toHaveBeenCalledTimes(1);
  sync.stop();
});
