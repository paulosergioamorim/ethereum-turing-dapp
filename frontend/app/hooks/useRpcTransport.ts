import { JsonRpcProvider, WebSocketProvider } from "ethers";
import { useCallback, useEffect, useState } from "react";
import { config, configurationError } from "~/lib/turing";
export function useRpcTransport() {
  const [rpc, setRpc] = useState<JsonRpcProvider | WebSocketProvider | null>(
    null,
  );
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [connectionError, setConnectionError] = useState("");
  useEffect(() => {
    // Executado apenas no cliente, onde a API WebSocket existe, e ao reconectar.
    if (configurationError) return;
    setConnectionError("");
    if (config.wsRpcUrl) {
      const socket = new WebSocket(config.wsRpcUrl);
      const provider = new WebSocketProvider(socket, undefined, {
        // Sem cache temporário de chamadas: importante quando blocos locais avançam rápido.
        cacheTimeout: -1,
      });
      let disposed = false;
      let leavingPage = false;
      let disconnectTimer: ReturnType<typeof setTimeout> | undefined;
      const onPageHide = () => {
        // F5/navegação fecha o socket normalmente, sem constituir uma falha do app.
        leavingPage = true;
        clearTimeout(disconnectTimer);
      };
      const onPageShow = (event: PageTransitionEvent) => {
        // Uma página restaurada pelo cache do navegador pode trazer um socket fechado.
        if (event.persisted && !disposed) {
          leavingPage = false;
          setConnectionVersion((version) => version + 1);
        }
      };
      const onDisconnect = () => {
        if (disposed || leavingPage || disconnectTimer !== undefined) return;
        // O navegador pode fechar o WS antes de emitir pagehide durante o reload.
        // Uma pequena tolerância evita o flash do aviso e reúne error + close.
        disconnectTimer = setTimeout(() => {
          disconnectTimer = undefined;
          if (disposed || leavingPage) return;
          setConnectionError(
            "A conexão de eventos foi interrompida. Tente novamente para reconectar.",
          );
        }, 300);
      };
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("pageshow", onPageShow);
      socket.addEventListener("close", onDisconnect);
      socket.addEventListener("error", onDisconnect);
      setRpc(provider);
      return () => {
        disposed = true;
        clearTimeout(disconnectTimer);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        socket.removeEventListener("close", onDisconnect);
        socket.removeEventListener("error", onDisconnect);
        void provider.destroy();
      };
    }
    if (!config.rpcUrl) return;
    const provider = new JsonRpcProvider(config.rpcUrl, undefined, {
      cacheTimeout: -1,
    });
    setRpc(provider);
    return () => {
      provider.destroy();
    };
  }, [connectionVersion]);
  const reconnect = useCallback(() => setConnectionVersion((v) => v + 1), []);
  return { rpc, connectionError, reconnect };
}
