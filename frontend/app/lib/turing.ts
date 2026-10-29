import {
  Contract,
  Interface,
  ZeroAddress,
  getAddress,
  isAddress,
  isError,
  type Provider,
} from "ethers";

// The public mapping is not enumerable. Keep this list aligned with setUser in Turing.sol.
export const STUDENT_NAMES = Array.from(
  { length: 19 },
  (_, i) => `nome${i + 1}`,
);
export const TEACHER_NAME = "roberta";
export const POLL_INTERVAL = 15_000;
export const TURING_ABI = [
  "function owner() view returns (address)",
  "function users(string) view returns (address)",
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function vote(string username, uint256 turings)",
  "function issueToken(string username, uint256 turings)",
  "function votingOn()",
  "function votingOff()",
  "error Forbidden()",
  "error Unauthorized(string detail)",
  "error InvalidTuringQuantity()",
  "error VotingHasClosed()",
  "error DuplicatedVote()",
  "error SelfVote()",
] as const;

const environment = import.meta.env ?? {};
const rawAddress = environment.VITE_TURING_ADDRESS?.trim() ?? "";
const rawChainId = environment.VITE_CHAIN_ID?.trim() ?? "";
export const config = {
  address:
    isAddress(rawAddress) && rawAddress !== ZeroAddress
      ? getAddress(rawAddress)
      : "",
  chainId:
    /^\d+$/.test(rawChainId) &&
      Number.isSafeInteger(Number(rawChainId)) &&
      Number(rawChainId) > 0
      ? Number(rawChainId)
      : null,
  rpcUrl: environment.VITE_RPC_URL?.trim() || "",
};
export const configurationError =
  !config.address || !config.chainId
    ? "Configure VITE_TURING_ADDRESS e VITE_CHAIN_ID em frontend/.env para acessar o contrato."
    : "";

export type Student = { name: string; address: string; balance: bigint };
export type Snapshot = {
  students: Student[];
  owner: string;
  teacher: string;
  block: number;
  updatedAt: Date;
};
export type Action = "vote" | "issueToken" | "votingOn" | "votingOff";

export function sameAddress(a: string, b: string) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
export function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
export function formatTurings(value: bigint) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function sortRanking(students: Student[]) {
  return [...students].sort((a, b) =>
    a.balance === b.balance
      ? a.name.localeCompare(b.name, "pt-BR", { numeric: true })
      : a.balance > b.balance
        ? -1
        : 1,
  );
}

export function parseQuantity(value: string, action: "vote" | "issueToken") {
  if (!/^\d+$/.test(value))
    throw new Error("Informe uma quantidade inteira e positiva de Turings.");
  const quantity = BigInt(value);
  if (quantity < 1n) throw new Error("A quantidade deve ser maior que zero.");
  if (action === "vote" && quantity > 2n)
    throw new Error("Cada voto pode distribuir no máximo 2 Turings.");
  if (quantity >= 2n ** 256n)
    throw new Error("A quantidade ultrapassa o limite do contrato.");
  return quantity;
}

// Pin all calls to one block so a poll cannot mix balances from different blocks.
export async function readSnapshot(
  provider: Provider,
  address: string,
  chainId: number,
): Promise<Snapshot> {
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(chainId))
    throw new Error(
      `Selecione a rede de ID ${chainId} para consultar este contrato.`,
    );
  const block = await provider.getBlockNumber();
  if ((await provider.getCode(address, block)) === "0x")
    throw new Error(
      "Não há contrato neste endereço e rede. Confira a configuração e o deploy.",
    );
  const contract = new Contract(address, TURING_ABI, provider);
  const overrides = { blockTag: block };
  const [owner, teacher, decimals, accounts] = await Promise.all([
    contract.owner(overrides) as Promise<string>,
    contract.users(TEACHER_NAME, overrides) as Promise<string>,
    contract.decimals(overrides) as Promise<bigint>,
    Promise.all(
      STUDENT_NAMES.map(async (name) => ({
        name,
        address: (await contract.users(name, overrides)) as string,
      })),
    ),
  ]);
  if (decimals !== 0n)
    throw new Error(
      "O contrato configurado não utiliza Turings inteiros (decimals = 0).",
    );
  const students = await Promise.all(
    accounts
      .filter(
        (a) => a.address !== ZeroAddress && !sameAddress(a.address, teacher),
      )
      .map(async (student) => ({
        ...student,
        balance: (await contract.balanceOf(
          student.address,
          overrides,
        )) as bigint,
      })),
  );
  return {
    owner,
    teacher,
    students: sortRanking(students),
    block,
    updatedAt: new Date(),
  };
}

const errorMessages: Record<string, string> = {
  Forbidden: "Esta ação é exclusiva do proprietário e da professora.",
  Unauthorized: "A carteira ou o codinome não está registrado no contrato.",
  InvalidTuringQuantity: "Cada voto pode distribuir no máximo 2 Turings.",
  VotingHasClosed:
    "A votação está encerrada. Aguarde a reabertura por um superusuário.",
  DuplicatedVote: "Você já votou neste aluno. Escolha outro codinome.",
  SelfVote: "Não é permitido votar em si mesmo.",
};

export function explainError(error: unknown): string {
  if (
    isError(error, "ACTION_REJECTED") ||
    (error as { code?: number })?.code === 4001
  )
    return "Solicitação recusada na carteira. Nenhuma transação foi confirmada.";
  if ((error as { code?: number })?.code === 4902)
    return `Adicione a rede de ID ${config.chainId} à sua carteira e tente novamente.`;
  if (isError(error, "INSUFFICIENT_FUNDS"))
    return "Saldo insuficiente na moeda da rede para pagar o gás.";
  if (isError(error, "CALL_EXCEPTION")) {
    const name = error.revert?.name;
    if (name && errorMessages[name]) return errorMessages[name];
    if (error.data) {
      try {
        const decoded = new Interface(TURING_ABI).parseError(error.data);
        if (decoded && errorMessages[decoded.name])
          return errorMessages[decoded.name];
      } catch {
        /* The configured address might expose another ABI. */
      }
    }
    return "O contrato recusou a transação. Confira o cadastro, as regras e se a votação está aberta.";
  }
  if (isError(error, "NETWORK_ERROR") || isError(error, "SERVER_ERROR"))
    return "Não foi possível consultar a rede. Confira a conexão, a rede e o RPC e tente novamente.";
  return error instanceof Error
    ? error.message
    : "Não foi possível concluir a operação. Tente novamente.";
}
