-- Criador de sites da Vênus (os 5 modelos). Um projeto por conta do Vetorial ID; o endereço público é /m/<nome>.
-- Os sites antigos (/s/ e /w/) continuam nas tabelas deles.
CREATE TABLE IF NOT EXISTS sites_criados (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL UNIQUE,
  slug TEXT UNIQUE,
  dados TEXT NOT NULL,
  no_ar TEXT NOT NULL DEFAULT '',
  visitas INTEGER NOT NULL DEFAULT 0,
  criado INTEGER NOT NULL,
  atualizado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sites_criados_fotos (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  tipo TEXT NOT NULL,
  dados TEXT NOT NULL,
  criado INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sites_criados_fotos ON sites_criados_fotos (usuario);
-- Quando a conta entrou na Vênus de verdade (app, Windows ou Vênus web). Só então o site pode ir ao ar.
ALTER TABLE usuarios ADD COLUMN entrou_venus INTEGER NOT NULL DEFAULT 0;
-- Contas de antes desta regra que já tinham uma sessão da Vênus e não estavam com o teste guardado.
UPDATE usuarios SET entrou_venus = criado
 WHERE EXISTS (SELECT 1 FROM sessoes s WHERE s.usuario = usuarios.id AND s.app IN ('venus', 'venus-windows', 'venus-ios'))
   AND NOT EXISTS (SELECT 1 FROM lojas l WHERE l.id = usuarios.loja AND l.teste_pendente = 1);
