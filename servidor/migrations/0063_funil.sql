-- Funil de cadastro: só números somados por dia, etapa e origem. Nada de e-mail, IP, conta, navegador ou cookie.
CREATE TABLE IF NOT EXISTS funil_diario (
  dia TEXT NOT NULL,
  etapa TEXT NOT NULL,
  origem TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, etapa, origem)
);
