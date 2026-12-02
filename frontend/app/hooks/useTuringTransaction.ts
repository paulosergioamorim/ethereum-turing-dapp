import {
  Contract,
  type BrowserProvider,
  getAddress,
  type ContractTransactionResponse,
} from "ethers";
import { useEffect, useRef, useState } from "react";
import { transactionNotice } from "~/lib/transaction-notice";
import {
  config,
  explainError,
  sameAddress,
  TURING_ABI,
  type Action,
  type Snapshot,
} from "~/lib/turing";
import { validateTuringAction } from "~/lib/turing-action";
export type Transaction = {
  /** Ação solicitada; null representa a sessão sem transação selecionada. */
  action: Action | null;
  /** Ciclo local da última operação; não constitui um histórico de transações. */
  phase: "idle" | "signing" | "mining" | "success" | "error";
  message: string;
  hash?: string;
};
type Options = {
  wallet: {
    address: string;
    chainId: number | null;
    provider: BrowserProvider | null;
  };
  readyToWrite: boolean;
  isAdmin: boolean;
  username: string;
  snapshot: Snapshot | null;
  refresh: (block?: number, action?: Action) => Promise<void>;
};
export function useTuringTransaction({
  wallet,
  readyToWrite,
  isAdmin,
  username,
  snapshot,
  refresh,
}: Options) {
  const [transaction, setTransaction] = useState<Transaction>({
    action: null,
    phase: "idle",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const session = useRef(0);
  const inTransaction = useRef(false);
  useEffect(() => {
    // Não cancela uma transação já enviada; evita aplicar seu resultado a outra conta.
    ++session.current;
    setTransaction({ action: null, phase: "idle", message: "" });
  }, [wallet.address, wallet.chainId, wallet.provider]);
  async function execute(action: Action, name?: string, amount?: string) {
    if (inTransaction.current) return false;
    const currentSession = session.current;
    let hash: string | undefined;
    // O mesmo id atualiza loading -> sucesso/erro, sem empilhar um toast por etapa.
    let toastId: string | number | undefined;
    try {
      const quantity = validateTuringAction({
        action,
        name,
        amount,
        readyToWrite,
        hasProvider: !!wallet.provider,
        isAdmin,
        username,
        snapshot,
        address: wallet.address,
      });
      // Mantém a garantia de provider para as chamadas abaixo.
      if (!wallet.provider) throw new Error("Carteira indisponível.");
      inTransaction.current = true;
      setBusy(true);
      setTransaction({
        action,
        phase: "signing",
        message: "Confirme a transação na sua carteira.",
      });
      toastId = transactionNotice.signing(action, name, amount);
      const tx = await sendTransaction(
        wallet.provider,
        wallet.address,
        action,
        name,
        quantity,
        amount,
        () => currentSession === session.current,
      );
      hash = tx.hash;
      transactionNotice.mining(toastId, hash);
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
      const message = transactionNotice.success(action, toastId, hash);
      if (currentSession === session.current) {
        setTransaction({
          action,
          phase: "success",
          message,
          hash,
        });
        // O recibo atualiza apenas a parte afetada, inclusive em HTTP. O sincronizador
        // evita repetir a consulta se os logs já atualizaram essa parte no mesmo bloco.
        await refresh(receipt.blockNumber, action);
      }
      return currentSession === session.current;
    } catch (cause) {
      // Se a validação falhou antes do loading, toastId está vazio e cria-se um erro novo.
      // Se já havia loading, ele é substituído. A recusa não altera saldos por otimismo.
      const message = explainError(cause);
      transactionNotice.error(toastId, hash, message);
      if (currentSession === session.current)
        setTransaction({ action, phase: "error", message, hash });
      return false;
    } finally {
      inTransaction.current = false;
      setBusy(false);
    }
  }
  return { transaction, busy, execute };
}
async function sendTransaction(
  provider: BrowserProvider,
  address: string,
  action: Action,
  name: string | undefined,
  quantity: bigint | undefined,
  amount: string | undefined,
  isCurrent: () => boolean,
): Promise<ContractTransactionResponse> {
  // Confere novamente permissões e rede no provider real antes de obter o signer.
  // A conta ativa precisa estar na lista autorizada; não precisa ser accounts[0].
  const accounts = (await provider.send("eth_accounts", [])) as string[];
  const chain = (await provider.send("eth_chainId", [])) as string;
  if (
    !accounts.some((account) => sameAddress(account, address)) ||
    Number(BigInt(chain)) !== config.chainId ||
    !isCurrent()
  )
    throw new Error(
      "A carteira mudou. Revise a conta e a rede e tente novamente.",
    );
  const signer = await provider.getSigner(address);
  // getSigner também é assíncrono: a sessão pode ter mudado durante essa espera.
  if (!isCurrent())
    throw new Error(
      "A carteira mudou. Revise a conta e a rede e tente novamente.",
    );
  const contract = new Contract(config.address, TURING_ABI, signer);
  // Em updateUser, o terceiro argumento de execute é o novo endereço (já validado).
  const args =
    action === "updateUser"
      ? [name, getAddress((amount ?? "").trim())]
      : quantity === undefined
        ? []
        : [name, quantity];
  // O retorno contém o hash de envio; ainda não significa execução bem-sucedida.
  return (await contract[action](...args)) as ContractTransactionResponse;
}
