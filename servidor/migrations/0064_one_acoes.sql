-- Registro das ações da Mayvis no Vetorial One (issue #6 do vetorial-one).
-- Só o essencial para auditoria: qual ação, de onde, com que risco e no que deu.
-- Nada de texto livre da pessoa, token ou conteúdo de repositório.
CREATE TABLE IF NOT EXISTS one_acoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL,
  dispositivo TEXT NOT NULL DEFAULT '',
  acao TEXT NOT NULL,
  superficie TEXT NOT NULL,
  risco TEXT NOT NULL,
  origem TEXT NOT NULL,
  resultado TEXT NOT NULL,
  confirmado INTEGER NOT NULL DEFAULT 0,
  alvo TEXT NOT NULL DEFAULT '',
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS one_acoes_usuario ON one_acoes (usuario, criado);
