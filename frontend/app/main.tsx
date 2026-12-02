/** Entrada da SPA: monta o roteador no cliente. Não há servidor nem renderização no servidor. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "./app.css";
import App, { NotFound, RootErrorBoundary } from "./root";
import Admin from "./routes/admin";
import Home from "./routes/home";

// A carteira conectada define o conteúdo permitido em /admin; as rotas são públicas.
const router = createBrowserRouter(
  [
    {
      path: "/",
      Component: App,
      ErrorBoundary: RootErrorBoundary,
      children: [
        { index: true, Component: Home },
        { path: "admin", Component: Admin },
        { path: "*", Component: NotFound },
      ],
    },
  ],
  // Respeita o subcaminho definido em `base` no vite.config.ts.
  { basename: import.meta.env.BASE_URL },
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
