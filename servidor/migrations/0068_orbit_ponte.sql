-- Ponte do Orbit (fase 1): arquivos e área de transferência entre o celular e o PC da MESMA conta,
-- cifrados de ponta a ponta. O servidor guarda só a chave pública de cada aparelho, o envelope
-- (a chave da conta cifrada para o aparelho aprovado) e os pedaços já cifrados. Tudo some ao ser
-- recebido ou em 24 h. A chave da conta nunca chega aqui.
CREATE TABLE IF NOT EXISTS one_ponte (
  usuario TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  chave TEXT NOT NULL,
  aprovado INTEGER NOT NULL DEFAULT 0,
  envelope TEXT,
  criado INTEGER NOT NULL,
  PRIMARY KEY (usuario, dispositivo)
);
CREATE TABLE IF NOT EXISTS one_arquivos (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  pronto INTEGER NOT NULL DEFAULT 0,
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS one_arquivos_usuario ON one_arquivos (usuario, criado);
CREATE TABLE IF NOT EXISTS one_pedacos (
  arquivo TEXT NOT NULL,
  usuario TEXT NOT NULL,
  n INTEGER NOT NULL,
  c INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  dados TEXT NOT NULL,
  PRIMARY KEY (arquivo, n, c)
);
ALTER TABLE one_envios ADD COLUMN arquivo TEXT;
