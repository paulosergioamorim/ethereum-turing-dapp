const names = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});

/** Ordena opções sem modificar a lista original (por exemplo, o ranking por saldo). */
export function sortByName<T extends { name: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => names.compare(a.name, b.name));
}
