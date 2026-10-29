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
  type ContractTransactionResponse,
  type Provider,
} from "ethers";
import { useEthereum } from "~/components/EthereumContext";
import {
  config,
  configurationError,
  explainError,
  parseQuantity,
  POLL_INTERVAL,
  readSnapshot,
  sameAddress,
  TEACHER_NAME,
  TURING_ABI,
  type Action,
  type Snapshot,
} from "~/lib/turing";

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
  lastVotingAction: "open" | "closed" | null;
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
  const [rpc, setRpc] = useState<JsonRpcProvider | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [transaction, setTransaction] = useState<Transaction>({
    phase: "idle",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const [lastVotingAction, setLastVotingAction] = useState<
    "open" | "closed" | null
  >(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const session = useRef(0);
  const inTransaction = useRef(false);
  const wrongNetwork =
    wallet.chainId !== null && wallet.chainId !== config.chainId;

  useEffect(() => {
    if (!config.rpcUrl || configurationError) return;
    const provider = new JsonRpcProvider(config.rpcUrl);
    setRpc(provider);
    return () => {
      provider.destroy();
    };
  }, []);

  const reader: Provider | null =
    rpc ?? (wrongNetwork ? null : wallet.provider);

  useEffect(() => {
    let active = true;
    let running = false;
    setSnapshot(null);
    setError("");
    setLastVotingAction(null);
    setLoading(!!reader && !configurationError);
    setRefreshing(false);

    async function refresh() {
      if (!reader || configurationError || running) return;
      running = true;
      if (active) setRefreshing(true);
      try {
        const next = await readSnapshot(
          reader,
          config.address,
          config.chainId!,
        );
        if (active) {
          setSnapshot(next);
          setError("");
        }
      } catch (cause) {
        if (active) setError(explainError(cause));
      } finally {
        running = false;
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
    refreshRef.current = refresh;
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_INTERVAL);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reader]);

  useEffect(() => {
    ++session.current;
    setTransaction({ phase: "idle", message: "" });
    setLastVotingAction(null);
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
    !error &&
    !wrongNetwork &&
    !configurationError;
  const refresh = useCallback(async () => {
    await refreshRef.current();
  }, []);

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
      if ((action === "vote" || action === "issueToken") && !username)
        throw new Error(
          "Esta carteira precisa estar registrada para votar ou emitir Turings, inclusive se for a proprietária.",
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
        if (action === "votingOn" || action === "votingOff")
          setLastVotingAction(action === "votingOn" ? "open" : "closed");
        await refresh();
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
        error,
        isAdmin,
        isRegistered: !!username,
        username,
        wrongNetwork,
        readyToWrite,
        transaction,
        busy,
        lastVotingAction,
        refresh,
        execute,
      }}
    >
      {children}
    </TuringContext.Provider>
  );
}
