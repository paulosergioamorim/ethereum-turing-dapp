import { isAddress, ZeroAddress } from "ethers";
import {
  parseQuantity,
  sameAddress,
  type Action,
  type Snapshot,
} from "./turing";

/** Validação local; as permissões efetivas continuam no contrato. */
export function validateTuringAction({
  action,
  name,
  amount,
  readyToWrite,
  hasProvider,
  isAdmin,
  username,
  snapshot,
  address,
}: {
  action: Action;
  name?: string;
  amount?: string;
  readyToWrite: boolean;
  hasProvider: boolean;
  isAdmin: boolean;
  username: string;
  snapshot: Snapshot | null;
  address: string;
}) {
  if (!readyToWrite || !hasProvider)
    throw new Error(
      "Conecte sua carteira na rede configurada e aguarde a leitura do contrato.",
    );
  if (action !== "vote" && !isAdmin)
    throw new Error("Esta ação é exclusiva dos superusuários.");
  if (action === "vote" && !username)
    throw new Error(
      "Esta carteira precisa estar registrada para votar, inclusive se for a proprietária.",
    );
  if (action === "vote" && !snapshot!.votingEnabled)
    throw new Error(
      "A votação está encerrada. Aguarde a reabertura por um superusuário.",
    );
  let quantity: bigint | undefined;
  if (action === "vote" || action === "issueToken") {
    const student = snapshot!.students.find((s) => s.name === name);
    if (!student) throw new Error("Selecione um codinome de aluno válido.");
    if (action === "vote" && sameAddress(address, student.address))
      throw new Error("Não é permitido votar em si mesmo.");
    quantity = parseQuantity(amount ?? "", action, snapshot!.decimals);
  }
  if (action === "updateUser") {
    if (!snapshot!.students.some((s) => s.name === name))
      throw new Error("Selecione um codinome de aluno válido.");
    const next = (amount ?? "").trim();
    if (!isAddress(next) || next === ZeroAddress)
      throw new Error("Informe um endereço Ethereum válido.");
    const taken =
      sameAddress(next, snapshot!.teacher) ||
      snapshot!.students.some((s) => sameAddress(s.address, next));
    if (taken) throw new Error("Este endereço já pertence a outro usuário.");
  }
  return quantity;
}
