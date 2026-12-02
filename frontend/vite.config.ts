import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // SPA estática: Tailwind processa os estilos e o build sai em dist/.
  plugins: [tailwindcss(), react()],
  resolve: {
    // Reutiliza o alias ~/* de tsconfig.json, sem duplicar caminhos neste arquivo.
    tsconfigPaths: true,
  },
});
