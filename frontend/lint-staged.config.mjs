import { dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const frontend = dirname(fileURLToPath(import.meta.url));

export default function formatStaged(files) {
  const targets = files.filter((file) => {
    const path = relative(frontend, file).split(sep).join("/");
    return (
      !path.startsWith("../") &&
      !path.startsWith("app/components/ui/") &&
      !path.startsWith(".react-router/") &&
      !path.startsWith("build/") &&
      !path.startsWith(".fallow/") &&
      path !== "pnpm-lock.yaml" &&
      /\.(?:[cm]?[jt]sx?|jsonc?|css|md|ya?ml)$/.test(path)
    );
  });
  return targets.length
    ? [
        `pnpm exec prettier --write -- ${targets.map((file) => JSON.stringify(file)).join(" ")}`,
      ]
    : [];
}
