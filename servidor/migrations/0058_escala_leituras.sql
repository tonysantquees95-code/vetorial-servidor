-- Escala Inteligente: quantas fotos de escala cada coordenador leu por dia (só a contagem; a foto nunca é guardada).
CREATE TABLE IF NOT EXISTS escala_leituras (
  usuario TEXT NOT NULL,
  dia TEXT NOT NULL,            -- AAAA-MM-DD no fuso de Brasília
  usos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, dia)
);
