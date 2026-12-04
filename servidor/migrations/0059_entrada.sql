-- Caixa de entrada do DeepNux: o que o celular manda fica aqui só até o computador baixar (no máximo 7 dias).
CREATE TABLE IF NOT EXISTS entrada_itens (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  pronto INTEGER NOT NULL DEFAULT 0,
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS entrada_itens_usuario ON entrada_itens (usuario, criado);
CREATE TABLE IF NOT EXISTS entrada_pedacos (
  item TEXT NOT NULL,
  n INTEGER NOT NULL,
  c INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  dados TEXT NOT NULL,
  PRIMARY KEY (item, n, c)
);
