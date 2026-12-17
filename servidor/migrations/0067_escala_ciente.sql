-- Escala Inteligente: quando o colaborador confirmou que viu a escala liberada (zera a cada liberação).
ALTER TABLE escala_acessos ADD COLUMN ciente INTEGER NOT NULL DEFAULT 0;
