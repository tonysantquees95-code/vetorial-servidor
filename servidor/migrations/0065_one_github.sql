-- GitHub de cada pessoa no Forge do Vetorial One (issue #16 do vetorial-one).
-- O token fica cifrado com o cofre do servidor; nunca sai do Worker.
CREATE TABLE IF NOT EXISTS one_github (
  usuario TEXT PRIMARY KEY,
  login TEXT NOT NULL,
  cofre TEXT NOT NULL,
  escolhidos TEXT NOT NULL DEFAULT '[]',
  criado INTEGER NOT NULL,
  atualizado INTEGER NOT NULL
);
-- "state" do OAuth: uso único, ligado à conta, vale 10 minutos.
CREATE TABLE IF NOT EXISTS one_github_estado (
  estado TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  criado INTEGER NOT NULL
);
