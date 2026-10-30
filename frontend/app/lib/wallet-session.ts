import { BrowserProvider, getAddress } from "ethers";
import type { RefObject } from "react";
import { explainError, sameAddress } from "./turing";
import {
  emptyWallet,
  rememberAccount,
  type InjectedWallet,
  type Wallet,
} from "./wallet";
export function observeWallet(
  injected: InjectedWallet,
  selectedAddress: RefObject<string>,
  setWallet: (wallet: Wallet) => void,
  setError: (message: string) => void,
) {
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
        ) ??
        authorizedAccounts[0] ??
        "";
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
  return {
    sync,
    stop() {
      active = false;
      injected.removeListener?.("accountsChanged", onChange);
      injected.removeListener?.("chainChanged", onChange);
      injected.removeListener?.("disconnect", onDisconnect);
    },
  };
}
