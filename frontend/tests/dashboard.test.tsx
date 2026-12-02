import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { Ranking } from "~/components/ranking";
import { TuringForm } from "~/components/turing-form";
const state = vi.hoisted(() => ({
  value: {} as any,
  address: "0xb",
  execute: vi.fn(),
}));
vi.mock("~/components/TuringContext", () => ({ useTuring: () => state.value }));
vi.mock("~/components/EthereumContext", () => ({
  useEthereum: () => ({ address: state.address, hasWallet: true }),
}));
vi.mock("~/components/ui/select", () => ({
  Select: ({ value, items, onValueChange, disabled }: any) => (
    <select
      aria-label="Aluno"
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="" />
      {items.map((item: any) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </select>
  ),
  SelectContent: () => null,
  SelectGroup: () => null,
  SelectItem: () => null,
  SelectLabel: () => null,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));
beforeEach(() => {
  state.address = "0xb";
  state.execute.mockResolvedValue(false);
  state.value = {
    readyToWrite: true,
    isRegistered: true,
    isAdmin: true,
    busy: false,
    execute: state.execute,
    error: "",
    loading: false,
    refreshing: false,
    realtime: false,
    refresh: vi.fn(),
    snapshot: {
      students: [
        { name: "alice", address: "0xa", balance: 2n },
        { name: "bob", address: "0xb", balance: 2n },
        { name: "carol", address: "0xc", balance: 1n },
      ],
      votingEnabled: true,
      decimals: 1,
      block: 1,
      updatedAt: new Date(),
    },
  };
});
it("preserva seleção após erro e limpa só após sucesso", async () => {
  const { container } = render(<TuringForm mode="vote" />);
  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "alice" },
  });
  await act(async () => fireEvent.submit(container.querySelector("form")!));
  expect(screen.getByLabelText<HTMLSelectElement>("Aluno").value).toBe("alice");
  state.execute.mockResolvedValue(true);
  await act(async () => fireEvent.submit(container.querySelector("form")!));
  expect(screen.getByLabelText<HTMLSelectElement>("Aluno").value).toBe("");
});
it("invalida seleção ao mudar para a própria conta", () => {
  const { rerender } = render(<TuringForm mode="vote" />);
  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "alice" },
  });
  state.address = "0xa";
  rerender(<TuringForm mode="vote" />);
  expect(screen.getByLabelText<HTMLSelectElement>("Aluno").value).toBe("");
});
it("não limpa campos quando operação de outra sessão termina", async () => {
  let resolve!: (value: boolean) => void;
  state.execute.mockReturnValue(new Promise((r) => (resolve = r)));
  const { container, rerender } = render(<TuringForm mode="vote" />);
  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "alice" },
  });
  fireEvent.submit(container.querySelector("form")!);
  state.address = "0xc";
  rerender(<TuringForm mode="vote" />);
  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "bob" },
  });
  await act(async () => resolve(false));
  expect(screen.getByLabelText<HTMLSelectElement>("Aluno").value).toBe("bob");
});
it("mantém posição antes da busca e último snapshot durante erro", () => {
  const { rerender } = render(<Ranking />);
  expect(screen.getAllByText("01")).toHaveLength(2);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "carol" } });
  expect(screen.getByText("03")).toBeTruthy();
  expect(screen.queryByText("alice")).toBeNull();
  state.value = { ...state.value, error: "RPC indisponível" };
  rerender(<Ranking />);
  expect(screen.getByText("carol")).toBeTruthy();
  expect(screen.getByText("Exibindo a última leitura válida")).toBeTruthy();
});
it("preserva quantidade de emissão após erro e restaura após sucesso", async () => {
  const { container } = render(<TuringForm mode="issueToken" />);
  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "alice" },
  });
  const amount = screen.getByRole<HTMLInputElement>("textbox");
  fireEvent.change(amount, { target: { value: "100" } });
  await act(async () => fireEvent.submit(container.querySelector("form")!));
  expect(state.execute).toHaveBeenCalledWith("issueToken", "alice", "100");
  expect(amount.value).toBe("100");
  state.execute.mockResolvedValue(true);
  await act(async () => fireEvent.submit(container.querySelector("form")!));
  expect(amount.value).toBe("1");
});
it.each(["vote", "issueToken"] as const)(
  "ordena alunos pelo nome em %s sem alterar o ranking",
  (mode) => {
    const students = [
      { name: "aluno10", address: "0xa", balance: 10n },
      { name: "aluno2", address: "0xc", balance: 5n },
      { name: "aluno1", address: "0xd", balance: 1n },
    ];
    state.value.snapshot.students = students;
    render(<TuringForm mode={mode} />);
    expect(
      Array.from(screen.getByLabelText<HTMLSelectElement>("Aluno").options).map(
        (option) => option.value,
      ),
    ).toEqual(["", "aluno1", "aluno2", "aluno10"]);
    expect(state.value.snapshot.students).toBe(students);
    expect(students[0].name).toBe("aluno10");
  },
);
