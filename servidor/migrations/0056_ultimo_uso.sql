-- Último uso: batimento do app aberto com acesso liberado. É diferente de "ultimo" (qualquer contato com o servidor).
ALTER TABLE dispositivos ADD COLUMN usado INTEGER NOT NULL DEFAULT 0;
