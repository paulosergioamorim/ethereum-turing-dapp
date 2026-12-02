/** Coordena os hooks de transporte, leitura e transação. */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type PropsWithChildren,
} from "react";
import { useConnectionRecovery } from "~/hooks/useConnectionRecovery";
import { useRpcTransport } from "~/hooks/useRpcTransport";
import { useTuringSnapshot } from "~/hooks/useTuringSnapshot";
import {
  useTuringTransaction,
  type Transaction,
} from "~/hooks/useTuringTransaction";
import {
  config,
  configurationError,
  sameAddress,
  type Action,
  type Snapshot,
} from "~/lib/turing";
import { useEthereum } from "./EthereumContext";

type TuringState = {
  /** Última leitura válida; null significa que ainda não há dados do contrato. */
  snapshot: Snapshot | null;
  /** Carga inicial, distinta de refreshing, que também vale para leituras posteriores. */
  loading: boolean;
  refreshing: boolean;
  error: string;
  isAdmin: boolean;
  isRegistered: boolean;
  username: string;
  wrongNetwork: boolean;
  /** Pré-condições de conexão; execute ainda valida a autorização específica da ação. */
  readyToWrite: boolean;
  transaction: Transaction;
  busy: boolean;
  /** O nó confirmou eth_subscribe; abrir o WebSocket, sozinho, não ativa esta flag. */
  realtime: boolean;
  refresh: () => Promise<void>;
  execute: (
    action: Action,
    name?: string,
    /** Quantidade em Turings; em updateUser, o novo endereço. */
    quantity?: string,
  ) => Promise<boolean>;
};
const TuringContext = createContext<TuringState | null>(null);

export function useTuring() {
  const context = useContext(TuringContext);
  if (!context) throw new Error("TuringProvider ausente.");
  return context;
}

export function TuringProvider({ children }: PropsWithChildren) {
  const wallet = useEthereum();
  const wrongNetwork =
    wallet.chainId !== null && wallet.chainId !== config.chainId;
  const transport = useRpcTransport();
  const reading = useTuringSnapshot(
    transport.rpc ?? (wrongNetwork ? null : wallet.provider),
  );
  const { snapshot } = reading;
  // Registro e administração são conceitos distintos: owner pode administrar sem codinome.
  // Estes valores controlam a UI; os guards Solidity são a autorização efetiva.
  const username = useMemo(() => {
    if (!snapshot || !wallet.address) return "";
    if (sameAddress(wallet.address, snapshot.teacher))
      return snapshot.teacherName;
    return (
      snapshot.students.find((s) => sameAddress(s.address, wallet.address))
        ?.name ?? ""
    );
  }, [snapshot, wallet.address]);
  const isAdmin =
    !!snapshot &&
    (sameAddress(wallet.address, snapshot.owner) ||
      sameAddress(wallet.address, snapshot.teacher));
  const readyToWrite =
    !!wallet.address &&
    !!wallet.provider &&
    !!snapshot &&
    wallet.chainId === config.chainId &&
    !configurationError;
  const connectionError =
    transport.connectionError || reading.subscriptionError;
  const refresh = useCallback(async () => {
    if (connectionError) {
      transport.reconnect();
      return;
    }
    await reading.refresh();
  }, [connectionError, transport.reconnect, reading.refresh]);
  useConnectionRecovery(refresh);
  const transaction = useTuringTransaction({
    wallet,
    readyToWrite,
    isAdmin,
    username,
    snapshot,
    refresh: reading.refresh,
  });
  return (
    <TuringContext
      value={{
        snapshot,
        loading: !transport.connectionError && reading.loading,
        refreshing: !transport.connectionError && reading.refreshing,
        error: connectionError || reading.error,
        realtime: !transport.connectionError && reading.realtime,
        username,
        isAdmin,
        isRegistered: !!username,
        readyToWrite,
        wrongNetwork,
        refresh,
        ...transaction,
      }}
    >
      {children}
    </TuringContext>
  );
}
