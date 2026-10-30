import { WebSocketProvider, type Provider } from "ethers";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  config,
  configurationError,
  explainError,
  type Action,
  type Snapshot,
} from "~/lib/turing";
import { synchronizeTuring } from "~/lib/turing-sync";
export function useTuringSnapshot(reader: Provider | null) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [realtime, setRealtime] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState("");
  const refreshRef = useRef<(block?: number, action?: Action) => Promise<void>>(
    async () => {},
  );
  useEffect(() => {
    // Cada reader tem seu próprio sincronizador; a limpeza desativa callbacks antigos.
    setSubscriptionError("");
    setSnapshot(null);
    setError("");
    setLoading(!!reader && !configurationError);
    setRefreshing(false);
    setRealtime(false);
    if (!reader || configurationError) return;
    const sync = synchronizeTuring(
      reader,
      config.address,
      config.chainId!,
      // HTTP/BrowserProvider não recebem assinaturas, para evitar polling interno do ethers.
      reader instanceof WebSocketProvider,
      {
        snapshot(next) {
          // Publica o estado composto: a atualização parcial preserva os demais campos.
          setSnapshot(next);
          setError("");
        },
        error(cause) {
          setError(explainError(cause));
        },
        refreshing(value) {
          setRefreshing(value);
          if (!value) setLoading(false);
        },
        connection(subscribed, cause) {
          // O sinal vem da resposta eth_subscribe, não do evento open do socket.
          setRealtime(subscribed);
          if (cause) setSubscriptionError(explainError(cause));
          else if (subscribed) setSubscriptionError("");
        },
      },
    );
    refreshRef.current = sync.refresh;
    return () => {
      sync.stop();
      refreshRef.current = async () => {};
    };
  }, [reader]);
  const refresh = useCallback(
    (block?: number, action?: Action) => refreshRef.current(block, action),
    [],
  );
  return {
    snapshot,
    loading,
    refreshing,
    error,
    realtime,
    subscriptionError,
    refresh,
  };
}
