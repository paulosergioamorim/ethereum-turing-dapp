import { useId, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Award,
  Coins,
  HandCoins,
  LoaderCircle,
  Search,
  ShieldCheck,
  Trophy,
  Users,
  Vote,
  RefreshCw,
  LockKeyhole,
  Wallet,
} from "lucide-react";
import { Link } from "react-router";
import { useEthereum } from "~/components/EthereumContext";
import { useTuring } from "~/components/TuringContext";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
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
  NativeSelect,
  NativeSelectOption,
} from "~/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  configurationError,
  formatTurings,
  sameAddress,
  shortAddress,
} from "~/lib/turing";

export function PageHeading({ admin = false }: { admin?: boolean }) {
  const { isAdmin } = useTuring();
  return (
    <section className="flex flex-wrap items-end justify-between gap-6 pb-2">
      <div>
        <p className="eyebrow mb-4 flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-primary" />
          {admin ? "ÁREA DE GESTÃO" : "CADA CONTRIBUIÇÃO CONTA"}
        </p>
        <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight sm:text-[2.75rem]">
          {admin ? (
            <>
              Organize a votação.
              <br />
              <span className="text-muted-foreground">Valorize a turma.</span>
            </>
          ) : (
            <>
              Boas ideias merecem
              <br />
              um pouco de <span className="text-primary">Turing.</span>
            </>
          )}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {admin
            ? "Emita Turings, gerencie a votação e acompanhe os resultados da turma em um só lugar."
            : "Reconheça as contribuições dos seus colegas, distribua Turings e acompanhe o ranking da turma."}
        </p>
      </div>
      {admin ? (
        <Badge variant="outline" className="h-8 gap-2 px-3">
          <ShieldCheck />
          Superusuário
        </Badge>
      ) : (
        isAdmin && (
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            Painel do superusuário <ArrowRight className="size-4" />
          </Link>
        )
      )}
    </section>
  );
}

