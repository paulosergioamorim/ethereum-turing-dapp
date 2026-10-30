/** Estado compartilhado do contrato; coordena leituras, eventos, permissões e transações. */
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
import { toast } from "sonner";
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
  /** Ação solicitada; null representa a sessão sem transação selecionada. */
  action: Action | null;
  /** Ciclo local da última operação; não constitui um histórico de transações. */
  phase: "idle" | "signing" | "mining" | "success" | "error";
  message: string;
  hash?: string;
};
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
  // rpc é o provider público de leitura, independente do provider de assinatura da carteira.
  const [rpc, setRpc] = useState<JsonRpcProvider | WebSocketProvider | null>(null);
  // Incrementar connectionVersion recria o transporte após falha; não é um timer de polling.
  const [connectionVersion, setConnectionVersion] = useState(0);
  // connectionError é falha no transporte/assinatura; error é falha de leitura do contrato.
  // Separá-los impede que uma leitura bem-sucedida esconda uma assinatura interrompida.
  const [connectionError, setConnectionError] = useState("");
  const [realtime, setRealtime] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [transaction, setTransaction] = useState<Transaction>({
    action: null,
    phase: "idle",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  // Ponte para o refresh da instância atual de synchronizeTuring; não dispara renderização.
  const refreshRef = useRef<(minimumBlock?: number) => Promise<void>>(async () => {});
  // Cada troca de conta/rede/provider invalida resultados da sessão anterior na UI.
  const session = useRef(0);
  // Trava síncrona evita envios duplicados antes que React aplique busy nos botões.
  const inTransaction = useRef(false);
  const wrongNetwork =
    wallet.chainId !== null && wallet.chainId !== config.chainId;

  useEffect(() => {
    // Executado apenas no cliente, onde a API WebSocket existe, e ao reconectar.
    if (configurationError) return;
    setConnectionError("");
    setRealtime(false);
    if (config.wsRpcUrl) {
      const socket = new WebSocket(config.wsRpcUrl);
      const provider = new WebSocketProvider(socket, undefined, {
        // Sem cache temporário de chamadas: importante quando blocos locais avançam rápido.
        cacheTimeout: -1,
      });
      let disposed = false;
      let leavingPage = false;
      let disconnectTimer: ReturnType<typeof setTimeout> | undefined;

      const onPageHide = () => {
        // F5/navegação fecha o socket normalmente, sem constituir uma falha do app.
        leavingPage = true;
        clearTimeout(disconnectTimer);
      };
      const onPageShow = (event: PageTransitionEvent) => {
        // Uma página restaurada pelo cache do navegador pode trazer um socket fechado.
        if (event.persisted && !disposed) {
          leavingPage = false;
          setConnectionVersion((version) => version + 1);
        }
      };
      const onDisconnect = () => {
        if (disposed || leavingPage || disconnectTimer !== undefined) return;
        // O navegador pode fechar o WS antes de emitir pagehide durante o reload.
        // Uma pequena tolerância evita o flash do aviso e reúne error + close.
        disconnectTimer = setTimeout(() => {
          disconnectTimer = undefined;
          if (disposed || leavingPage) return;
          setRealtime(false);
          setLoading(false);
          setRefreshing(false);
          setConnectionError(
            "A conexão de eventos foi interrompida. Tente novamente para reconectar.",
          );
        }, 300);
      };
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("pageshow", onPageShow);
      socket.addEventListener("close", onDisconnect);
      socket.addEventListener("error", onDisconnect);
      setRpc(provider);
      return () => {
        disposed = true;
        clearTimeout(disconnectTimer);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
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

  // Prefere RPC configurado. Sem ele, pode ler pela carteira, desde que na rede correta.
  // Trocar a conta do Select não exige reconectar um RPC público já em uso.
  const reader: Provider | null =
    rpc ?? (wrongNetwork ? null : wallet.provider);

  useEffect(() => {
    // Cada reader tem seu próprio sincronizador; a limpeza desativa callbacks antigos.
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
          // Ponto em que os eventos se tornam reatividade React: publicar um novo objeto
          // renderiza novamente Ranking, VotingStatus, formulários e permissões derivados.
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
          if (cause) setConnectionError(explainError(cause));
          else if (subscribed) setConnectionError("");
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
    // Não cancela uma transação já enviada; evita aplicar seu resultado a outra conta.
    ++session.current;
    setTransaction({ action: null, phase: "idle", message: "" });
  }, [wallet.address, wallet.chainId, wallet.provider]);

  // Registro e administração são conceitos distintos: owner pode administrar sem codinome.
  // Estes valores controlam a UI; os guards Solidity são a autorização efetiva.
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
    // Falha de conexão exige reinstalar assinaturas; uma leitura isolada não as recupera.
    if (connectionError) {
      setConnectionVersion((version) => version + 1);
      return;
    }
    await refreshRef.current();
  }, [connectionError]);

  useEffect(() => {
    // Gatilhos pontuais de recuperação, inclusive em modo HTTP; não há intervalo periódico.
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

  /**
   * Envia uma das quatro ações permitidas, usando a conta escolhida no Select.
   * name/amount são usados só em vote e issueToken; as ações votingOn/Off não têm argumentos.
   * true permite limpar o formulário. false também pode indicar troca de sessão,
   * mesmo se uma transação enviada pela conta anterior tiver sido confirmada.
   */
  async function execute(action: Action, name?: string, amount?: string) {
    if (inTransaction.current) return false;
    const currentSession = session.current;
    let hash: string | undefined;
    // O mesmo id atualiza loading -> sucesso/erro, sem empilhar um toast por etapa.
    let toastId: string | number | undefined;
    try {
      // Validação local melhora o feedback; a execução no contrato ainda pode recusar.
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
        action,
        phase: "signing",
        message: "Confirme a transação na sua carteira.",
      });
      const signingMessages: Record<Action, string> = {
        vote: "Confirme o voto na carteira.",
        issueToken: "Confirme a emissão na carteira.",
        votingOn: "Confirme a abertura da votação na carteira.",
        votingOff: "Confirme o encerramento da votação na carteira.",
      };
      toastId = toast.loading(signingMessages[action], {
        description: action === "vote" || action === "issueToken"
          ? `Aluno: ${name} · ${amount} Turings`
          : undefined,
        duration: Infinity,
        dismissible: false,
      });
      // Confere novamente permissões e rede no provider real antes de obter o signer.
      // A conta ativa precisa estar na lista autorizada; não precisa ser accounts[0].
      const accounts = (await wallet.provider.send(
        "eth_accounts",
        [],
      )) as string[];
      const chain = (await wallet.provider.send("eth_chainId", [])) as string;
      if (
        !accounts.some((account) => sameAddress(account, wallet.address)) ||
        Number(BigInt(chain)) !== config.chainId ||
        currentSession !== session.current
      )
        throw new Error(
          "A carteira mudou. Revise a conta e a rede e tente novamente.",
        );
      const signer = await wallet.provider.getSigner(wallet.address);
      // getSigner também é assíncrono: a sessão pode ter mudado durante essa espera.
      if (currentSession !== session.current)
        throw new Error(
          "A carteira mudou. Revise a conta e a rede e tente novamente.",
        );
      const contract = new Contract(config.address, TURING_ABI, signer);
      const args = quantity === undefined ? [] : [name, quantity];
      // O retorno contém o hash de envio; ainda não significa execução bem-sucedida.
      const tx = (await contract[action](
        ...args,
      )) as ContractTransactionResponse;
      hash = tx.hash;
      if (toastId !== undefined) {
        toast.loading("Transação enviada. Aguardando confirmação…", {
          id: toastId,
          description: `Transação: ${hash}`,
          duration: Infinity,
          dismissible: false,
        });
      }
      if (currentSession === session.current)
        setTransaction({
          action,
          phase: "mining",
          message: "Transação enviada. Aguardando confirmação na rede…",
          hash,
        });
      // O toast só anuncia sucesso depois do recibo com status 1.
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1)
        throw new Error("A transação não foi confirmada com sucesso.");
      const messages: Record<Action, string> = {
        vote: "Voto confirmado! O ranking será atualizado.",
        issueToken: "Emissão confirmada! O ranking será atualizado.",
        votingOn: "Abertura da votação confirmada.",
        votingOff: "Encerramento da votação confirmado.",
      };
      if (toastId !== undefined) {
        toast.success(messages[action], {
          id: toastId,
          description: `Transação: ${hash}`,
          duration: 6_000,
          dismissible: true,
        });
      }
      if (currentSession === session.current) {
        setTransaction({
          action,
          phase: "success",
          message: messages[action],
          hash,
        });
        // Atualiza também em HTTP: a confirmação da ação do próprio app dispara esta
        // consulta explícita. Em WS ela complementa os eventos, sem depender só da entrega.
        await refreshRef.current(receipt.blockNumber);
      }
      return currentSession === session.current;
    } catch (cause) {
      // Se a validação falhou antes do loading, toastId está vazio e cria-se um erro novo.
      // Se já havia loading, ele é substituído. A recusa não altera saldos por otimismo.
      const message = explainError(cause);
      toast.error(message, {
        id: toastId,
        description: hash ? `Transação: ${hash}` : undefined,
        duration: 8_000,
        dismissible: true,
      });
      if (currentSession === session.current)
        setTransaction({ action, phase: "error", message, hash });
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
        // Falhas da assinatura têm prioridade sobre erros de uma leitura isolada.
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
