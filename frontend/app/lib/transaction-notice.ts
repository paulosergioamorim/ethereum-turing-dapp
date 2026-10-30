import { toast } from "sonner";
import type { Action } from "./turing";
type NoticeId = string | number | undefined;
const messages: Record<Action, string> = {
  vote: "Voto confirmado! O ranking será atualizado.",
  issueToken: "Emissão confirmada! O ranking será atualizado.",
  votingOn: "Abertura da votação confirmada.",
  votingOff: "Encerramento da votação confirmado.",
};
export const transactionNotice = {
  signing(action: Action, name?: string, amount?: string) {
    const signingMessages: Record<Action, string> = {
      vote: "Confirme o voto na carteira.",
      issueToken: "Confirme a emissão na carteira.",
      votingOn: "Confirme a abertura da votação na carteira.",
      votingOff: "Confirme o encerramento da votação na carteira.",
    };
    return toast.loading(signingMessages[action], {
      description:
        action === "vote" || action === "issueToken"
          ? `Aluno: ${name} · ${amount} Turings`
          : undefined,
      duration: Infinity,
      dismissible: false,
    });
  },
  mining(toastId: NoticeId, hash: string) {
    toast.loading("Transação enviada. Aguardando confirmação…", {
      id: toastId,
      description: `Transação: ${hash}`,
      duration: Infinity,
      dismissible: false,
    });
  },
  success(action: Action, toastId: NoticeId, hash: string) {
    toast.success(messages[action], {
      id: toastId,
      description: `Transação: ${hash}`,
      duration: 6000,
      dismissible: true,
    });
    return messages[action];
  },
  error(toastId: NoticeId, hash: string | undefined, message: string) {
    toast.error(message, {
      id: toastId,
      description: hash ? `Transação: ${hash}` : undefined,
      duration: 8000,
      dismissible: true,
    });
  },
};
