-- Escala Inteligente: uma escala por coordenador (conta do Vetorial ID) e o acesso de cada colaborador.
CREATE TABLE escalas (
  usuario TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  dados TEXT NOT NULL DEFAULT '',
  publicado TEXT NOT NULL DEFAULT '',
  versao INTEGER NOT NULL DEFAULT 0,
  atualizado INTEGER NOT NULL
);
CREATE TABLE escala_acessos (
  usuario TEXT NOT NULL,
  emp TEXT NOT NULL,
  login TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  provisoria INTEGER NOT NULL DEFAULT 1,
  token TEXT NOT NULL DEFAULT '',
  expira INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, emp),
  UNIQUE (usuario, login)
);
CREATE INDEX idx_escala_acessos_token ON escala_acessos (token);
