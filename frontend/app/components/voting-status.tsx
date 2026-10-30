import { LoaderCircle } from "lucide-react";
import { useTuring } from "~/components/TuringContext";
import { Badge } from "~/components/ui/badge";
import { config } from "~/lib/turing";

/** Indicador global derivado do mesmo snapshot dos controles, sem estado ou RPC próprios. */
export function VotingStatus() {
  const { snapshot, loading, error, realtime } = useTuring();
  // Ainda há um valor conhecido, mas o canal esperado não garante novas atualizações.
  // Distingue esse caso de snapshot=null, em que não se conhece o estado da votação.
  const stale = !!snapshot && (!!error || (!!config.wsRpcUrl && !realtime));
  const label = snapshot
    ? `Votação ${snapshot.votingEnabled ? "ativa" : "encerrada"}${stale ? " (última leitura)" : ""}`
    : loading
      ? "Consultando votação…"
      : "Votação indisponível";
  const colors = !snapshot
    ? "border-border bg-muted text-muted-foreground"
    : stale
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : snapshot.votingEnabled
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-red-200 bg-red-50 text-red-800";

  return (
    <Badge
      variant="outline"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`h-8 gap-2 px-3 ${colors}`}
      title={snapshot
        ? `Estado confirmado no bloco ${snapshot.block.toLocaleString("pt-BR")}${stale ? "; aguardando sincronização dos eventos" : ""}`
        : "Aguardando a leitura do estado da votação no contrato"}
    >
      {!snapshot && loading
        ? <LoaderCircle className="animate-spin" aria-hidden="true" />
        : <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      {label}
    </Badge>
  );
}
