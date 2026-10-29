import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { BrowserProvider, type Eip1193Provider } from "ethers";
import { config, explainError } from "~/lib/turing";

type Wallet = {
  address: string;
  chainId: number | null;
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

const emptyWallet: Wallet = { address: "", chainId: null, provider: null };
const EthereumContext = createContext<
  | (Wallet & {
      hasWallet: boolean;
      connecting: boolean;
      error: string;
      connect: () => Promise<void>;
      reconnect: () => Promise<void>;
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
  const [hasWallet, setHasWallet] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const synchronize = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const injected = window.ethereum;
    if (!injected) return;
    setHasWallet(true);
    let active = true;
    let version = 0;

    async function sync() {
      const current = ++version;
      setWallet(emptyWallet);
      try {
        const [accounts, chain] = await Promise.all([
          injected!.request({ method: "eth_accounts" }) as Promise<string[]>,
          injected!.request({ method: "eth_chainId" }) as Promise<string>,
        ]);
        if (!active || current !== version) return;
        setWallet({
          address: accounts[0] ?? "",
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
      setWallet(emptyWallet);
    };
    injected.on?.("accountsChanged", onChange);
    injected.on?.("chainChanged", onChange);
    injected.on?.("disconnect", onDisconnect);
    void sync();
    return () => {
      active = false;
      synchronize.current = async () => {};
      injected.removeListener?.("accountsChanged", onChange);
      injected.removeListener?.("chainChanged", onChange);
      injected.removeListener?.("disconnect", onDisconnect);
    };
  }, []);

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
        switchNetwork,
      }}
    >
      {children}
    </EthereumContext.Provider>
  );
}
