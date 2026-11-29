-- Instagram da própria Vetorial Tech (@vetorial_tech): uma conta e uma fila com aprovação, no Painel Dev.
CREATE TABLE IF NOT EXISTS vt_instagram_conta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  dados TEXT NOT NULL,           -- token cifrado (AES-GCM, CHAVE_COFRE)
  arroba TEXT NOT NULL DEFAULT '',
  renovado INTEGER NOT NULL,
  atualizado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS vt_instagram_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL DEFAULT '',  -- identificador no pacote da semana (evita importar duas vezes)
  tipo TEXT NOT NULL,            -- foto | reels | story
  midia TEXT NOT NULL,
  legenda TEXT NOT NULL DEFAULT '',
  quando INTEGER,
  status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho | aprovado | enviando | processando | publicando | publicado | erro | conferir | cancelado
  conteiner TEXT NOT NULL DEFAULT '',
  ig_id TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  erro TEXT NOT NULL DEFAULT '',
  tentativas INTEGER NOT NULL DEFAULT 0,
  metricas TEXT NOT NULL DEFAULT '{}',
  metricas_em INTEGER NOT NULL DEFAULT 0,
  publicado_em INTEGER,
  criado INTEGER NOT NULL,
  atualizado INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vt_ig_ref ON vt_instagram_posts (ref) WHERE ref <> '';
CREATE INDEX IF NOT EXISTS idx_vt_ig_fila ON vt_instagram_posts (status, quando);
