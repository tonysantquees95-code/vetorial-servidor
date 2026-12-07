-- Mistério no Boteco (Brazzuca): uma linha por sala; o estado inteiro da partida fica em JSON.
-- Sala some sozinha depois de um dia sem jogada (limpeza diária).
CREATE TABLE IF NOT EXISTS misterio_salas (
  codigo TEXT PRIMARY KEY,
  estado TEXT NOT NULL,
  versao INTEGER NOT NULL DEFAULT 1,
  atualizado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS misterio_salas_atualizado ON misterio_salas (atualizado);
