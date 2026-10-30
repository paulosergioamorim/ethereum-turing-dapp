import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import {
  Contract,
  JsonRpcProvider,
  WebSocketProvider,
  type ContractTransactionResponse,
  type Provider,
} from "ethers";
import { useEthereum } from "~/components/EthereumContext";
import {
  config,
  configurationError,
  explainError,
  parseQuantity,
  sameAddress,
  TEACHER_NAME,
  TURING_ABI,
  type Action,
  type Snapshot,
} from "~/lib/turing";
import { synchronizeTuring } from "~/lib/turing-sync";

type Transaction = {
  phase: "idle" | "signing" | "mining" | "success" | "error";
  message: string;
  hash?: string;
};
type TuringState = {
  snapshot: Snapshot | null;
  loading: boolean;
  refreshing: boolean;
  error: string;
  isAdmin: boolean;
  isRegistered: boolean;
  username: string;
  wrongNetwork: boolean;
  readyToWrite: boolean;
  transaction: Transaction;
  busy: boolean;
  realtime: boolean;
  refresh: () => Promise<void>;
  execute: (
    action: Action,
    name?: string,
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
  const [rpc, setRpc] = useState<JsonRpcProvider | WebSocketProvider | null>(null);
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [connectionError, setConnectionError] = useState("");
  const [realtime, setRealtime] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [transaction, setTransaction] = useState<Transaction>({
    phase: "idle",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const refreshRef = useRef<(minimumBlock?: number) => Promise<void>>(async () => {});
  const session = useRef(0);
  const inTransaction = useRef(false);
  const wrongNetwork =
    wallet.chainId !== null && wallet.chainId !== config.chainId;

  useEffect(() => {
    if (configurationError) return;
    setConnectionError("");
    setRealtime(false);
    if (config.wsRpcUrl) {
      const socket = new WebSocket(config.wsRpcUrl);
      const provider = new WebSocketProvider(socket, undefined, {
        cacheTimeout: -1,
      });
      const onOpen = () => setRealtime(true);
      const onDisconnect = () => {
        setRealtime(false);
        setLoading(false);
        setRefreshing(false);
        setConnectionError(
          "A conexão de eventos foi interrompida. Tente novamente para reconectar.",
        );
      };
      socket.addEventListener("open", onOpen);
      socket.addEventListener("close", onDisconnect);
      socket.addEventListener("error", onDisconnect);
      setRpc(provider);
      return () => {
        socket.removeEventListener("open", onOpen);
        socket.removeEventListener("close", onDisconnect);
        socket.removeEventListener("error", onDisconnect);
        void provider.destroy();
      };
    }
    if (!config.rpcUrl) return;
    const provider = new JsonRpcProvider(config.rpcUrl, undefined, {
      cacheTimeout: -1,
    });
    setRpc(provider);
    return () => {
      provider.destroy();
    };
  }, [connectionVersion]);

  const reader: Provider | null =
    rpc ?? (wrongNetwork ? null : wallet.provider);

  useEffect(() => {
    setSnapshot(null);
    setError("");
    setLoading(!!reader && !configurationError);
    setRefreshing(false);

    if (!reader || configurationError) return;
    const sync = synchronizeTuring(
      reader,
      config.address,
      config.chainId!,
      reader instanceof WebSocketProvider,
      {
        snapshot(next) {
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
      },
    );
    refreshRef.current = sync.refresh;
    return () => {
      sync.stop();
      refreshRef.current = async () => {};
    };
  }, [reader]);

  useEffect(() => {
    ++session.current;
    setTransaction({ phase: "idle", message: "" });
  }, [wallet.address, wallet.chainId, wallet.provider]);

  const username = useMemo(() => {
    if (!snapshot || !wallet.address) return "";
    if (sameAddress(wallet.address, snapshot.teacher)) return TEACHER_NAME;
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
  const refresh = useCallback(async () => {
    if (connectionError) {
      setConnectionVersion((version) => version + 1);
      return;
    }
    await refreshRef.current();
  }, [connectionError]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  async function execute(action: Action, name?: string, amount?: string) {
    if (inTransaction.current) return false;
    const currentSession = session.current;
    let hash: string | undefined;
    try {
      if (!readyToWrite || !wallet.provider)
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
        if (action === "vote" && sameAddress(wallet.address, student.address))
          throw new Error("Não é permitido votar em si mesmo.");
        quantity = parseQuantity(amount ?? "", action);
      }
      inTransaction.current = true;
      setBusy(true);
      setTransaction({
        phase: "signing",
        message: "Confirme a transação na sua carteira.",
      });
      const accounts = (await wallet.provider.send(
        "eth_accounts",
        [],
      )) as string[];
      const chain = (await wallet.provider.send("eth_chainId", [])) as string;
      if (
        !sameAddress(accounts[0] ?? "", wallet.address) ||
        Number(BigInt(chain)) !== config.chainId ||
        currentSession !== session.current
      )
        throw new Error(
          "A carteira mudou. Revise a conta e a rede e tente novamente.",
        );
      const signer = await wallet.provider.getSigner(wallet.address);
      const contract = new Contract(config.address, TURING_ABI, signer);
      const args = quantity === undefined ? [] : [name, quantity];
      const tx = (await contract[action](
        ...args,
      )) as ContractTransactionResponse;
      hash = tx.hash;
      if (currentSession === session.current)
        setTransaction({
          phase: "mining",
          message: "Transação enviada. Aguardando confirmação na rede…",
          hash,
        });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1)
        throw new Error("A transação não foi confirmada com sucesso.");
      if (currentSession === session.current) {
        const messages: Record<Action, string> = {
          vote: "Voto confirmado! O ranking será atualizado.",
          issueToken: "Emissão confirmada! O ranking será atualizado.",
          votingOn: "Abertura da votação confirmada.",
          votingOff: "Encerramento da votação confirmado.",
        };
        setTransaction({ phase: "success", message: messages[action], hash });
        if (!realtime) await refreshRef.current(receipt.blockNumber);
      }
      return currentSession === session.current;
    } catch (cause) {
      if (currentSession === session.current)
        setTransaction({ phase: "error", message: explainError(cause), hash });
      return false;
    } finally {
      inTransaction.current = false;
      setBusy(false);
    }
  }

  return (
    <TuringContext.Provider
      value={{
        snapshot,
        loading,
        refreshing,
        error: connectionError || error,
        isAdmin,
        isRegistered: !!username,
        username,
        wrongNetwork,
        readyToWrite,
        transaction,
        busy,
        realtime,
        refresh,
        execute,
      }}
    >
      {children}
    </TuringContext.Provider>
  );
}
