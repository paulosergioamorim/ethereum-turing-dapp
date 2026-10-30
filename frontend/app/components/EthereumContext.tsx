/** Ponte com a carteira do navegador; não mantém saldos nem regras do contrato. */
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { BrowserProvider, getAddress, type Eip1193Provider } from "ethers";
import { config, explainError, sameAddress } from "~/lib/turing";

type Wallet = {
  /** Contas que o provider autorizou para este site, e não todas as contas da extensão. */
  accounts: string[];
  /** Conta escolhida no Select do app; será usada em getSigner(address). */
  address: string;
  /** Rede atual da carteira. null indica que a rede ainda não foi consultada. */
  chainId: number | null;
  /** Adapter ethers para window.ethereum; a carteira continua responsável pelas assinaturas. */
  provider: BrowserProvider | null;
};
type InjectedWallet = Eip1193Provider & {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void,
  ) => void;
};

declare global {
  interface Window {
    ethereum?: InjectedWallet;
  }
}

const emptyWallet: Wallet = {
  accounts: [],
  address: "",
  chainId: null,
  provider: null,
};
const selectedAccountKey = "turing:selected-account";

/** Persiste somente o endereço público escolhido, sem guardar chaves ou permissões. */
function rememberAccount(address: string) {
  try {
    if (address) window.localStorage.setItem(selectedAccountKey, address);
    else window.localStorage.removeItem(selectedAccountKey);
  } catch {
    // Bloqueio do localStorage não impede selecionar uma conta durante a sessão.
  }
}
const EthereumContext = createContext<
  | (Wallet & {
      hasWallet: boolean;
      connecting: boolean;
      error: string;
      connect: () => Promise<void>;
      reconnect: () => Promise<void>;
      selectAccount: (address: string) => void;
      switchNetwork: () => Promise<void>;
    })
  | null
>(null);

export function useEthereum() {
  const context = useContext(EthereumContext);
  if (!context) throw new Error("EthereumProvider ausente.");
  return context;
}

export function EthereumProvider({ children }: PropsWithChildren) {
  const [wallet, setWallet] = useState<Wallet>(emptyWallet);
  // hasWallet indica extensão detectada; connecting indica pedido de permissão pendente.
  // Nenhum deles, isoladamente, significa que há uma conta autorizada em wallet.address.
  const [hasWallet, setHasWallet] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  // Permite que connect/switchNetwork chamem o sync criado pelo efeito atual.
  const synchronize = useRef<() => Promise<void>>(async () => {});
  // Ref preserva a preferência enquanto uma consulta assíncrona esvazia wallet.
  const selectedAddress = useRef("");

  useEffect(() => {
    // window/localStorage só existem no cliente: o projeto também renderiza por SSR.
    const injected = window.ethereum;
    if (!injected) return;
    setHasWallet(true);
    try {
      selectedAddress.current =
        window.localStorage.getItem(selectedAccountKey) ?? "";
    } catch {
      // Sem preferência persistida, será usada a primeira conta autorizada.
    }
    let active = true; // Impede publicar respostas depois da desmontagem do provider.
    let version = 0; // Invalida consultas anteriores quando conta/rede muda novamente.

    async function sync() {
      const current = ++version;
      // Suspende a escrita enquanto conta e rede ainda podem estar inconsistentes.
      setWallet(emptyWallet);
      try {
        const [accounts, chain] = await Promise.all([
          injected!.request({ method: "eth_accounts" }) as Promise<string[]>,
          injected!.request({ method: "eth_chainId" }) as Promise<string>,
        ]);
        if (!active || current !== version) return;
        // Normaliza checksum e remove duplicatas antes de alimentar o Select.
        const authorizedAccounts = [...new Set(accounts.map(getAddress))];
        const address =
          authorizedAccounts.find((account) =>
            sameAddress(account, selectedAddress.current),
          ) ?? authorizedAccounts[0] ?? "";
        // Um endereço salvo só é reutilizado se a carteira ainda autoriza seu acesso.
        selectedAddress.current = address;
        rememberAccount(address);
        setWallet({
          accounts: authorizedAccounts,
          address,
          chainId: Number(BigInt(chain)),
          provider: new BrowserProvider(injected!),
        });
        setError("");
      } catch (cause) {
        if (active && current === version) setError(explainError(cause));
      }
    }
    synchronize.current = sync;
    const onChange = () => {
      void sync();
    };
    const onDisconnect = () => {
      ++version;
      selectedAddress.current = "";
      rememberAccount("");
      setWallet(emptyWallet);
    };
    injected.on?.("accountsChanged", onChange);
    injected.on?.("chainChanged", onChange);
    injected.on?.("disconnect", onDisconnect);
    // eth_accounts restaura permissões existentes sem abrir o pedido de conexão.
    void sync();
    return () => {
      active = false;
      synchronize.current = async () => {};
      injected.removeListener?.("accountsChanged", onChange);
      injected.removeListener?.("chainChanged", onChange);
      injected.removeListener?.("disconnect", onDisconnect);
    };
  }, []);

  /** Troca a conta usada pelo app; não muda a conta selecionada na UI da extensão. */
  function selectAccount(address: string) {
    const account = wallet.accounts.find((authorized) =>
      sameAddress(authorized, address),
    );
    if (!account) {
      setError(
        "Esta conta não está autorizada pelo provider. Clique em Reconectar para autorizar outras contas.",
      );
      return;
    }
    selectedAddress.current = account;
    rememberAccount(account);
    setWallet((current) =>
      current.accounts.some((authorized) => sameAddress(authorized, account))
        ? { ...current, address: account }
        : current,
    );
    setError("");
  }

  /** reselectAccount=true reabre as permissões para autorizar outras contas no site. */
  async function connect(reselectAccount = false) {
    if (!window.ethereum) {
      setError(
        "Instale uma carteira compatível com Ethereum, como a MetaMask.",
      );
      return;
    }
    setConnecting(true);
    setError("");
    try {
      if (reselectAccount) {
        await window.ethereum.request({
          method: "wallet_requestPermissions",
          params: [{ eth_accounts: {} }],
        });
      }
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await synchronize.current();
    } catch (cause) {
      setError(explainError(cause));
    } finally {
      setConnecting(false);
    }
  }

  /** Solicita a rede do deploy; sua aprovação continua sob controle da carteira. */
  async function switchNetwork() {
    if (!window.ethereum || !config.chainId) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${config.chainId.toString(16)}` }],
      });
      await synchronize.current();
    } catch (cause) {
      setError(explainError(cause));
    }
  }

  return (
    <EthereumContext.Provider
      value={{
        ...wallet,
        hasWallet,
        connecting,
        error,
        connect,
        reconnect: () => connect(true),
        selectAccount,
        switchNetwork,
      }}
    >
      {children}
    </EthereumContext.Provider>
  );
}
