-- Identidade da loja na vitrine pública: cor de apoio e logo enviado pela própria loja (imagem pequena em base64).
ALTER TABLE lojas ADD COLUMN cor_apoio TEXT NOT NULL DEFAULT '';
ALTER TABLE lojas ADD COLUMN logo_dados TEXT NOT NULL DEFAULT '';
