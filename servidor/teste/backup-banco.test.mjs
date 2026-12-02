// O fluxo de backup roda num repositório PÚBLICO: o histórico de execuções qualquer pessoa lê.
// Aqui o script do fluxo roda de verdade, com um wrangler de mentira que se comporta como o real
// (a exportação do D1 IMPRIME um link para baixar o banco sem criptografia).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, chmodSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fluxo = readFileSync(new URL("../../.github/workflows/backup-banco.yml", import.meta.url), "utf8");
const FRASE = "frase-de-teste-bem-longa-123";

function script() {
  const blocos = [...fluxo.matchAll(/^( +)run: \|\n((?:\1 .*\n|\n)+)/gm)];
  assert.equal(blocos.length, 1, "o backup tem um passo só de script");
  return blocos[0][2].replace(new RegExp(`^${blocos[0][1]}  `, "gm"), "");
}

const FALSO = `#!/usr/bin/env bash
shift 2   # --yes wrangler@4
echo "$*" >> "$REGISTRO"
case "$*" in
  "d1 export"*) echo "You can also download your export from the following URL manually: https://link-assinado.example/dump.sql?X-Amz-Signature=abc"
     echo "https://link-assinado.example/erro" >&2
     while [ $# -gt 0 ]; do [ "$1" = --output ] && echo "INSERT INTO contas VALUES('cliente@exemplo.com');" > "$2"; shift; done
     [ "$CASO" = export-falha ] && exit 1; exit 0;;
  *) echo "comando inesperado: $*" >&2; exit 9;;
esac
`;

const GH_FALSO = `#!/usr/bin/env bash
echo "gh $*" >> "$REGISTRO"
case "$1 $2" in
  "api repos/"*) [ "$CASO" = sem-acesso ] && { echo "ERRO https://segredo.example" >&2; exit 1; }; [ "$CASO" = publico ] && echo false || echo true;;
  "release view") exit 1;;
  "release create") [ "$CASO" = envio-falha ] && { echo "ERRO https://segredo.example" >&2; exit 1; }; cp "$4" "$ENVIADO"; echo "https://segredo.example/release";;
  "release list") printf 'venus-2000-01-01\\nvenus-2999-01-01\\noutra-coisa\\n';;
  "release delete") exit 0;;
  *) echo "comando inesperado: $*" >&2; exit 9;;
esac
`;

function rodar(caso, frase = FRASE) {
  const dir = mkdtempSync(join(tmpdir(), "bkp-"));
  const bin = mkdtempSync(join(tmpdir(), "bkp-bin-"));
  writeFileSync(join(bin, "npx"), FALSO); chmodSync(join(bin, "npx"), 0o755);
  writeFileSync(join(bin, "gh"), GH_FALSO); chmodSync(join(bin, "gh"), 0o755);
  const registro = join(bin, "chamadas.txt"), enviado = join(bin, "enviado.gpg");
  writeFileSync(registro, "");
  const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script()], {
    cwd: dir, encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, BACKUP_FRASE: frase, GH_TOKEN: caso === "sem-token" ? "" : "token-de-teste", DESTINO: "dono/backup-banco", CASO: caso, REGISTRO: registro, ENVIADO: enviado, RUNNER_TEMP: dir },
  });
  return { codigo: r.status, log: r.stdout + r.stderr, chamadas: readFileSync(registro, "utf8"), sobras: readdirSync(dir), enviado };
}

const semVazamento = (r) => assert.doesNotMatch(r.log, /https?:\/\/|cliente@exemplo|frase-de-teste/);

test("backup do banco: nada de anexo no GitHub, que em repositório público qualquer um baixa", () => {
  assert.doesNotMatch(fluxo, /upload-artifact|actions\/cache|git push/);
  assert.match(fluxo, /DESTINO: tonysantquees95-code\/backup-banco\n/);
  for (const l of fluxo.match(/gh release \w+.*$/gm)) assert.match(l, /-R "\$DESTINO"/);
});

test("backup do banco: envia só o arquivo criptografado ao repositório privado e não imprime link, dado nem frase", () => {
  const r = rodar("ok");
  assert.equal(r.codigo, 0, r.log);
  semVazamento(r);
  assert.match(r.chamadas, /gh release create venus-\S+ \S+\.sql\.gpg -R dono\/backup-banco/);
  assert.match(r.chamadas, /gh release delete venus-2000-01-01 /);
  assert.doesNotMatch(r.chamadas, /delete (venus-2999|outra-coisa)/);
  const aberto = execFileSync("gpg", ["--batch", "--quiet", "--passphrase", FRASE, "--pinentry-mode", "loopback", "--decrypt", r.enviado], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  assert.match(aberto, /cliente@exemplo/);
  assert.doesNotMatch(readFileSync(r.enviado, "latin1"), /cliente@exemplo/);
  assert.deepEqual(r.sobras.filter((n) => n.includes("venus")), [], "nenhuma cópia fica na máquina");
});

for (const caso of ["sem-token", "sem-acesso", "publico"]) {
  test(`backup do banco: falha ANTES de exportar quando o destino não está seguro (${caso})`, () => {
    const r = rodar(caso);
    assert.notEqual(r.codigo, 0, r.log);
    assert.doesNotMatch(r.chamadas, /d1 export|release create/);
    semVazamento(r);
  });
}

test("backup do banco: envio que falha não apaga cópias antigas", () => {
  const r = rodar("envio-falha");
  assert.notEqual(r.codigo, 0);
  assert.doesNotMatch(r.chamadas, /release delete/);
  semVazamento(r);
});

test("backup do banco: exportação que falha não vaza o link e apaga o arquivo aberto", () => {
  const r = rodar("export-falha");
  assert.notEqual(r.codigo, 0);
  assert.doesNotMatch(r.chamadas, /release create/);
  semVazamento(r);
  assert.deepEqual(r.sobras.filter((n) => n.includes("venus")), []);
});

test("backup do banco: sem frase (ou frase curta) falha de propósito, sem tocar no banco", () => {
  for (const f of ["", "curta"]) {
    const r = rodar("ok", f);
    assert.notEqual(r.codigo, 0);
    assert.equal(r.chamadas, "");
  }
});
