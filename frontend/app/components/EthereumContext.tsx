import { createContext, useContext, type PropsWithChildren } from "react";
import { useEthereumWallet } from "~/hooks/useEthereumWallet";
const EthereumContext = createContext<ReturnType<
  typeof useEthereumWallet
> | null>(null);
export function useEthereum() {
  const context = useContext(EthereumContext);
  if (!context) throw new Error("EthereumProvider ausente.");
  return context;
}
export function EthereumProvider({ children }: PropsWithChildren) {
  const wallet = useEthereumWallet();
  return <EthereumContext value={wallet}>{children}</EthereumContext>;
}
