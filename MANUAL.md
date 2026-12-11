# Manual — Servidor da Vetorial Tech

> Escrito para a Vetorial Tech. Não contém segredos: só diz ONDE ficam. Visão de todos os apps: Manual da Vetorial Tech (Drive).

Servidor único (Cloudflare Worker + banco D1 + R2) e o site vetorial.tech.

## Onde fica cada coisa
- `servidor/src/index.js`: porta de entrada. Módulos: `id/` (Vetorial ID), `loja/` (planos, teste grátis, cobrança, webhooks), `dev/` (Painel Dev: avisos, assinaturas, visitas, manual), `feedback/`, `atualizacao.js` (mapa app→repositório→tag), `baixar.js`, `ci/` (entrega a chave de assinatura ao GitHub), `ia/`, `voxix/`, `vortex/`, `drive/`, `vindex/`, `financas/`, `pdf/`, `agenda/`, `meusite/`, `catalogo/`, `panfleto/`, `ferramentas/`, `sitevitrine/`.
- `servidor/migrations/` (0001 a 0049): mudanças do banco, só para frente. `servidor/wrangler.toml`: liga banco, armazenamento e tarefas de 10 em 10 minutos.
- `servidor/teste/`: testes (incl. `seguranca.test.mjs` com ataques simulados). `site/`: o site. `scripts/montar-demo*.mjs`: demos da home. `teste-visual/`: site em 7 tamanhos.
- `.github/workflows/servidor.yml`: testa e publica o Worker (se um teste falha, nada sobe).

## Regras
- App novo: acrescentar em `feedback/dados.js` (APPS), `atualizacao.js`, `dev/github.js` (PROJETOS) e `ci/assinatura.js` (REPOS_PERMITIDOS).
- Segredos só nos Secrets do GitHub e no Cloudflare; nunca no código.


## Como voltar atrás se algo quebrar
- No GitHub: aba **Actions** mostra o fluxo vermelho; **Code › Commits** mostra o commit culpado; abra o commit e toque em **⋯ › Revert** (cria um commit novo que desfaz o anterior).
- O número da versão sempre sobe: a versão boa volta como número novo, nunca se republica um número antigo.
- Banco de dados e dados dos usuários não voltam com o código (migrações só andam para frente).

## Movimentações importantes
Uma linha por mudança que valha lembrar (a mais nova em cima). O Painel Dev também mostra os últimos commits automaticamente.

