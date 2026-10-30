import { sortByName } from "~/lib/natural-order";
/** Composição global: providers, navegação, avisos persistentes e um único Toaster. */
import {
  isRouteErrorResponse,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import {
  ArrowUpRight,
  Coins,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import type { Route } from "./+types/root";
import "./app.css";
import { EthereumProvider, useEthereum } from "~/components/EthereumContext";
import { TuringProvider, useTuring } from "~/components/TuringContext";
import { VotingStatus } from "~/components/voting-status";
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import { Toaster } from "~/components/ui/sonner";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  config,
  configurationError,
  sameAddress,
  shortAddress,
} from "~/lib/turing";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
];

function Navbar() {
  const { connect, reconnect, accounts, address, connecting, selectAccount } =
    useEthereum();
  const { isAdmin, username, wrongNetwork, snapshot, busy } = useTuring();
  // Somente contas autorizadas pelo provider entram no Select; codinomes são rótulos
  // derivados do snapshot, sem substituir o endereço completo usado como value.
  const accountOptions = sortByName(
    accounts.map((account) => {
      const student = snapshot?.students.find((user) =>
        sameAddress(user.address, account),
      );
      const name =
        snapshot && sameAddress(account, snapshot.teacher)
          ? snapshot.teacherName
          : (student?.name ??
            (sameAddress(account, snapshot?.owner ?? "")
              ? "Proprietário"
              : "Carteira"));
      return {
        value: account,
        name,
        label: `${name} · ${shortAddress(account)}`,
      };
    }),
  );
  return (
    <header className="border-b bg-background/95">
      <nav
        aria-label="Navegação principal"
        className="page-container flex min-h-20 flex-wrap items-center justify-between gap-3 py-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-xl"
            aria-label="Turing, início"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-white">
              <Coins className="size-5" />
            </span>
            turing<span className="text-primary">.</span>
          </NavLink>
          <VotingStatus />
        </div>
        <div className="order-3 flex w-full gap-6 text-sm font-medium sm:order-none sm:w-auto">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              isActive ? "nav-link active" : "nav-link"
            }
          >
            Votação e ranking
          </NavLink>
          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                isActive ? "nav-link active" : "nav-link"
              }
            >
              <ShieldCheck className="size-4" />
              Administração
            </NavLink>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {address && (
            <Badge
              render={<div />}
              variant="outline"
              className="h-10 gap-1 overflow-visible py-0 pl-3 pr-1"
            >
              <span
                className={`size-2 shrink-0 rounded-full ${wrongNetwork ? "bg-amber-500" : "bg-emerald-500"}`}
              />
              <Select<string>
                value={address}
                items={accountOptions}
                onValueChange={(account) => {
                  if (account) selectAccount(account);
                }}
                disabled={connecting || busy}
              >
                <SelectTrigger
                  aria-label="Selecionar conta ativa"
                  title={address}
                  className="border-0 bg-transparent px-2 text-xs data-[size=default]:h-9"
                >
                  <SelectValue>
                    <span className="hidden md:inline">
                      {username || (isAdmin ? "Proprietário" : "Carteira")}
                    </span>
                    <span className="font-mono text-xs">
                      {shortAddress(address)}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="end"
                  alignItemWithTrigger={false}
                  className="w-auto min-w-64 max-w-[calc(100vw-2rem)]"
                >
                  <SelectGroup>
                    <SelectLabel>
                      Contas autorizadas ({accounts.length})
                    </SelectLabel>
                    {accountOptions.map((account) => (
                      <SelectItem
                        key={account.value}
                        value={account.value}
                        label={account.label}
                        title={account.value}
                      >
                        <span className="font-medium">{account.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {shortAddress(account.value)}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Badge>
          )}
          <Button
            onClick={() => void (address ? reconnect() : connect())}
            disabled={connecting || busy}
            variant={address ? "outline" : "default"}
            className="h-10 px-4"
          >
            {connecting ? (
              <LoaderCircle className="animate-spin" />
            ) : address ? (
              <RefreshCw />
            ) : (
              <Wallet />
            )}{" "}
            {connecting
              ? "Conectando…"
              : address
                ? "Reconectar"
                : "Conectar carteira"}
          </Button>
        </div>
      </nav>
    </header>
  );
}

/** Problemas que exigem atenção contínua permanecem na página, em vez de sumir em toast. */
function Notices() {
  const wallet = useEthereum();
  const { error, wrongNetwork, refresh } = useTuring();
  return (
    <div className="space-y-3">
      {configurationError && (
        <div role="status" className="notice notice-warning">
          {configurationError}
        </div>
      )}
      {wallet.error && (
        <div role="alert" className="notice notice-error">
          {wallet.error}
        </div>
      )}
      {wrongNetwork && !configurationError && (
        <div
          role="alert"
          className="notice notice-warning flex flex-wrap items-center justify-between gap-3"
        >
          <span>
            Sua carteira está em outra rede. Selecione a rede de ID{" "}
            {config.chainId} para continuar.
          </span>
          <Button variant="outline" onClick={() => void wallet.switchNetwork()}>
            Trocar rede <ArrowUpRight />
          </Button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="notice notice-error flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button variant="outline" onClick={() => void refresh()}>
            Tentar novamente
          </Button>
        </div>
      )}
    </div>
  );
}

/** Documento HTML compartilhado entre SSR e hidratação do React Router. */
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  // TuringProvider consome a carteira: esta ordem de aninhamento é necessária.
  // Ambos ficam acima do Outlet; mudar de página não reinstala toda a conexão.
  // Toaster também é global para que os avisos continuem visíveis entre as rotas.
  return (
    <EthereumProvider>
      <TuringProvider>
        <Navbar />
        <main id="main" className="page-container space-y-6 py-8 sm:py-10">
          <Notices />
          <Outlet />
        </main>
        <Toaster />
        <footer className="page-container mt-6 flex flex-col justify-between gap-3 border-t py-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <span className="flex items-center gap-2">
            <Coins className="size-4" /> Turing · Reconhecimento que circula.
          </span>
          <span>
            Transações verificáveis na blockchain
            {config.chainId ? ` · Rede ${config.chainId}` : ""}
          </span>
          <a
            href="https://github.com/paulosergioamorim/ethereum_turing_dapp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir repositório do projeto no GitHub"
            title="GitHub"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="size-5"
              aria-hidden="true"
            >
              <path d="M12 .297C5.37 .297 0 5.67 0 12.297c0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.043-1.61-4.043-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.807 1.305 3.492.998.108-.776.418-1.305.762-1.605-2.665-.3-5.466-1.334-5.466-5.931 0-1.31.465-2.381 1.235-3.221-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.911 1.23 3.221 0 4.609-2.805 5.625-5.475 5.921.42.36.81 1.096.81 2.222 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          </a>
        </footer>
      </TuringProvider>
    </EthereumProvider>
  );
}

/** Falhas de renderização/rota; erros de RPC e transações são tratados nos contextos. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="page-container py-20">
      <h1 className="text-3xl font-semibold">
        {missing
          ? "Página não encontrada"
          : "Não foi possível carregar esta página"}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {missing
          ? "Confira o endereço ou volte para a votação."
          : "Recarregue a página para tentar novamente."}
      </p>
      <a href="/" className="mt-6 inline-block text-primary underline">
        Voltar para o início
      </a>
    </main>
  );
}
