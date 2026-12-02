/** Componentes das duas páginas. Consomem contextos, sem abrir assinaturas próprias. */
import {
  ArrowRight,
  Award,
  Coins,
  LockKeyhole,
  ShieldCheck,
  Users,
  Vote,
  Wallet,
} from "lucide-react";
import { Link } from "react-router";
import { useEthereum } from "~/components/EthereumContext";
import { useTuring } from "~/components/TuringContext";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { formatTurings, sameAddress } from "~/lib/turing";

export function PageHeading({ admin = false }: { admin?: boolean }) {
  const { isAdmin } = useTuring();
  return (
    <section className="flex flex-wrap items-end justify-between gap-6 pb-2">
      <div>
        <p className="eyebrow mb-4 flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-primary" />
          {admin ? "ÁREA DE GESTÃO" : "PROJETOS DA TURMA"}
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
              Bons projetos merecem
              <br />
              um pouco de <span className="text-primary">Turing.</span>
            </>
          )}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {admin
            ? "Emita Turings, gerencie a votação e acompanhe os resultados da turma em um só lugar."
            : "Vote nas propostas de projetos dos seus colegas com Turings e acompanhe o ranking da turma."}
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

/** Métricas do mesmo snapshot usado pelo ranking, mantendo bloco e saldos coerentes. */
export function Stats() {
  const { snapshot, username } = useTuring();
  const { address } = useEthereum();
  // Ausência do aluno produz "—"; saldo real zero continua sendo exibido como 0.
  const balance = snapshot?.students.find((student) =>
    sameAddress(student.address, address),
  )?.balance;
  const items = [
    {
      label: "Alunos no ranking",
      value: snapshot
        ? snapshot.students.length.toString().padStart(2, "0")
        : "—",
      detail: "Uma turma, muitos projetos",
      icon: Users,
    },
    {
      label: "Turings da turma",
      value: snapshot
        ? formatTurings(
            snapshot.students.reduce((sum, s) => sum + s.balance, 0n),
            snapshot.decimals,
          )
        : "—",
      detail: "Soma dos saldos dos alunos",
      icon: Coins,
    },
    {
      label: "Seu saldo no ranking",
      value:
        balance !== undefined && snapshot
          ? formatTurings(balance, snapshot.decimals)
          : "—",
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

/** Distingue falta de conexão, falta de cadastro e proprietário sem codinome. */
export function ParticipationNotice() {
  const { address, connect, connecting, hasWallet } = useEthereum();
  const { snapshot, isRegistered, isAdmin } = useTuring();
  if (!address)
    return (
      <div className="notice notice-info flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2">
          <Wallet className="size-4 shrink-0" />
          {hasWallet
            ? "Conecte sua carteira para votar nos projetos."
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

export { Ranking } from "./ranking";
export { TuringForm } from "./turing-form";
export { UpdateUserForm } from "./update-user-form";

/** Só envia comandos; o estado exibido volta da cadeia pelo mesmo snapshot global. */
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
            disabled={
              !readyToWrite || busy || snapshot?.votingEnabled !== false
            }
            onClick={() => void execute("votingOn")}
          >
            <Vote />
            Abrir votação
          </Button>
          <Button
            variant="outline"
            className="h-10 px-4"
            disabled={!readyToWrite || busy || snapshot?.votingEnabled !== true}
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

/** Guarda de apresentação. O adminGuard Solidity continua obrigatório para autorizar a ação. */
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
