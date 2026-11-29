// Vexperyon: botão "Testar" do painel. Pede ao GitHub para rodar o laboratório de UM app.
// Só o administrador chega aqui (rotas /dev, depois de exigirAdmin). A chave VEXPERYON_ACTIONS_TOKEN é separada
// do GITHUB_TOKEN (que continua só de leitura), vale só no repositório vexperyon com a permissão Actions,
// fica no Worker e nunca aparece em resposta, log ou página.
import { ErroLoja } from "../loja/lojas.js";
import { comPrazo } from "../prazo.js";

export const APPS_TESTAVEIS = ["vindex", "venus", "vortex", "velox", "voxix", "vyntem", "vspace", "drive", "vetogoshi"]; // iguais aos do laboratorio.yml
const ENDERECO = "https://api.github.com/repos/tonysantquees95-code/vexperyon/actions/workflows/laboratorio.yml/dispatches";

export const situacaoDoTeste = (env) => ({ pronto: !!env.VEXPERYON_ACTIONS_TOKEN, apps: APPS_TESTAVEIS });

export async function pedirTeste(env, dados, buscar = fetch) {
  const app = String(dados?.app ?? "");
  if (!APPS_TESTAVEIS.includes(app)) throw new ErroLoja(400, "app_invalido", "Esse app não está na lista de testes.");
  if (!env.VEXPERYON_ACTIONS_TOKEN) throw new ErroLoja(503, "sem_chave", "Falta cadastrar a chave que permite iniciar testes.");
  let r;
  try {
    r = await comPrazo(ENDERECO, {
      method: "POST",
      headers: { authorization: `Bearer ${env.VEXPERYON_ACTIONS_TOKEN}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "venus-servidor", "x-github-api-version": "2022-11-28" },
      body: JSON.stringify({ ref: "main", inputs: { app } }),
    }, 15000, buscar);
  } catch {
    throw new ErroLoja(502, "github_sem_resposta", "O GitHub não respondeu. Confira em alguns minutos se o teste começou antes de pedir de novo.");
  }
  if (r.status === 204 || r.status === 200) return { ok: true, app };
  // o corpo da resposta do GitHub não é repassado
  if (r.status === 401 || r.status === 403 || r.status === 404) throw new ErroLoja(502, "chave_recusada", "O GitHub recusou a chave de testes. Ela pode ter vencido ou estar sem a permissão Actions no repositório vexperyon.");
  throw new ErroLoja(502, "github_recusou", `O GitHub não aceitou o pedido (${r.status}).`);
}