export function Stats() {
  const { snapshot, username } = useTuring();
  const { address } = useEthereum();
  const balance = snapshot?.students.find((student) =>
    sameAddress(student.address, address),
  )?.balance;
  const items = [
    {
      label: "Alunos no ranking",
      value: snapshot
        ? snapshot.students.length.toString().padStart(2, "0")
        : "—",
      detail: "Uma turma, muitas contribuições",
      icon: Users,
    },
    {
      label: "Turings da turma",
      value: snapshot
        ? formatTurings(
            snapshot.students.reduce((sum, s) => sum + s.balance, 0n),
          )
        : "—",
      detail: "Soma dos saldos dos alunos",
      icon: Coins,
    },
    {
      label: "Seu saldo no ranking",
      value: balance !== undefined ? formatTurings(balance) : "—",
      detail: username
        ? `Conectado como ${username}`
        : address
          ? "Carteira sem codinome de aluno"
          : "Conecte sua carteira para participar",
      icon: Award,
    },
  ];
  return (
    <section aria-label="Resumo da turma" className="grid gap-4 sm:grid-cols-3">
      {items.map(({ label, value, detail, icon: Icon }) => (
        <Card key={label} className="stat-card">
          <CardContent className="flex items-start justify-between gap-3 p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {label}
              </p>
              <p className="mt-3 break-all text-3xl font-semibold tracking-tight">
                {value}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <Icon className="size-4" />
            </span>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

export function ParticipationNotice() {
  const { address, connect, connecting, hasWallet } = useEthereum();
  const { snapshot, isRegistered, isAdmin } = useTuring();
  if (!address)
    return (
      <div className="notice notice-info flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2">
          <Wallet className="size-4 shrink-0" />
          {hasWallet
            ? "Conecte sua carteira para distribuir Turings."
            : "Use uma carteira Ethereum, como a MetaMask, para participar."}
        </p>
        <Button
          variant="outline"
          onClick={() => void connect()}
          disabled={connecting}
        >
          Conectar carteira <ArrowRight />
        </Button>
      </div>
    );
  if (snapshot && !isRegistered)
    return (
      <div className="notice notice-warning">
        {isAdmin
          ? "Você é proprietário e pode emitir Turings e controlar a votação. Para votar, sua carteira precisa estar cadastrada."
          : "Esta carteira não está registrada na turma. Você pode acompanhar o ranking, mas precisa usar uma carteira cadastrada para votar."}
      </div>
    );
  return null;
}

export function TuringForm({ mode }: { mode: "vote" | "issueToken" }) {
  const id = useId();
  const { address } = useEthereum();
  const { snapshot, readyToWrite, isRegistered, isAdmin, busy, execute } =
    useTuring();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const vote = mode === "vote";
  const students = (snapshot?.students ?? []).filter(
    (s) => !vote || !sameAddress(s.address, address),
  );
  const validName = students.some((s) => s.name === name) ? name : "";
  const disabled =
    !readyToWrite ||
    (vote ? !isRegistered || !snapshot?.votingEnabled : !isAdmin) ||
    busy;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await execute(mode, validName, quantity)) {
      setName("");
      setQuantity("1");
    }
  }
  return (
    <Card className="h-fit overflow-hidden">
      <CardHeader className="gap-3 border-b pb-5">
        <span
          className={`flex size-10 items-center justify-center rounded-xl ${vote ? "bg-secondary text-primary" : "bg-orange-50 text-orange-700"}`}
        >
          {vote ? (
            <Vote className="size-5" />
          ) : (
            <HandCoins className="size-5" />
          )}
        </span>
        <div>
          <CardTitle className="text-lg">
            {vote ? "Dê seu voto" : "Emitir Turings"}
          </CardTitle>
          <CardDescription className="mt-2 leading-relaxed">
            {vote
              ? "Escolha um colega e reconheça sua contribuição."
              : "Adicione Turings ao saldo de um aluno da turma."}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        <form onSubmit={submit} className="space-y-5">
          <fieldset
            disabled={disabled}
            className="space-y-5 disabled:opacity-60"
          >
            <div className="space-y-2">
              <Label htmlFor={`${id}-student`}>Codinome do aluno</Label>
              <NativeSelect
                id={`${id}-student`}
                required
                value={validName}
                onChange={(e) => setName(e.target.value)}
                className="w-full [&_select]:h-11"
                aria-describedby={`${id}-student-help`}
              >
                <NativeSelectOption value="" disabled>
                  Selecione um aluno
                </NativeSelectOption>
                {students.map((s) => (
                  <NativeSelectOption key={s.name} value={s.name}>
                    {s.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <p
                id={`${id}-student-help`}
                className="text-xs text-muted-foreground"
              >
                {vote
                  ? "Você e a professora não aparecem nesta lista."
                  : "Apenas alunos. A professora não aparece nesta lista."}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-quantity`}>Quantidade de Turings</Label>
              <div className="relative">
                <Input
                  id={`${id}-quantity`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  aria-describedby={`${id}-quantity-help`}
                  className="h-11 pr-16"
                />
                <span className="pointer-events-none absolute right-3 top-3 text-xs font-semibold text-muted-foreground">
                  TPS
                </span>
              </div>
              <p
                id={`${id}-quantity-help`}
                className="text-xs text-muted-foreground"
              >
                {vote
                  ? "1 ou 2 Turings por voto. Escolha um valor inteiro."
                  : "Informe um valor inteiro maior que zero."}
              </p>
            </div>
            <Button
              type="submit"
              disabled={disabled || !validName || !quantity}
              className="h-11 w-full"
            >
              {busy ? (
                <LoaderCircle className="animate-spin" />
              ) : vote ? (
                <Vote />
              ) : (
                <HandCoins />
              )}
              {busy
                ? "Transação em andamento…"
                : vote
                  ? "Confirmar voto"
                  : "Emitir Turings"}
              {!busy && <ArrowRight className="ml-auto" />}
            </Button>
          </fieldset>
        </form>
        <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
          {vote && snapshot && !snapshot.votingEnabled
            ? "A votação está encerrada. Aguarde a reabertura por um superusuário."
            : !readyToWrite || (vote && !isRegistered)
              ? vote
                ? "Conecte uma carteira cadastrada na rede do contrato."
                : "Conecte a carteira do proprietário ou da professora na rede do contrato."
              : "Você confirmará esta transação na sua carteira."}
        </p>
        {vote && (
          <div className="mt-5 rounded-xl bg-muted/65 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">
              Um voto faz a diferença.
            </p>
            Você pode votar uma vez em cada colega. A cada 10 votos, o contrato
            concede 1 Turing de bônus a você.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function Ranking() {
  const { snapshot, loading, refreshing, refresh, error, realtime } = useTuring();
  const { address, hasWallet } = useEthereum();
  const [search, setSearch] = useState("");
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
      <CardHeader className="gap-4 border-b pb-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="size-5 text-primary" />
              Ranking da turma
            </CardTitle>
            <CardDescription className="mt-2">
              Contribuições reconhecidas, Turing por Turing.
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
            Buscar codinome no ranking
          </Label>
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            id="ranking-search"
            placeholder="Buscar codinome…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 pl-9"
          />
        </div>
      </CardHeader>
      <CardContent className="px-0">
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
            <div className="max-h-[34rem] overflow-y-auto">
              <Table aria-label="Ranking dos alunos por saldo de Turings">
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="w-16 pl-5">Pos.</TableHead>
                    <TableHead>Aluno</TableHead>
                    <TableHead className="hidden md:table-cell">
                      Carteira
                    </TableHead>
                    <TableHead className="pr-5 text-right">Turings</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((s) => (
                    <TableRow
                      key={s.name}
                      className={
                        sameAddress(s.address, address) ? "bg-secondary/60" : ""
                      }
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
                        {sameAddress(s.address, address) && (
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
                          {formatTurings(s.balance)}
                        </span>
                        <span className="ml-1.5 text-[10px] text-muted-foreground">
                          TPS
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {filtered.length === 0 && (
              <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                Nenhum aluno encontrado.
              </p>
            )}
            <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span
                  className={`size-1.5 rounded-full ${error ? "bg-amber-500" : "bg-emerald-500"}`}
                />
                {error
                  ? "Exibindo a última leitura válida"
                  : realtime
                    ? "Atualização em tempo real por eventos"
                    : "Atualização manual · configure um RPC WebSocket para receber eventos"}
              </span>
              <span>
                Bloco {snapshot.block.toLocaleString("pt-BR")} ·{" "}
                {snapshot.updatedAt.toLocaleTimeString("pt-BR")}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function VotingControls() {
  const { execute, readyToWrite, busy, snapshot } = useTuring();
  return (
    <Card className="border-primary/15 bg-secondary/40">
      <CardContent className="flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ShieldCheck className="size-4 text-primary" />
            Controle da votação
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Abra ou encerre o recebimento de votos da turma. A emissão de
            Turings é independente da votação.
          </p>
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-xs text-muted-foreground"
          >
            {snapshot
              ? `Votação ${snapshot.votingEnabled ? "aberta" : "encerrada"}.`
              : "Consultando o estado da votação…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            className="h-10 px-4"
            disabled={!readyToWrite || busy}
            onClick={() => void execute("votingOn")}
          >
            <Vote />
            Abrir votação
          </Button>
          <Button
            variant="outline"
            className="h-10 px-4"
            disabled={!readyToWrite || busy}
            onClick={() => void execute("votingOff")}
          >
            <LockKeyhole />
            Encerrar votação
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading, snapshot } = useTuring();
  const { address, connect, connecting } = useEthereum();
  if (isAdmin) return <>{children}</>;
  return (
    <Card className="mx-auto my-8 max-w-xl">
      <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <LockKeyhole className="size-6" />
        </span>
        <h2 className="text-xl font-semibold">Área de superusuários</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {!address
            ? "Conecte a carteira do proprietário do contrato ou da professora para gerenciar a votação."
            : loading
              ? "Verificando as permissões da sua carteira…"
              : !snapshot
                ? "Aguarde a conexão com o contrato para verificar suas permissões."
                : "Sua carteira não é a proprietária do contrato nem a carteira da professora. A votação está disponível na página inicial."}
        </p>
        {!address && (
          <Button onClick={() => void connect()} disabled={connecting}>
            <Wallet />
            Conectar carteira
          </Button>
        )}
        <Link
          to="/"
          className="text-sm font-medium text-primary hover:underline"
        >
          Ir para votação e ranking{" "}
          <ArrowRight className="ml-1 inline size-4" />
        </Link>
      </CardContent>
    </Card>
  );
}
