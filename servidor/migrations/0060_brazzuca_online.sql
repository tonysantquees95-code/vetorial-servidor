-- Brazzuca online: apelido próprio, amigos, convites e mesas em dupla (Velha, Damas, Xadrez...).
-- Mesa = uma linha com o estado inteiro em JSON; cada jogada usa `versao` para dois celulares não se pisarem.
CREATE TABLE IF NOT EXISTS bz_perfis (
  usuario TEXT PRIMARY KEY,
  apelido TEXT NOT NULL,
  chave TEXT NOT NULL UNIQUE,   -- apelido em minúsculas, para não repetir "Ana" e "ana"
  criado INTEGER NOT NULL,
  visto INTEGER NOT NULL DEFAULT 0
);

-- pedido de amizade: de -> para; vira 'amigos' quando a outra pessoa aceita
CREATE TABLE IF NOT EXISTS bz_amigos (
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pedido',
  criado INTEGER NOT NULL,
  PRIMARY KEY (de, para)
);
CREATE INDEX IF NOT EXISTS bz_amigos_para ON bz_amigos (para);

CREATE TABLE IF NOT EXISTS bz_mesas (
  codigo TEXT PRIMARY KEY,
  jogo TEXT NOT NULL,
  estado TEXT NOT NULL,
  versao INTEGER NOT NULL DEFAULT 1,
  atualizado INTEGER NOT NULL,
  visto0 INTEGER NOT NULL DEFAULT 0,
  visto1 INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS bz_mesas_atualizado ON bz_mesas (atualizado);

-- convite para uma mesa, só entre amigos; some quando a pessoa entra, recusa ou passa 1 hora
CREATE TABLE IF NOT EXISTS bz_convites (
  codigo TEXT NOT NULL,
  para TEXT NOT NULL,
  de TEXT NOT NULL,
  de_nome TEXT NOT NULL,
  jogo TEXT NOT NULL,
  criado INTEGER NOT NULL,
  PRIMARY KEY (codigo, para)
);
CREATE INDEX IF NOT EXISTS bz_convites_para ON bz_convites (para);
