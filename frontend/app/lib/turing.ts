/** Configuração pública, ABI, leitura consistente do contrato e regras de apresentação. */
import {
  Contract,
  Interface,
  ZeroAddress,
  getAddress,
  isAddress,
  isError,
  type Provider,
} from "ethers";

// ABI mínima: getters, ações, eventos e erros consumidos pelo frontend.
// Deve corresponder à versão implantada, especialmente às assinaturas dos eventos.
export const TURING_ABI = [
  "function owner() view returns (address)",
  "function teacher() view returns (string)",
  "function voting() view returns (bool)",
  "function users(string) view returns (address)",
  "function validUsernames() view returns (string[])",
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function vote(string username, uint256 turings)",
  "function issueToken(string username, uint256 turings)",
  "function updateUser(string username, address addr)",
  "function votingOn()",
  "function votingOff()",
  "event VotingChanged()",
  "event VoteCast()",
  "error Forbidden()",
  "error Unauthorized(string detail)",
  "error InvalidTuringQuantity()",
  "error VotingHasClosed()",
  "error DuplicatedVote()",
  "error AddressAlreadyTaken()",
  "error SelfVote()",
  "error VoteForTeacher()",
] as const;

// Variáveis VITE_* são embutidas no bundle e públicas. Não são configuração de segredos.
const environment = import.meta.env ?? {};
const rawAddress = environment.VITE_TURING_ADDRESS?.trim() ?? "";
const rawChainId = environment.VITE_CHAIN_ID?.trim() ?? "";
const rpcUrl = environment.VITE_RPC_URL?.trim() ?? "";
// WS explícito tem prioridade; VITE_RPC_URL também pode ser um endpoint ws(s).
const wsRpcUrl =
  environment.VITE_WS_RPC_URL?.trim() ||
  (/^wss?:\/\//i.test(rpcUrl) ? rpcUrl : "");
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
  rpcUrl,
  wsRpcUrl,
};
export const configurationError =
  !config.address || !config.chainId
    ? "Configure VITE_TURING_ADDRESS e VITE_CHAIN_ID em frontend/.env para acessar o contrato."
    : wsRpcUrl && !/^wss?:\/\//i.test(wsRpcUrl)
      ? "Configure VITE_WS_RPC_URL com um endereço ws:// ou wss://."
      : "";

/** Codinome, endereço atual e saldo em unidades do token (10^-decimals Turing); não é saldo de ETH para gás. */
export type Student = { name: string; address: string; balance: bigint };
/** Estado compartilhado, iniciado por leitura completa e atualizado por leituras parciais. */
export type Snapshot = {
  /** Alunos ordenados por saldo; exclui a professora e cadastros com endereço zero. */
  students: Student[];
  owner: string;
  /** Codinome da professora, retornado pelo getter teacher() do contrato. */
  teacherName: string;
  /** Endereço da professora, resolvido por users(teacherName). */
  teacher: string;
  votingEnabled: boolean;
  /** Casas decimais do token, lidas de decimals() no contrato. */
  decimals: number;
  /** Bloco mais recente aplicado; campos não afetados conservam seus valores anteriores. */
  block: number;
  /** Horário local em que a leitura terminou; não é o timestamp do bloco. */
  updatedAt: Date;
};
export type Action =
  "vote" | "issueToken" | "updateUser" | "votingOn" | "votingOff";

/** Compara identidade ignorando checksum/capitalização; duas strings vazias não identificam conta. */
export function sameAddress(a: string, b: string) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
/** Abreviação somente visual; RPCs e assinaturas sempre recebem o endereço completo. */
export function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
/** Limite de unidades por voto, regra do contrato (1 a 20 unidades), independente de decimals. */
export const MAX_VOTE_UNITS = 20n;
/** Texto decimal com ponto (ex.: "1.5") para unidades do contrato, sem perder precisão. */
export function unitsToText(value: bigint, decimals: number) {
  if (decimals === 0) return value.toString();
  const scale = 10n ** BigInt(decimals);
  return `${value / scale}.${(value % scale).toString().padStart(decimals, "0")}`;
}
/** Formata unidades com os decimais lidos do contrato, sem perder precisão bigint. */
export function formatTurings(value: bigint, decimals: number) {
  const scale = 10n ** BigInt(decimals);
  const integer = new Intl.NumberFormat("pt-BR").format(value / scale);
  return decimals === 0
    ? integer
    : `${integer},${(value % scale).toString().padStart(decimals, "0")}`;
}

export function sortRanking(students: Student[]) {
  // Preserva o array recebido e a precisão bigint; empates têm ordem natural nome2 < nome10.
  return [...students].sort((a, b) =>
    a.balance === b.balance
      ? a.name.localeCompare(b.name, "pt-BR", { numeric: true })
      : a.balance > b.balance
        ? -1
        : 1,
  );
}

