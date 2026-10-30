import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // Tailwind processa os estilos; React Router gera as entradas e os tipos das rotas.
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    // Reutiliza o alias ~/* de tsconfig.json, sem duplicar caminhos neste arquivo.
    tsconfigPaths: true,
  },
});
