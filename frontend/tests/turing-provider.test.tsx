import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { TuringProvider, useTuring } from "~/components/TuringContext";
const mocks = vi.hoisted(() => ({
  wallet: {} as any,
  send: vi.fn(),
  refresh: vi.fn(),
  wait: vi.fn(),
  success: vi.fn(),
}));
vi.mock("~/components/EthereumContext", () => ({
  useEthereum: () => mocks.wallet,
}));
vi.mock("sonner", () => ({
  toast: { loading: vi.fn(() => 1), success: mocks.success, error: vi.fn() },
}));
vi.mock("~/lib/turing", async (original) => ({
  ...(await original<object>()),
  config: { address: "0xcontract", chainId: 1, rpcUrl: "", wsRpcUrl: "" },
  configurationError: "",
}));
vi.mock("ethers", async (original) => ({
  ...(await original<object>()),
  Contract: class {
    vote = mocks.send;
    issueToken = mocks.send;
    votingOn = mocks.send;
    votingOff = mocks.send;
  },
}));
vi.mock("~/lib/turing-sync", () => ({
  synchronizeTuring: (
    _p: unknown,
    _a: string,
    _c: number,
    _s: boolean,
    observer: any,
  ) => {
    observer.snapshot({
      students: [
        { name: "alice", address: "0xa", balance: 2n },
        { name: "bob", address: "0xb", balance: 0n },
      ],
      owner: "0xb",
      teacher: "0xc",
      teacherName: "teacher",
      votingEnabled: true,
      decimals: 1,
      block: 1,
      updatedAt: new Date(),
    });
    observer.refreshing(false);
    return { refresh: mocks.refresh, stop: vi.fn() };
  },
}));
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
beforeEach(() => {
  mocks.wallet = {
    address: "0xb",
    chainId: 1,
    provider: {
      send: vi.fn(async (method: string) =>
        method === "eth_accounts" ? ["0xb"] : "0x1",
      ),
      getSigner: vi.fn(async () => ({})),
    },
  };
  mocks.wait.mockResolvedValue({ status: 1, blockNumber: 2 });
  mocks.send.mockResolvedValue({ hash: "0xhash", wait: mocks.wait });
  mocks.refresh.mockResolvedValue(undefined);
});
it("confirma somente após recibo e impede dois envios", async () => {
  const receipt = deferred<any>();
  mocks.wait.mockReturnValue(receipt.promise);
  const { result } = renderHook(useTuring, { wrapper: TuringProvider });
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.execute("vote", "alice", "1");
  });
  await waitFor(() => expect(result.current.transaction.phase).toBe("mining"));
  expect(mocks.success).not.toHaveBeenCalled();
  await act(async () => {
    expect(await result.current.execute("vote", "alice", "1")).toBe(false);
  });
  expect(mocks.send).toHaveBeenCalledTimes(1);
  await act(async () => {
    receipt.resolve({ status: 1, blockNumber: 2 });
    expect(await pending).toBe(true);
  });
  expect(result.current.transaction.phase).toBe("success");
  expect(mocks.refresh).toHaveBeenCalledWith(2, "vote");
});
it("ignora confirmação da sessão anterior", async () => {
  const receipt = deferred<any>();
  mocks.wait.mockReturnValue(receipt.promise);
  const { result, rerender } = renderHook(useTuring, {
    wrapper: TuringProvider,
  });
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.execute("vote", "alice", "1");
  });
  await waitFor(() => expect(result.current.transaction.phase).toBe("mining"));
  mocks.wallet = { ...mocks.wallet, address: "0xd" };
  rerender();
  await act(async () => {
    receipt.resolve({ status: 1, blockNumber: 2 });
    expect(await pending).toBe(false);
  });
  expect(result.current.transaction.phase).toBe("idle");
  expect(mocks.refresh).not.toHaveBeenCalled();
});
it.each([null, { status: 0, blockNumber: 2 }])(
  "recibo inválido não confirma: %s",
  async (receipt) => {
    mocks.wait.mockResolvedValue(receipt);
    const { result } = renderHook(useTuring, { wrapper: TuringProvider });
    await act(async () => {
      expect(await result.current.execute("vote", "alice", "1")).toBe(false);
    });
    expect(result.current.transaction.phase).toBe("error");
    expect(mocks.success).not.toHaveBeenCalled();
  },
);
it("recusa da carteira libera a trava", async () => {
  mocks.send.mockRejectedValueOnce({ code: 4001 });
  const { result } = renderHook(useTuring, { wrapper: TuringProvider });
  await act(async () => {
    expect(await result.current.execute("vote", "alice", "1")).toBe(false);
  });
  expect(result.current.busy).toBe(false);
  await act(async () => {
    expect(await result.current.execute("vote", "alice", "1")).toBe(true);
  });
});
it("descarta envio se a sessão muda durante getSigner", async () => {
  const signer = deferred<any>();
  mocks.wallet.provider.getSigner.mockReturnValue(signer.promise);
  const { result, rerender } = renderHook(useTuring, {
    wrapper: TuringProvider,
  });
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.execute("vote", "alice", "1");
  });
  await waitFor(() =>
    expect(mocks.wallet.provider.getSigner).toHaveBeenCalled(),
  );
  expect(result.current.transaction.phase).toBe("signing");
  mocks.wallet = { ...mocks.wallet, chainId: 2 };
  rerender();
  await act(async () => {
    signer.resolve({});
    expect(await pending).toBe(false);
  });
  expect(mocks.send).not.toHaveBeenCalled();
});
it("falha no envio não atualiza o contrato", async () => {
  mocks.send.mockRejectedValueOnce(new Error("RPC indisponível"));
  const { result } = renderHook(useTuring, { wrapper: TuringProvider });
  await act(async () => {
    expect(await result.current.execute("vote", "alice", "1")).toBe(false);
  });
  expect(result.current.transaction.phase).toBe("error");
  expect(mocks.refresh).not.toHaveBeenCalled();
  expect(result.current.busy).toBe(false);
});
