// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const source = dirname(dirname(fileURLToPath(import.meta.url)));
it("pre-commit formata staged, preserva alterações parciais e ignora gerados e backend", () => {
  const root = mkdtempSync(join(tmpdir(), "turing-precommit-"));
  const frontend = join(root, "frontend");
  mkdirSync(join(frontend, "app/components/ui"), { recursive: true });
  mkdirSync(join(frontend, ".husky"));
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      env,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    });
  try {
    git("init", "--template=");
    git("config", "user.name", "Hook test");
    git("config", "user.email", "hook@example.invalid");
    writeFileSync(join(root, ".gitignore"), "node_modules/\n");
    writeFileSync(join(frontend, "package.json"), '{"type":"module"}\n');
    const file = join(frontend, "app/with space.ts");
    writeFileSync(file, "const base = 1;\n");
    git("add", ".");
    git("-c", "commit.gpgsign=false", "commit", "-m", "fixture");
    symlinkSync(
      join(source, "node_modules"),
      join(frontend, "node_modules"),
      "dir",
    );
    for (const path of [
      "lint-staged.config.mjs",
      ".prettierignore",
      ".husky/pre-commit",
    ])
      copyFileSync(join(source, path), join(frontend, path));
    writeFileSync(file, "const base=2\n");
    writeFileSync(
      join(frontend, "app/components/ui/generated.ts"),
      "export const generated=1\n",
    );
    writeFileSync(join(root, "backend.ts"), "const outside=2\n");
    git("add", "frontend/app", "backend.ts");
    writeFileSync(file, "const base=2\n// unstaged\n");
    execFileSync("sh", [join(frontend, ".husky/pre-commit")], {
      cwd: root,
      env,
      stdio: "pipe",
    });
    expect(git("show", ":frontend/app/with space.ts")).toBe(
      "const base = 2;\n",
    );
    expect(readFileSync(file, "utf8")).toBe("const base = 2;\n// unstaged\n");
    expect(git("show", ":frontend/app/components/ui/generated.ts")).toBe(
      "export const generated=1\n",
    );
    expect(git("show", ":backend.ts")).toBe("const outside=2\n");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 20_000);
