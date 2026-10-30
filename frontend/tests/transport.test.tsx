import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRpcTransport } from "~/hooks/useRpcTransport";
const mocks = vi.hoisted(() => ({
  destroy: vi.fn(),
  sockets: [] as EventTarget[],
}));
vi.mock("~/lib/turing", () => ({
  config: { wsRpcUrl: "ws://local", rpcUrl: "" },
  configurationError: "",
}));
vi.mock("ethers", () => ({
  WebSocketProvider: class {
    destroy = mocks.destroy;
  },
  JsonRpcProvider: class {
    destroy = mocks.destroy;
  },
}));
beforeEach(() => {
  mocks.sockets = [];
  vi.useFakeTimers();
  vi.stubGlobal(
    "WebSocket",
    class extends EventTarget {
      constructor() {
        super();
        mocks.sockets.push(this);
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("interrupção reúne error e close, reconecta e destrói o provider antigo", () => {
  const { result, unmount } = renderHook(useRpcTransport);
  act(() => {
    mocks.sockets[0].dispatchEvent(new Event("error"));
    mocks.sockets[0].dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(300);
  });
  expect(result.current.connectionError).toContain("interrompida");
  act(() => result.current.reconnect());
  expect(mocks.sockets).toHaveLength(2);
  expect(mocks.destroy).toHaveBeenCalledTimes(1);
  expect(result.current.connectionError).toBe("");
  unmount();
  expect(mocks.destroy).toHaveBeenCalledTimes(2);
});
it("fechar durante navegação não apresenta falha", () => {
  const { result } = renderHook(useRpcTransport);
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
    mocks.sockets[0].dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(300);
  });
  expect(result.current.connectionError).toBe("");
});
