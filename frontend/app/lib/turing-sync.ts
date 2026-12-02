/** Assinaturas de logs e fila de leituras. Não depende de React nem usa polling. */
import {
  Contract,
  type EventFilter,
  type Log,
  type JsonRpcPayload,
  type JsonRpcResult,
  type JsonRpcError,
  type Provider,
} from "ethers";
import {
  readSnapshot,
  sameAddress,
  sortRanking,
  TURING_ABI,
  type Action,
  type Snapshot,
} from "./turing";

// O ethers não reexporta DebugEventJsonRpcApiProvider na API pública.
type RpcDebugEvent =
  | { action: "sendRpcPayload"; payload: JsonRpcPayload | JsonRpcPayload[] }
  | { action: "receiveRpcResult"; result: (JsonRpcResult | JsonRpcError)[] }
  | { action: "receiveRpcError"; error: Error };

type Update = "all" | "voting" | "balances";

type Observer = {
  /** Entrega o estado composto da carga inicial e das atualizações parciais. */
  snapshot: (snapshot: Snapshot) => void;
  /** Erro de consulta: não elimina a última leitura que já foi publicada. */
  error: (cause: unknown) => void;
  refreshing: (refreshing: boolean) => void;
  /** Confirmação da assinatura RPC, distinta de apenas abrir o socket. */
  connection: (subscribed: boolean, cause?: unknown) => void;
};

/**
 * Inicia uma leitura e, quando subscribe=true, observa logs do contrato por WS.
 * Eventos sem argumentos sinalizam qual parte consultar: voting() ou balanceOf().
 * A carga completa fica restrita à inicialização, reconexão e atualização manual.
 * Retorna refresh para chamadas explícitas e stop para a limpeza do efeito React.
 */
