import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Instalações de produção, CI e arquivos sem Git não precisam de hooks locais.
if (
  process.env.HUSKY !== "0" &&
  process.env.NODE_ENV !== "production" &&
  !process.env.CI
) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  if (existsSync(resolve(root, ".git"))) {
    process.chdir(root);
    const { default: husky } = await import("husky");
    const error = husky("frontend/.husky");
    if (error) throw new Error(error);
  }
}
