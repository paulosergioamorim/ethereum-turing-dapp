import { type RouteConfig, index, route } from "@react-router/dev/routes";

// Rotas públicas de navegação. A carteira conectada define o conteúdo permitido em /admin.
export default [
  index("routes/home.tsx"),
  route("admin", "routes/admin.tsx"),
] satisfies RouteConfig;
