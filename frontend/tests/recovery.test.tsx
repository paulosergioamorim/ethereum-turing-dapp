import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useConnectionRecovery } from "~/hooks/useConnectionRecovery";
it("usa refresh atual sem reinstalar listeners e limpa ao desmontar", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const first = vi.fn(async () => {}),
    next = vi.fn(async () => {});
  const { rerender, unmount } = renderHook(
    ({ refresh }) => useConnectionRecovery(refresh),
    { initialProps: { refresh: first } },
  );
  const count = add.mock.calls.filter(([name]) => name === "online").length;
  rerender({ refresh: next });
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  expect(first).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledTimes(2);
  expect(add.mock.calls.filter(([name]) => name === "online")).toHaveLength(
    count,
  );
  unmount();
  window.dispatchEvent(new Event("online"));
  expect(next).toHaveBeenCalledTimes(2);
  expect(remove.mock.calls.some(([name]) => name === "online")).toBe(true);
  add.mockRestore();
  remove.mockRestore();
});
