-- Orbit do Vetorial One: aparelhos com o One ou o Marvin abertos e envios entre eles.
-- O envio é só link https ou texto curto, some ao ser recebido ou em 24 h.
CREATE TABLE IF NOT EXISTS one_aparelhos (
  usuario TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  tipo TEXT NOT NULL,
  nome TEXT NOT NULL,
  visto INTEGER NOT NULL,
  PRIMARY KEY (usuario, dispositivo)
);
CREATE TABLE IF NOT EXISTS one_envios (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  tipo TEXT NOT NULL,
  conteudo TEXT NOT NULL,
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS one_envios_para ON one_envios (usuario, para, criado);
