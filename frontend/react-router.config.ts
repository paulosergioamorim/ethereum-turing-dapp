import type { Config } from "@react-router/dev/config";

export default {
  // SSR permanece ativo. Carteira, localStorage e sockets são inicializados em
  // useEffect no cliente, depois da hidratação, para não depender de window no servidor.
  ssr: true,
} satisfies Config;