| Data | O que mudou | Onde |
| --- | --- | --- |
| 2026-12-10 | Leitura da foto da Escala mais rápida: foto de até 1800 px; a IA lê primeiro cabeçalho e nomes e depois as linhas em grupos de 4, ao mesmo tempo, com nova tentativa por grupo (grupo perdido vira "?") | `servidor/src/escala/foto.js` (`lerEmEtapas`), `site/escala/foto.js` |
| 2026-12-09 | Página `/enviar/` para mandar texto, link e arquivos do celular à Caixa de entrada (só o dono; sem instalar nada) | `site/enviar/` |
| 2026-12-04 | Caixa de entrada do DeepNux (`/entrada`, só o dono): 25 MB por arquivo, 100 MB na fila, vence em 7 dias; migração 0062 | `servidor/src/entrada/`, `src/id/apagar.js` |
| 2026-12-09 | VibeMusic Hub cadastrado (projeto no Painel Dev, atalhos /vibemusic, /vibemusic/linux e /vibemusic/appimage; lê as versões do repositório vibemusic-hub, tags v1.N com vibemusic-hub.deb e vibemusic-hub.AppImage) | `dev/github.js`, `atualizacao.js`, `atalhos.js`, `feedback/dados.js` |
| 2026-12-09 | VetorTools sem o PDFácil (que vive só em `/pdf/`); abas novas CalcFácil (calculadora científica sem eval), PreçoCerto, EtiquetaFácil (PDF A4 de preço/endereço), RachaConta e SenhaForte. Cabeçalho e menu de baixo iguais em TODAS as páginas do site (`cabecalho.css`, mesmo markup em cada página); correção dos botões do PesoZero no PC (grade dentro de grade) | `site/vetortools/index.html`, `site/cabecalho.css`, `teste-visual/config.mjs` |
| 2026-12-09 | Brazzuca online em todos os jogos (Dominó, Truco, Vira Cor, Memória, Jong, Forca, Caça-palavras, Sudoku, Encaixa Números, Paciência) com mesas de 2 a 4 pessoas (Dominó de 4 joga em duplas), chat escrito com filtro (link, telefone, e-mail e palavrão viram •••; 120 caracteres; 1,5 s entre mensagens), bloquear e denunciar (3 pessoas diferentes em 24 h = 24 h de silêncio; denúncia vira aviso `denuncia` no Painel Dev). Três modelos de mesa: `alterna`, `vez`, `livre` e `corrida`. Migração 0061 (`bz_bloqueios`, `bz_denuncias`, colunas `visto2`/`visto3` e `silenciado`). Nenhuma chave nova | `servidor/src/brazzuca/` (`mesa.js`, `chat.js`, `online.js`), `servidor/src/id/apagar.js` |
| 2026-12-07 | PesoZero aceita foto do Android sem tipo informado (antes era ignorada sem aviso) e mostra mensagem quando o celular não entrega arquivo ou a foto é HEIC | `site/vetortools/index.html` (`addFiles`) |
| 2026-12-07 | Teste de nomes também ignora as pastas que a publicação baixa (`venus-core`, `voxix`, `vindex`, `brazzuca-src`): era o que ainda derrubava o deploy | `servidor/teste/nomes.test.mjs` |
| 2026-12-07 | Teste de nomes do servidor ignora pastas baixadas pela publicação (`demo-src`, `site/app`, `site/pdf`, `site/demo`): cada repositório de origem tem o seu próprio teste | `servidor/teste/nomes.test.mjs` |
| 2026-12-07 | Ícone novo do VetorTools no padrão da suíte (tile escuro, caixa de ferramentas neon com V, chave e chave de fenda, selo GRÁTIS, animação leve): `icone-vetortools.svg` (animado) e `.png` (512); cabeçalho da página usa o mesmo ícone | `site/icone-vetortools.*`, `site/vetortools/index.html` |
| 2026-12-07 | Publicação do site voltou a passar: `assinar.js` tinha variável quebrada pela troca de nome; teste novo `servidor/teste/site-sintaxe.test.mjs` confere a sintaxe de todo script do site; cenário `home-sem-baixar` no lugar dos antigos de baixar | `site/assinar.js`, `servidor/teste/`, `teste-visual/config.mjs` |
| 2026-12-06 | VetorTools ganha ícone de caixa de ferramentas e selo "Grátis": cabeçalho da página, cartão em `gratis.html` e primeiro item do menu "Grátis" em todas as páginas | `site/icone-vetortools.svg`, `site/vetortools/`, `site/gratis.html`, `<nav>` de cada página |
| 2026-12-06 | Teste `nomes.test.mjs`: barra nome antigo em texto visível (roda com os outros testes e na publicação) | `servidor/teste/nomes.test.mjs`, `nomes.permitidos.json` |
| 2026-12-06 | "Mayvis AI Vitrine" passa a ser "Mayvis Vitrine" em todo o site, páginas públicas e testes | `site/vitrine/`, `servidor/src/{catalogo,sitevitrine,meusite}/` |
| 2026-12-06 | Nova página VetorTools em `/vetortools/` (abas PDFácil, PesoZero, PapelPronto, TextoLimpo; abre no PDFácil, que mostra `/pdf/` dentro; login pelo Vetorial ID). Corrigido o acento quebrado em "PDFácil" | `site/vetortools/`, teste visual `vetortools` |
| 2026-12-06 | Nomes visíveis trocados: Vindexial → Vlop Clean, Vortexial → RoyalHub, "Vindexial PDF" → PDFácil (endereços, arquivos e chaves internas não mudaram) | `site/`, `servidor/src/`, testes |
| 2026-12-05 | Brazzuca (jogos de mesa): download, atualização, assinatura, login "brazzuca", Painel Dev e versão web em /brazzuca/ | atualizacao.js, atalhos.js, ci/assinatura.js, dev/github.js, id/conta.js, servidor.yml |
| 2026-12-04 | Escala: casa em branco no horário principal; escala pronta pode entrar como a vigente, com erros em vermelho, para ajustar | site/escala/app.js |
| 2026-12-04 | Site não promete mais resposta automática no WhatsApp (volta só com a API oficial) | `site/index.html`, `conta.html`, `aprender.html` |
| 2026-12-04 | Escala: o coordenador pode mudar o horário de saída (no cadastro da pessoa ou só em um dia) | site/escala/ajustes.js |
| 2026-12-04 | Aetheris: Painel Dev, atalhos de download e chave de assinatura liberada para o repositório dele | atualizacao.js, atalhos.js, dev/github.js, ci/assinatura.js |
| 2026-12-04 | Painel Dev: falha do Dependabot não marca mais o app como "Build falhou" nem gera aviso | `servidor/src/dev/github.js` (`ehDoDependabot`) |
| 2026-12-04 | Escala: botão Sugerir ajustes na aba Alertas (aplica só o que for aprovado, com desfazer) | `site/escala/sugerir.js` |
| 2026-12-04 | Escala: domingo de folga por pessoa (1 por mês ou intercalado, como folga a mais ou não) e tour de configuração em 5 passos | `site/escala/ajustes.js`, `site/escala/tour.js` |
| 2026-12-03 | Escala Inteligente: 2 folgas em toda semana (segunda a domingo), inclusive na primeira semana que começa no meio e depois de remover uma ausência; as folgas podem ser separadas | site/escala/app.js, site/escala/ajustes.js |
| 2026-12-03 | Escala Inteligente: até 3 horários por pessoa; saída calculada pela entrada (EC 141/2026: 42h em 5x2 de 16/12/2026, 40h de 16/12/2027); hora extra; ausências por período que passam de uma escala para a outra; folgas de Natal e Ano Novo | site/escala/ajustes.js, site/escala/app.js |
| 2026-12-04 | Escala: excluir a escala do mês (equipe e regras ficam) e importar duas escalas seguidas de uma vez | site/escala/app.js |
| 2026-12-04 | Escala por foto: o período vem dos dias e letras da semana do cabeçalho, não do título; dá para corrigir o primeiro dia na revisão | servidor/src/escala/foto.js, site/escala/foto.js |
| 2026-12-03 | Escala Inteligente: leitura da escala por foto ou PDF, com revisão antes de importar (5 por dia por conta) | servidor/src/escala/foto.js, migração 0058, site/escala/foto.js |
| 2026-12-03 | Escala com nome "Vetorial Escala Inteligente", ícone de calendário com o V e botão Instalar (atalho na tela inicial) | site/escala (manifest.webmanifest, icone.*) |
| 2026-12-03 | Escala para o mural: imprimir, PDF ou JPEG em A4 deitado, formato de planilha, semanas separadas, fim de semana e feriado marcados, legenda | site/escala/imprimir.js |
| 2026-12-03 | Escala sem equipe de exemplo (começa importando ou cadastrando), edição livre de turno/horário/troca, folga/falta/atestado com sugestão de cobertura, enviar/copiar acesso e redefinir senha | site/escala (app.js, conta.js) |
| 2026-12-03 | Escala: o mês segue o ciclo da empresa (ex.: dia 16 ao dia 15), escolhido em Regras ou na importação; guia de primeiro acesso com botão Ajuda | site/escala, servidor/src/escala/rotas.js (campo `corte`) |
| 2026-12-03 | Páginas de produtos com o topo da Mayvis AI (logo menor e Instagram) e o ícone animado de cada app no alto | site/produto.css, site/{vindexial,vortexial,vyntenial,vixial,voxix}.html |
| 2026-12-03 | Escala Inteligente com login: coordenador pelo Vetorial ID e colaborador com usuário e senha criados pelo coordenador; escala liberada guardada no servidor | servidor/src/escala, migração 0057, site/escala (app.js = coordenador, conta.js = entrada e colaborador) |
| 2026-12-03 | Download para Linux (.deb) do Vindexial e do DeepNux: atalhos /vindex/linux e /deepnux, atualização vindex-linux e vynx-linux | atalhos.js, atualizacao.js, dev/github.js, site/vindexial.html, conta |
| 2026-12-03 | Escala Inteligente publicada em /escala/ (versão de teste: dados só no navegador, equipe de exemplo, sem Vetorial ID ainda) | site/escala |
| 2026-12-03 | Valenial AI passou a se chamar Mayvis AI ("Ei Valen" continua) | site, servidor e painel ao vivo |
| 2026-12-03 | Caixa da web (ramo `caixa-web`): `GET /loja/caixa/produtos` e `POST /loja/caixa/venda` (baixa estoque, venda repetida não conta duas vezes, vai ao Vyntenial); canal "Caixa (balcão)" no financeiro | `servidor/src/loja/` (`caixa.js`, `rotas.js`, `bi.js`) |
| 2026-12-02 | Nomes finais no site (Valenial AI, Vindexial, Vortexial, Vixial, Vyntenial, DeepNux); páginas novas com redirecionamento das antigas; bloqueio dos apps leva a assinar.html | `site/`, `servidor/src` |
| 02/12/2026 | Data única das ofertas (teste grátis e lançamento até o fim de 16/12); prazos do site em `prazos.js`; contraste da vitrine e espaço no rodapé | `site/`, `servidor/src/loja/lojas.js` |
| 02/12/2026 | Backup do banco deixa o R2 (não assinado): a cópia criptografada vai para uma release do repositório privado `backup-banco`, apagada após 30 dias. Segredos: `BACKUP_FRASE` e `BACKUPS_GITHUB_TOKEN`. | `.github/workflows/backup-banco.yml` |
| 02/12/2026 | Nomes definitivos do catálogo no site e no servidor (só o que o cliente lê): Vênus → **Valenial AI** ("Ei Valen"), Vindex → **Vindexial**, Velox → **Vixial**, Vyntem → **Vyntenial**, Vynx/V-Space OS → **DeepNux**, Vortex → **Vortexial**; Voxix segue. Páginas novas: `vindexial.html`, `vixial.html`, `vyntenial.html`, `vortexial.html` (os endereços antigos redirecionam). Ficam como estavam por dentro, para não quebrar os apps instalados: chaves (`venus`, `vindex`…), rotas da API, nomes de arquivos/instaladores e dos repositórios. Pendente nos repositórios dos apps: nome, abertura e textos dentro de cada app. |
| 02/12/2026 | Bloqueio total e assinatura: sem teste nem plano, o login dos apps pagos (Vênus, Vindex) responde 402 com o motivo (`teste_acabou`, `assinatura_vencida`, `sem_plano`) e o endereço `assinar` (sem abrir sessão nem gastar vaga de aparelho). A página `site/assinar.html` mostra o motivo com Assinar/Sair, a escolha da forma de pagamento (Pix/débito, cartão mensal, InfinitePay), confirma o pagamento, agradece e manda entrar de novo. O pagamento conferido na API do gateway agora libera o acesso sozinho (sem código 2FA). O aviso volta ao site via `retorno` (só vetorial.tech). Apps de Android/Windows precisam abrir o `assinar` ao receber o 402 (código no Venus-core, só leitura aqui). Apps grátis (Vyntem, Velox, Vortex) não são bloqueados. |
| 02/12/2026 | Modo claro/escuro (botão ☀/☾) na home, Suíte, criador de sites e Vindex PDF: segue o tema do aparelho até a pessoa escolher; a escolha fica salva (chave `vt-tema`) e vale em todas as páginas. Arquivos: `site/tema.js`, `site/tema.css`; o Vindex PDF lê a mesma chave. Também: celular simulado com perguntas dentro, prévia de catálogo com preços nos 5 ramos, criador/Suíte/Vindex PDF no visual claro. |
| 30/11/2026 | Nova home focada na Vênus (fundo claro, ametista e âmbar), demonstração simulada e página Suíte Vetorial; preço normal da suíte passa de R$ 70 para R$ 69,90 (quem já assina por R$ 70 não muda) | `site/`, `servidor/src/loja/assinatura.js` |
| 30/11/2026 | Painel Dev: nomes dos projetos atualizados; Voxix e V-Space Launcher arquivados (fora dos builds, alertas e widget); teste do laboratório não pinta o Vexperyon; último uso com acesso e fim do teste nos usuários (migração 0056) | `servidor/src/dev/`, `servidor/src/id/rotas.js` |
| 29/11/2026 | Resumo dos builds para o widget do Pixo (`GET /dev/widget`), com chave própria de 30 dias que só lê esse resumo (`/dev/widget/chave`; guarda só o hash) | `servidor/src/dev/widget.js`, `dev/rotas.js` |
| 2026-11-29 | Vexperyon com app próprio: atualização, Painel Dev, atalhos `/vexperyon/android` e `/windows`, painel com atualização por dentro; a chave de assinatura dele só sai para o fluxo `app.yml` | `ci/assinatura.js`, `atualizacao.js`, `vexperyon/painel.js` |
| 29/11/2026 | Menu trocado pelo padrão da suíte (modelo: Painel Dev, `barra.css`): grupos, Ir para, item encaixado no trilho de atalhos | menu |
| 29/11/2026 | Painel do Vexperyon: botão Testar (só administrador; precisa do segredo `VEXPERYON_ACTIONS_TOKEN`: token fine-grained só do repositório vexperyon, permissão Actions de leitura e escrita), PDF para o Claude montado no aparelho e visual padrão da suíte | `servidor/src/vexperyon/`, `servidor.yml` |
| 2026-11-29 | Instagram da Vetorial Tech: fila com aprovação, publicação (foto, Reels, story) e métricas pela API oficial; token cifrado | `servidor/src/dev/instagram.js`, migração `0055`, rotas `/dev/instagram*` |
| 2026-11-29 | Apagar conta com cobrança automática: a mensagem agora manda pedir o cancelamento por e-mail (igual aos Termos). O sistema só consulta a cobrança: quem cancela no Mercado Pago é o administrador. | `servidor/src/id/conta.js` |
| 2026-11-29 | **Site novo da Vetorial Tech** no ar (`site/index.html`, `home.css`, `home.js`): modelos de site, suíte, planos (Vênus, Suíte, Vindex) e janela de download. A "Vênus Vitrine" saiu dos menus (os sites antigos continuam em `/vitrine/`). Conta ganhou "Meu site". Termos e privacidade falam da pausa e dos 90 dias. | `site/`, `teste-visual/` |
| 2026-11-29 | Emojis das páginas do site trocados por ícones de traço (Lucide, licença em site/icones-lucide-LICENCA.txt). |
| 2026-11-29 | Fontes no próprio servidor, texto de cancelamento alinhado e identificação de quem vende no criador. |
| 2026-11-29 | Criador de sites de verdade (/criar/): 5 modelos, salva na conta, publica em /m/nome só depois da entrada na Vênus, pausa sem assinatura e guarda o projeto por 90 dias. Sites antigos (/s/, /w/) não mudam | `site/criar/`, `src/criador/`, migração 0054 |
| 2026-11-29 | Os 7 dias passam a contar da primeira entrada na Vênus/Vindex; Vortex sai dos planos pagos | `loja/lojas.js`, `id/conta.js`, `loja/assinatura.js`, migração 0053 |
| 28/11/2026 | Pós-venda dos 60 dias: o Painel Dev guarda quando o lojista assinou e avisa a hora de enviar as mensagens do dia seguinte, dia 7 e dia 50 (o servidor não envia nada ao lojista) | `servidor/src/dev/acompanhamento.js` |
| 2026-11-28 | Cortesia da Vênus por 60 dias: só o administrador libera, por conta, depois do pagamento da montagem. Uma vez por conta, sem cobrança automática, não conta como assinante. | `servidor/src/dev/cortesia.js`, migração 0052 |
| 2026-11-28 | Apagar conta (LGPD): a própria pessoa apaga em Minha conta (senha + a palavra APAGAR). Corrigido: a exclusão antiga do Painel Dev deixava para trás loja, clientes da agenda, site, catálogo, links e comunidades. Com cobrança automática ou plano pago ativo, não apaga | `servidor/src/id/apagar.js`, `POST /id/apagar-conta`, `site/conta.html` |
| 2026-11-28 | Velocidade: índices no banco, tempo limite em todo serviço de fora e imagens do site em WebP (bem mais leves). Chamada nova a serviço externo usa `comPrazo` (o teste cobra). | `servidor/migrations/0051_indices_velocidade.sql`, `servidor/src/prazo.js`, `servidor/teste/desempenho.test.mjs`, `site/*.webp` |
| 2026-11-28 | Backup do banco mudou: sai do anexo do GitHub e vai criptografado para o bucket privado `venus-backups` (R2), apagado após 30 dias. A saída do wrangler fica escondida (a exportação imprime um link do banco sem criptografia). Falta ativar o R2, dar ao token a permissão de R2 e criar a `BACKUP_FRASE`. | `.github/workflows/backup-banco.yml`, `servidor/teste/backup-banco.test.mjs` |
| 2026-11-28 | Vexperyon: painel em `/vexperyon` com login de administrador e histórico real das rodadas (a página não tem dados; tudo vem de `/dev/*` depois do login). Botão Testar e envio em PDF ainda desligados. | `servidor/src/vexperyon/painel.js` |
| 2026-11-28 | Vexperyon: recebe as capturas do laboratório (identidade do GitHub, só o repositório vexperyon), guarda 3 rodadas por app e só o administrador lê. Conta @teste.invalid não abre o Drive. | `servidor/src/vexperyon/`, migração 0050 |
| 2026-11-27 | Backup semanal do banco D1, criptografado (gpg), como artefato por 30 dias. Precisa do segredo `BACKUP_FRASE`; sem ele o fluxo falha de propósito. | `.github/workflows/backup-banco.yml` |
| 2026-11-27 | Aviso no Painel Dev quando o Mercado Pago está ligado mas falta `MERCADOPAGO_WEBHOOK_SECRET` (some sozinho quando o segredo entra). | `servidor/src/dev/alertas.js` (`verificarConfiguracao`) |
| 2026-11-27 | Backup criptografado das chaves de assinatura dos APKs (frase só do dono; restaurar nunca sobrescreve chave existente). Painel Dev › Cofre › Backup das chaves dos APKs. Servidor e Desejo de Intimidade entraram no Painel Dev. | `servidor/src/dev/backup.js`, `dev/rotas.js`, `dev/github.js` |
| 2026-11-27 | Manual criado | `MANUAL.md` |
