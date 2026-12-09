-- Brazzuca: mesas de até 4 pessoas, chat escrito com bloqueio, denúncia e silêncio automático.
ALTER TABLE bz_mesas ADD COLUMN visto2 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bz_mesas ADD COLUMN visto3 INTEGER NOT NULL DEFAULT 0;
-- depois de 3 pessoas diferentes denunciarem em 24 h, o chat da pessoa fica mudo até este instante
ALTER TABLE bz_perfis ADD COLUMN silenciado INTEGER NOT NULL DEFAULT 0;

-- quem bloqueou quem: não vê o chat, não recebe pedido nem convite e não cai na mesma mesa
CREATE TABLE IF NOT EXISTS bz_bloqueios (
  usuario TEXT NOT NULL,
  bloqueado TEXT NOT NULL,
  criado INTEGER NOT NULL,
  PRIMARY KEY (usuario, bloqueado)
);
CREATE INDEX IF NOT EXISTS bz_bloqueios_bloqueado ON bz_bloqueios (bloqueado);

-- denúncia de mensagem: guarda o trecho denunciado para a Vetorial Tech revisar (aviso no Painel Dev)
CREATE TABLE IF NOT EXISTS bz_denuncias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  de TEXT NOT NULL,
  contra TEXT NOT NULL,
  contra_nome TEXT NOT NULL,
  mesa TEXT NOT NULL,
  jogo TEXT NOT NULL,
  texto TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bz_denuncias_contra ON bz_denuncias (contra, criado);
CREATE INDEX IF NOT EXISTS bz_denuncias_de ON bz_denuncias (de, criado);
