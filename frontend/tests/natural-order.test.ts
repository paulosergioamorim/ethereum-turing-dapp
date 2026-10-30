import { expect, it } from "vitest";
import { sortByName } from "~/lib/natural-order";
it("ordena nomes naturalmente sem alterar a origem ou valores das contas", () => {
  const items = [
    { name: "aluno10", value: "0xa" },
    { name: "Aluno2", value: "0xb" },
    { name: "aluno1", value: "0xc" },
  ];
  expect(sortByName(items).map((item) => item.value)).toEqual([
    "0xc",
    "0xb",
    "0xa",
  ]);
  expect(items.map((item) => item.value)).toEqual(["0xa", "0xb", "0xc"]);
});