export function synchronizeTuring(
  provider: Provider,
  address: string,
  chainId: number,
  subscribe: boolean,
  observer: Observer,
) {
  const contract = new Contract(address, TURING_ABI, provider);
  // Assina apenas os sinais da aplicação, sem consumir eventos ERC-20 Transfer.
  const filter: EventFilter = {
    address,
    topics: [
      [
        contract.interface.getEvent("VotingChanged")!.topicHash,
        contract.interface.getEvent("VoteCast")!.topicHash,
      ],
    ],
  };
  let current: Snapshot | null = null;
  // Atribuímos valores absolutos. Vários logs/recibos do mesmo bloco não somam saldos.
  let votingBlock = -1;
  let balancesBlock = -1;
  // IDs das requisições JSON-RPC eth_subscribe, não os IDs das assinaturas retornadas.
  const subscriptionRequests = new Set<number>();
  let active = true; // false torna inofensivas respostas que chegam após stop().
  const pending = new Set<Update>(); // Partes que precisam de atualização.
  let minimumBlock = 0; // Maior bloco de evento/recibo que a próxima leitura deve incluir.
  let running: Promise<void> | null = null; // Compartilha a leitura já em execução.
  // Prazo único para o handshake da assinatura; não é um timer de atualização periódica.
  let subscriptionTimer: ReturnType<typeof setTimeout> | undefined;

  function reportConnection(connected: boolean, cause?: unknown) {
    if (!active) return;
    clearTimeout(subscriptionTimer);
    observer.connection(connected, cause);
  }

  // provider.on() termina antes da confirmação de eth_subscribe pelo nó.
  // O evento técnico "debug" do ethers permite correlacionar pedido e resposta;
  // não representa um evento Solidity e não imprime dados no console.
  function trackSubscriptionRequests(payloads: JsonRpcPayload[]) {
    for (const payload of payloads) {
      if (payload.method !== "eth_subscribe" || !Array.isArray(payload.params))
        continue;
      const [kind, eventFilter] = payload.params;
      // O ethers pode normalizar um único endereço para um array no filtro RPC.
      const addresses = Array.isArray(eventFilter?.address)
        ? (eventFilter.address as unknown[])
        : [eventFilter?.address];
      if (
        kind === "logs" &&
        addresses.some(
          (candidate) =>
            typeof candidate === "string" && sameAddress(candidate, address),
        )
      ) {
        subscriptionRequests.add(payload.id);
      }
    }
  }

  const onDebug = (event: RpcDebugEvent) => {
    if (!active) return;
    if (event.action === "sendRpcPayload") {
      const payloads = Array.isArray(event.payload)
        ? event.payload
        : [event.payload];
      trackSubscriptionRequests(payloads);
    } else if (event.action === "receiveRpcResult") {
      for (const response of event.result) {
        if (!subscriptionRequests.delete(response.id)) continue;
        if ("error" in response) {
          reportConnection(
            false,
            new Error(
              `O nó recusou a assinatura de eventos: ${response.error.message ?? response.error.code}.`,
            ),
          );
        } else if (typeof response.result === "string" && response.result) {
          reportConnection(true);
          // Recupera o estado que possa ter mudado enquanto a assinatura era instalada.
          void refresh();
        } else {
          reportConnection(
            false,
            new Error(
              "O nó não retornou um identificador válido para a assinatura de eventos.",
            ),
          );
        }
      }
    } else if (
      event.action === "receiveRpcError" &&
      subscriptionRequests.size > 0
    ) {
      subscriptionRequests.clear();
      reportConnection(false, event.error);
    }
  };

  const onProviderError = (cause: unknown) => reportConnection(false, cause);

  function request(update: Update, block = 0): Promise<void> {
    if (!active) return Promise.resolve();
    // Uma leitura no bloco já inclui todas as transações desse bloco.
    if (
      block > 0 &&
      current &&
      ((update === "voting" && votingBlock >= block) ||
        (update === "balances" && balancesBlock >= block))
    )
      return Promise.resolve();
    minimumBlock = Math.max(minimumBlock, block);
    pending.add(update);
    // Novos eventos durante uma leitura acrescentam suas partes a pending.
    // O while fará outra leitura; não abre uma consulta concorrente para cada log.
    if (running) return running;
    running = (async () => {
      observer.refreshing(true);
      // Cede uma microtarefa para reunir pedidos já pendentes antes de consultar o RPC.
      await Promise.resolve();
      try {
        while (active && pending.size > 0) {
          const updates = new Set(pending);
          pending.clear();
          try {
            if (!current || updates.has("all")) {
              current = await readSnapshot(
                provider,
                address,
                chainId,
                minimumBlock,
              );
              votingBlock = balancesBlock = current.block;
            } else {
              const blockTag = Math.max(
                await provider.getBlockNumber(),
                minimumBlock,
                current.block,
              );
              const readVoting =
                updates.has("voting") && votingBlock < blockTag;
              const readBalances =
                updates.has("balances") && balancesBlock < blockTag;
              if (!readVoting && !readBalances) continue;
              current = await readPartialSnapshot(
                contract,
                current,
                blockTag,
                readVoting,
                readBalances,
              );
              if (readVoting) votingBlock = blockTag;
              if (readBalances) balancesBlock = blockTag;
            }
            // React recebe um novo objeto, preservando cadastro e campos não afetados.
            if (active) observer.snapshot(current);
          } catch (cause) {
            if (active) observer.error(cause);
          }
        }
      } finally {
        running = null;
        if (active) observer.refreshing(false);
      }
    })();
    return running;
  }

  function refresh(block = 0, action?: Action): Promise<void> {
    // updateUser muda o endereço cadastrado; saldos parciais usariam a lista antiga.
    if (!action || action === "updateUser") return request("all", block);
    return request(
      action === "votingOn" || action === "votingOff" ? "voting" : "balances",
      block,
    );
  }

  // Os sinais não carregam dados: consultamos só o estado relacionado ao evento.
  const onEvent = (log: Log) => {
    if (!active) return;
    try {
      const event = contract.interface.parseLog(log);
      if (event?.name === "VotingChanged")
        void request("voting", log.blockNumber);
      else if (event?.name === "VoteCast") {
        void request("balances", log.blockNumber);
      }
    } catch (cause) {
      observer.error(cause);
    }
  };

  async function unsubscribe() {
    // Remove apenas os listeners desta instância, sem afetar outros consumidores.
    await Promise.allSettled([
      provider.off(filter, onEvent),
      provider.off("debug", onDebug),
      provider.off("error", onProviderError),
    ]);
  }

  async function start() {
    try {
      if (subscribe) {
        observer.connection(false);
        await provider.on("debug", onDebug);
        if (!active) return;
        await provider.on("error", onProviderError);
        if (!active) return;
        subscriptionTimer = setTimeout(
          () =>
            reportConnection(
              false,
              new Error(
                "O nó não confirmou a assinatura de eventos. Tente novamente para reconectar.",
              ),
            ),
          10_000,
        );
        // Filtro por endereço e tópicos: somente VotingChanged() e VoteCast().
        await provider.on(filter, onEvent);
      }
      // Leitura inicial também funciona quando subscribe=false (HTTP/carteira).
      if (active) await refresh();
    } catch (cause) {
      if (active) {
        if (subscribe) reportConnection(false, cause);
        else observer.error(cause);
        observer.refreshing(false);
      }
    } finally {
      // Se stop() ocorreu durante um await, limpa também listeners instalados depois dele.
      if (!active && subscribe) await unsubscribe();
    }
  }
  void start();

  return {
    refresh,
    stop() {
      // Cancelamento cooperativo: RPCs em voo podem terminar, mas não publicam na UI.
      active = false;
      pending.clear();
      clearTimeout(subscriptionTimer);
      subscriptionRequests.clear();
      if (subscribe) void unsubscribe();
    },
  };
}

async function readPartialSnapshot(
  contract: Contract,
  current: Snapshot,
  blockTag: number,
  readVoting: boolean,
  readBalances: boolean,
): Promise<Snapshot> {
  const [votingEnabled, students] = await Promise.all([
    readVoting
      ? (contract.voting({ blockTag }) as Promise<boolean>)
      : current.votingEnabled,
    readBalances
      ? Promise.all(
          current.students.map(async (student) => ({
            ...student,
            balance: (await contract.balanceOf(student.address, {
              blockTag,
            })) as bigint,
          })),
        )
      : current.students,
  ]);
  return {
    ...current,
    votingEnabled,
    students: readBalances ? sortRanking(students) : students,
    block: blockTag,
    updatedAt: new Date(),
  };
}