/**
 * Converte o texto do campo (ex.: "1,5" ou "0.1") em unidades uint256, conforme os
 * decimais lidos do contrato, sem parseFloat, Number ou parseEther.
 */
export function parseQuantity(
  value: string,
  action: "vote" | "issueToken",
  decimals: number,
) {
  const match = new RegExp(
    `^(\\d+)(?:[.,](\\d{1,${Math.max(decimals, 1)}}))?$`,
  ).exec(value);
  if (!match || (decimals === 0 && match[2] !== undefined))
    throw new Error(
      decimals === 0
        ? "Informe uma quantidade inteira e positiva de Turings."
        : `Informe uma quantidade positiva de Turings com no máximo ${decimals} casa(s) decimal(is).`,
    );
  const quantity =
    BigInt(match[1]) * 10n ** BigInt(decimals) +
    BigInt((match[2] ?? "").padEnd(decimals, "0") || "0");
  if (quantity < 1n) throw new Error("A quantidade deve ser maior que zero.");
  if (action === "vote" && quantity > MAX_VOTE_UNITS)
    throw new Error(
      `Cada voto pode distribuir de ${formatTurings(1n, decimals)} a ${formatTurings(MAX_VOTE_UNITS, decimals)} Turings.`,
    );
  if (quantity >= 2n ** 256n)
    throw new Error("A quantidade ultrapassa o limite do contrato.");
  return quantity;
}

/** Consulta a lista completa em uma chamada; um array vazio também é um resultado válido. */
async function readValidUsernames(
  contract: Contract,
  blockTag: number,
): Promise<string[]> {
  const usernames = (await contract.validUsernames({ blockTag })) as string[];
  return [...new Set(usernames)];
}

/**
 * Carga completa: cadastro, saldos via balanceOf e estado atual via voting().
 * minimumBlock é o piso informado pelo evento/recibo, evitando retornar antes dele.
 * As consultas usam um mesmo blockTag para não misturar estados de blocos diferentes.
 */
export async function readSnapshot(
  provider: Provider,
  address: string,
  chainId: number,
  minimumBlock = 0,
): Promise<Snapshot> {
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(chainId))
    throw new Error(
      `Selecione a rede de ID ${chainId} para consultar este contrato.`,
    );
  const block = Math.max(await provider.getBlockNumber(), minimumBlock);
  if ((await provider.getCode(address, block)) === "0x")
    throw new Error(
      "Não há contrato neste endereço e rede. Confira a configuração e o deploy.",
    );
  const contract = new Contract(address, TURING_ABI, provider);
  // Uma carga completa usa o mesmo bloco para todos os getters e saldos.
  const overrides = { blockTag: block };
  const [owner, teacherName, decimals, usernames, votingEnabled] =
    await Promise.all([
      contract.owner(overrides) as Promise<string>,
      contract.teacher(overrides) as Promise<string>,
      contract.decimals(overrides) as Promise<bigint>,
      readValidUsernames(contract, block),
      contract.voting(overrides) as Promise<boolean>,
    ]);
  if (decimals > 18n)
    throw new Error("O contrato configurado informa decimals inválido.");
  // Os codinomes são descobertos na cadeia; users fornece seus endereços atuais.
  // A professora mantém suas permissões, mas não participa dos seletores nem do ranking.
  const [teacher, accounts] = await Promise.all([
    contract.users(teacherName, overrides) as Promise<string>,
    Promise.all(
      usernames
        .filter((name) => name !== teacherName)
        .map(async (name) => ({
          name,
          address: (await contract.users(name, overrides)) as string,
        })),
    ),
  ]);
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
    teacherName,
    teacher,
    decimals: Number(decimals),
    students: sortRanking(students),
    votingEnabled,
    block,
    updatedAt: new Date(),
  };
}

const errorMessages: Record<string, string> = {
  Forbidden: "Esta ação é exclusiva do proprietário e da professora.",
  Unauthorized: "A carteira ou o codinome não está registrado no contrato.",
  InvalidTuringQuantity:
    "Quantidade de Turings fora do intervalo permitido para um voto.",
  VotingHasClosed:
    "A votação está encerrada. Aguarde a reabertura por um superusuário.",
  DuplicatedVote: "Você já votou neste aluno. Escolha outro codinome.",
  AddressAlreadyTaken:
    "Este endereço é inválido ou já pertence a outro usuário.",
  SelfVote: "Não é permitido votar em si mesmo.",
  VoteForTeacher: "Não é permitido votar na professora.",
};

/** Traduz recusas da carteira e custom errors Solidity para os avisos e toasts. */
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
        // Outro contrato/ABI pode produzir dados que não conseguimos decodificar.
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
