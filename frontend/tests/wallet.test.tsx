import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useEthereumWallet } from "~/hooks/useEthereumWallet";
const alice = "0x0000000000000000000000000000000000000001",
  bob = "0x0000000000000000000000000000000000000002";
vi.mock("~/lib/turing", async (original) => ({
  ...(await original<object>()),
  config: { chainId: 1 },
}));
let events: Record<string, () => void>, accounts: string[], chain: string;
beforeEach(() => {
  localStorage.clear();
  events = {};
  accounts = [alice, bob];
  chain = "0x1";
  window.ethereum = {
    request: vi.fn(async ({ method }) =>
      method === "eth_accounts"
        ? accounts
        : method === "eth_chainId"
          ? chain
          : undefined,
    ),
    on: vi.fn((name, callback) => {
      events[name] = callback;
    }),
    removeListener: vi.fn(),
  };
});
it("restaura conta autorizada, troca rede, limpa listeners e desconecta", async () => {
  localStorage.setItem("turing:selected-account", bob);
  const { result, unmount } = renderHook(useEthereumWallet);
  await waitFor(() => expect(result.current.address).toBe(bob));
  act(() => result.current.selectAccount(alice));
  expect(result.current.address).toBe(alice);
  act(() => result.current.selectAccount("invalida"));
  expect(result.current.address).toBe(alice);
  expect(result.current.error).toContain("não está autorizada");
  chain = "0x2";
  act(() => events.chainChanged());
  await waitFor(() => expect(result.current.chainId).toBe(2));
  act(() => events.disconnect());
  expect(result.current.address).toBe("");
  expect(localStorage.getItem("turing:selected-account")).toBeNull();
  unmount();
  expect(window.ethereum!.removeListener).toHaveBeenCalledTimes(3);
});
it("descarta consulta anterior após nova mudança de contas", async () => {
  const { result } = renderHook(useEthereumWallet);
  await waitFor(() => expect(result.current.address).toBe(alice));
  let resolve!: (accounts: string[]) => void;
  vi.mocked(window.ethereum!.request).mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  act(() => events.accountsChanged());
  accounts = [bob];
  act(() => events.accountsChanged());
  await waitFor(() => expect(result.current.address).toBe(bob));
  await act(async () => resolve([alice]));
  expect(result.current.address).toBe(bob);
});
it("pede permissão e rede pelos comandos existentes", async () => {
  const { result } = renderHook(useEthereumWallet);
  await waitFor(() => expect(result.current.address).toBe(alice));
  await act(async () => {
    await result.current.reconnect();
    await result.current.switchNetwork();
  });
  expect(window.ethereum!.request).toHaveBeenCalledWith({
    method: "wallet_requestPermissions",
    params: [{ eth_accounts: {} }],
  });
  expect(window.ethereum!.request).toHaveBeenCalledWith({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: "0x1" }],
  });
});
