import { useEffect, useRef, useState } from "react";
import { config, explainError, sameAddress } from "~/lib/turing";
import {
  emptyWallet,
  rememberAccount,
  selectedAccountKey,
  type Wallet,
} from "~/lib/wallet";
import { observeWallet } from "~/lib/wallet-session";
export function useEthereumWallet() {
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
    const session = observeWallet(
      injected,
      selectedAddress,
      setWallet,
      setError,
    );
    synchronize.current = session.sync;
    return () => {
      session.stop();
      synchronize.current = async () => {};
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
  return {
    ...wallet,
    hasWallet,
    connecting,
    error,
    connect,
    reconnect: () => connect(true),
    selectAccount,
    switchNetwork,
  };
}
