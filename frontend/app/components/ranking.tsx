/** Componentes das duas páginas. Consomem contextos, sem abrir assinaturas próprias. */
import { LoaderCircle, RefreshCw, Search, Trophy } from "lucide-react";
import { useState } from "react";
import { useEthereum } from "~/components/EthereumContext";
import { useTuring } from "~/components/TuringContext";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  config,
  configurationError,
  formatTurings,
  sameAddress,
  shortAddress,
  type Student,
} from "~/lib/turing";
/** Lista derivada do snapshot: recebe atualizações de eventos por contexto, não por polling. */
export function Ranking() {
  const { snapshot, loading, refreshing, refresh, error, realtime } =
    useTuring();
  const { address, hasWallet } = useEthereum();
  const [search, setSearch] = useState("");
  // Posições de competição: saldos empatados resultam em 1, 1, 3, por exemplo.
  // Calcula antes da busca para o filtro visual não renumerar a colocação dos alunos.
  let position = 0;
  const ranked = (snapshot?.students ?? []).map((s, i, all) => {
    if (i === 0 || s.balance !== all[i - 1].balance) position = i + 1;
    return { ...s, position };
  });
  const filtered = ranked.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <Card className="overflow-hidden">
      <RankingHeader
        search={search}
        setSearch={setSearch}
        refresh={refresh}
        refreshing={refreshing}
        snapshot={snapshot}
        error={error}
      />
      <CardContent className="px-0">
        <RankingContent
          snapshot={snapshot}
          loading={loading}
          error={error}
          realtime={realtime}
          hasWallet={hasWallet}
          filtered={filtered}
          address={address}
        />
      </CardContent>
    </Card>
  );
}
type Reading = ReturnType<typeof useTuring>;
type RankedStudent = Student & {
  position: number;
};
function RankingHeader({
  search,
  setSearch,
  refresh,
  refreshing,
  snapshot,
  error,
}: {
  search: string;
  setSearch: (value: string) => void;
  refresh: Reading["refresh"];
  refreshing: boolean;
  snapshot: Reading["snapshot"];
  error: string;
}) {
  return (
    <CardHeader className="gap-4 border-b pb-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Trophy className="size-5 text-primary" />
            Ranking da turma
          </CardTitle>
          <CardDescription className="mt-2">
            Acompanhe os Turings recebidos pelos alunos por suas propostas de
            projetos.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Atualizar ranking"
          title="Atualizar ranking"
          onClick={() => void refresh()}
          disabled={refreshing || (!snapshot && !error)}
        >
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
        </Button>
      </div>
      <div className="relative">
        <Label htmlFor="ranking-search" className="sr-only">
          Buscar usuário no ranking
        </Label>
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input
          id="ranking-search"
          placeholder="Buscar usuário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 pl-9"
        />
      </div>
    </CardHeader>
  );
}
function RankingContent({
  snapshot,
  loading,
  error,
  realtime,
  hasWallet,
  filtered,
  address,
}: {
  snapshot: Reading["snapshot"];
  loading: boolean;
  error: string;
  realtime: boolean;
  hasWallet: boolean;
  filtered: RankedStudent[];
  address: string;
}) {
  return (
    <>
      {loading && !snapshot ? (
        <div
          className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircle className="size-4 animate-spin" />
          Consultando os saldos da turma…
        </div>
      ) : !snapshot ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-8 text-center">
          <Trophy className="size-8 text-muted-foreground/50" />
          <p className="text-sm font-medium">O ranking aparece por aqui.</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            {configurationError
              ? "Aguardando a configuração do contrato para consultar os saldos reais."
              : error
                ? "Não foi possível consultar os saldos. Tente atualizar novamente."
                : !hasWallet
                  ? "Configure um RPC de leitura ou abra o dApp em um navegador com carteira Ethereum."
                  : "Selecione a rede do contrato na sua carteira para carregar a turma."}
          </p>
        </div>
      ) : (
        <>
          <RankingTable
            filtered={filtered}
            address={address}
            decimals={snapshot.decimals}
          />
          <RankingStatus
            snapshot={snapshot}
            error={error}
            realtime={realtime}
          />
        </>
      )}{" "}
    </>
  );
}
function RankingTable({
  filtered,
  address,
  decimals,
}: {
  filtered: RankedStudent[];
  address: string;
  decimals: number;
}) {
  return (
    <>
      <div className="max-h-[34rem] overflow-y-auto">
        <Table aria-label="Ranking dos alunos por saldo de Turings">
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="w-16 pl-5">Pos.</TableHead>
              <TableHead>Aluno</TableHead>
              <TableHead className="hidden md:table-cell">Carteira</TableHead>
              <TableHead className="pr-5 text-right">Turings</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((student) => (
              <RankingRow
                key={student.name}
                student={student}
                address={address}
                decimals={decimals}
              />
            ))}
          </TableBody>
        </Table>
      </div>
      {filtered.length === 0 && (
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">
          Nenhum aluno encontrado.
        </p>
      )}
    </>
  );
}
function RankingStatus({
  snapshot,
  error,
  realtime,
}: {
  snapshot: NonNullable<Reading["snapshot"]>;
  error: string;
  realtime: boolean;
}) {
  return (
    <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span
          className={`size-1.5 rounded-full ${error || (config.wsRpcUrl && !realtime) ? "bg-amber-500" : "bg-emerald-500"}`}
        />
        {error
          ? "Exibindo a última leitura válida"
          : realtime
            ? "Atualização em tempo real por eventos"
            : config.wsRpcUrl
              ? "Aguardando confirmação da assinatura de eventos…"
              : "Atualização manual · configure um RPC WebSocket para receber eventos"}
      </span>
      <span>
        Bloco {snapshot.block.toLocaleString("pt-BR")} ·{" "}
        {snapshot.updatedAt.toLocaleTimeString("pt-BR")}
      </span>
    </div>
  );
}
function RankingRow({
  student: s,
  address,
  decimals,
}: {
  student: Student & {
    position: number;
  };
  address: string;
  decimals: number;
}) {
  const isCurrentAccount = sameAddress(s.address, address);
  return (
    <TableRow
      key={s.name}
      className={isCurrentAccount ? "bg-secondary/60" : ""}
    >
      <TableCell className="pl-5">
        <span
          className={`rank-position ${s.position <= 3 && s.balance > 0n ? `rank-${s.position}` : ""}`}
        >
          {String(s.position).padStart(2, "0")}
        </span>
      </TableCell>
      <TableCell>
        <span className="font-medium">{s.name}</span>
        {isCurrentAccount && (
          <Badge variant="secondary" className="ml-2">
            Você
          </Badge>
        )}
      </TableCell>
      <TableCell
        className="hidden font-mono text-xs text-muted-foreground md:table-cell"
        title={s.address}
      >
        {shortAddress(s.address)}
      </TableCell>
      <TableCell className="pr-5 text-right">
        <span className="font-semibold tabular-nums">
          {formatTurings(s.balance, decimals)}
        </span>
        <span className="ml-1.5 text-[10px] text-muted-foreground">TURING</span>
      </TableCell>
    </TableRow>
  );
}
