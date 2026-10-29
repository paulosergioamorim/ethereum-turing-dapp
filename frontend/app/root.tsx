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
import { Button } from "~/components/ui/button";
import { Badge } from "~/components/ui/badge";
import { config, configurationError, shortAddress } from "~/lib/turing";

function Navbar() {
  const { connect, reconnect, address, connecting } = useEthereum();
  const { isAdmin, username, wrongNetwork } = useTuring();
  return (
    <header className="border-b bg-background/95">
      <nav
        aria-label="Navegação principal"
        className="page-container flex min-h-20 flex-wrap items-center justify-between gap-3 py-4"
      >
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
              variant="outline"
              className="h-10 gap-2 px-3"
              title={address}
            >
              <span
                className={`size-2 rounded-full ${wrongNetwork ? "bg-amber-500" : "bg-emerald-500"}`}
              />
              <span className="hidden md:inline">
                {username || (isAdmin ? "Proprietário" : "Carteira")}
              </span>
              <span className="font-mono text-xs">{shortAddress(address)}</span>
            </Badge>
          )}
          <Button
            onClick={() => void (address ? reconnect() : connect())}
            disabled={connecting}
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

function Notices() {
  const wallet = useEthereum();
  const { error, wrongNetwork, transaction, refresh } = useTuring();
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
      {transaction.phase !== "idle" && (
        <div
          role={transaction.phase === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`notice ${transaction.phase === "error" ? "notice-error" : transaction.phase === "success" ? "notice-success" : "notice-info"}`}
        >
          <p className="flex items-center gap-2">
            {["signing", "mining"].includes(transaction.phase) && (
              <LoaderCircle className="size-4 shrink-0 animate-spin" />
            )}
            {transaction.message}
          </p>
          {transaction.hash && (
            <p className="mt-2 break-all font-mono text-xs">
              Transação: {transaction.hash}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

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
  return (
    <EthereumProvider>
      <TuringProvider>
        <Navbar />
        <main id="main" className="page-container space-y-6 py-8 sm:py-10">
          <Notices />
          <Outlet />
        </main>
        <footer className="page-container mt-6 flex flex-col justify-between gap-3 border-t py-6 text-xs text-muted-foreground sm:flex-row">
          <span className="flex items-center gap-2">
            <Coins className="size-4" /> Turing PS · Reconhecimento que circula.
          </span>
          <span>
            Transações verificáveis na blockchain
            {config.chainId ? ` · Rede ${config.chainId}` : ""}
          </span>
        </footer>
      </TuringProvider>
    </EthereumProvider>
  );
}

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
