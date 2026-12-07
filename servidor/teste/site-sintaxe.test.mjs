// Barra script do site com erro de sintaxe (ex.: nome de variável quebrado por troca de nome em massa).
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "site");
const PULAR = new Set(["demo", "pdf", "fontes", "node_modules"]);

function arquivos(pasta, saida = []) {
  for (const n of readdirSync(pasta)) {
    if (PULAR.has(n)) continue;
    const p = join(pasta, n);
    if (statSync(p).isDirectory()) arquivos(p, saida);
    else if (/\.(js|mjs)$/.test(n) && !/\.min\./.test(n)) saida.push(p);
  }
  return saida;
}

test("todo script .js/.mjs do site tem sintaxe válida", () => {
  const falhas = [];
  for (const f of arquivos(raiz)) {
    const mod = f.endsWith(".mjs") ? "--input-type=module" : null;
    const r = spawnSync(process.execPath, mod ? [mod, "--check"] : ["--check", f], mod ? { input: readFileSync(f, "utf8"), encoding: "utf8" } : { encoding: "utf8" });
    if (r.status !== 0) falhas.push(`${f}: ${(r.stderr || "").split("\n").slice(0, 3).join(" ")}`);
  }
  assert.deepEqual(falhas, []);
});
