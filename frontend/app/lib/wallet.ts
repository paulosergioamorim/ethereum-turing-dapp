import type { BrowserProvider, Eip1193Provider } from "ethers";
export type Wallet = {
  /** Contas que o provider autorizou para este site, e não todas as contas da extensão. */
  accounts: string[];
  /** Conta escolhida no Select do app; será usada em getSigner(address). */
  address: string;
  /** Rede atual da carteira. null indica que a rede ainda não foi consultada. */
  chainId: number | null;
  /** Adapter ethers para window.ethereum; a carteira continua responsável pelas assinaturas. */
  provider: BrowserProvider | null;
};
export type InjectedWallet = Eip1193Provider & {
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
export const emptyWallet: Wallet = {
  accounts: [],
  address: "",
  chainId: null,
  provider: null,
};
export const selectedAccountKey = "turing:selected-account";
/** Persiste somente o endereço público escolhido, sem guardar chaves ou permissões. */
export function rememberAccount(address: string) {
  try {
    if (address) window.localStorage.setItem(selectedAccountKey, address);
    else window.localStorage.removeItem(selectedAccountKey);
  } catch {
    // Bloqueio do localStorage não impede selecionar uma conta durante a sessão.
  }
}
