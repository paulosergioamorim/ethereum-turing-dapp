/** Assinaturas de logs e fila de leituras. Não depende de React nem usa polling. */
import {
  type DebugEventJsonRpcApiProvider,
  type EventFilter,
  type Log,
  type Provider,
} from "ethers";
import { readSnapshot, sameAddress, type Snapshot } from "./turing";

type Observer = {
  /** Entrega uma leitura completa; o consumidor decide como armazená-la na UI. */
  snapshot: (snapshot: Snapshot) => void;
  /** Erro de consulta: não elimina a última leitura que já foi publicada. */
  error: (cause: unknown) => void;
  refreshing: (refreshing: boolean) => void;
  /** Confirmação da assinatura RPC, distinta de apenas abrir o socket. */
  connection: (subscribed: boolean, cause?: unknown) => void;
};

/**
 * Inicia uma leitura e, quando subscribe=true, observa logs do contrato por WS.
 * Cada log solicita uma nova leitura, em vez de somar valores localmente.
 * Retorna refresh para chamadas explícitas e stop para a limpeza do efeito React.
 */
export function synchronizeTuring(
  provider: Provider,
  address: string,
  chainId: number,
  subscribe: boolean,
  observer: Observer,
) {
  const filter: EventFilter = { address };
  // IDs das requisições JSON-RPC eth_subscribe, não os IDs das assinaturas retornadas.
  const subscriptionRequests = new Set<number>();
  let active = true; // false torna inofensivas respostas que chegam após stop().
  let pending = false; // Há pelo menos uma atualização solicitada ainda não atendida.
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
  const onDebug = (event: DebugEventJsonRpcApiProvider) => {
    if (!active) return;
    if (event.action === "sendRpcPayload") {
      const payloads = Array.isArray(event.payload)
        ? event.payload
        : [event.payload];
      for (const payload of payloads) {
        if (payload.method !== "eth_subscribe" || !Array.isArray(payload.params))
          continue;
        const [kind, eventFilter] = payload.params;
        // O ethers pode normalizar um único endereço para um array no filtro RPC.
        const addresses = Array.isArray(eventFilter?.address)
          ? eventFilter.address as unknown[]
          : [eventFilter?.address];
        if (kind === "logs" && addresses.some((candidate) =>
          typeof candidate === "string" && sameAddress(candidate, address),
        )) {
          subscriptionRequests.add(payload.id);
        }
      }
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
            new Error("O nó não retornou um identificador válido para a assinatura de eventos."),
          );
        }
      }
    } else if (event.action === "receiveRpcError" && subscriptionRequests.size > 0) {
      subscriptionRequests.clear();
      reportConnection(false, event.error);
    }
  };

  const onProviderError = (cause: unknown) => reportConnection(false, cause);

  function refresh(block = 0): Promise<void> {
    if (!active) return Promise.resolve();
    minimumBlock = Math.max(minimumBlock, block);
    pending = true;
    // Novos eventos durante uma leitura marcam pending e elevam minimumBlock.
    // O while fará outra leitura; não abre uma consulta concorrente para cada log.
    if (running) return running;
    running = (async () => {
      observer.refreshing(true);
      // Cede uma microtarefa para reunir pedidos já pendentes antes de consultar o RPC.
      await Promise.resolve();
      try {
        while (active && pending) {
          pending = false;
          try {
            const snapshot = await readSnapshot(
              provider,
              address,
              chainId,
              minimumBlock,
            );
            // Este callback é a saída da sincronização para o estado React no provider.
            if (active) observer.snapshot(snapshot);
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

  // Entrada da reatividade: log recebido por WS -> refresh -> novo snapshot.
  // O bloco recebido impede que uma consulta rápida devolva um estado anterior ao evento.
  const onEvent = (log: Log) => {
    if (!active) return;
    void refresh(log.blockNumber);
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
        subscriptionTimer = setTimeout(() => reportConnection(
          false,
          new Error("O nó não confirmou a assinatura de eventos. Tente novamente para reconectar."),
        ), 10_000);
        // Um filtro por endereço captura inclusive bônus/Transfer, sem depender dos
        // argumentos decodificados de cada evento para decidir se deve atualizar.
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
    refresh: (minimumBlock?: number) => refresh(minimumBlock),
    stop() {
      // Cancelamento cooperativo: RPCs em voo podem terminar, mas não publicam na UI.
      active = false;
      pending = false;
      clearTimeout(subscriptionTimer);
      subscriptionRequests.clear();
      if (subscribe) void unsubscribe();
    },
  };
}
