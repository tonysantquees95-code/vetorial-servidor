// Enviar ao DeepNux: página para o celular mandar texto, link e arquivos à Caixa de entrada (rotas /entrada do servidor).
// Só o administrador consegue (o servidor confere). Sem innerHTML: tudo entra por textContent.
(function () {
  var API = (window.VENUS && window.VENUS.api) || "";
  var CHAVE = "enviar.token";
  var MAX = 25 * 1024 * 1024;
  var $ = function (id) { return document.getElementById(id); };
  var mesmaOrigem = false;
  try { mesmaOrigem = location.origin === new URL(API).origin; } catch (e) { /* ok */ }

  function token() { try { return localStorage.getItem(CHAVE) || (mesmaOrigem ? localStorage.getItem("vid_token") : "") || ""; } catch (e) { return ""; } }
  function guardar(t) { try { if (t) localStorage.setItem(CHAVE, t); else { localStorage.removeItem(CHAVE); } } catch (e) { /* sem armazenamento */ } }
  function tela() { var t = token(); $("entrar").hidden = !!t; $("envio").hidden = !t; }

  function linha(texto, classe) {
    var li = document.createElement("li");
    li.textContent = texto; if (classe) li.className = classe;
    $("lista").insertBefore(li, $("lista").firstChild);
    return li;
  }
  function marcar(li, texto, classe) { li.textContent = texto; li.className = classe; }

  async function chamar(metodo, caminho, corpo, tipo) {
    var h = { authorization: "Bearer " + token() };
    if (tipo) h["content-type"] = tipo;
    var r = await fetch(API + caminho, { method: metodo, headers: h, body: corpo });
    var d = {};
    try { d = await r.json(); } catch (e) { /* sem corpo */ }
    if (r.status === 401) { guardar(""); tela(); throw new Error("Sua entrada venceu. Entre de novo."); }
    if (!r.ok) throw new Error((d && d.error) || ("Erro " + r.status));
    return d;
  }

  async function enviar(nome, tipo, bytes) {
    var li = linha("Enviando " + nome + "…");
    try {
      if (!bytes.length) throw new Error("vazio");
      if (bytes.length > MAX) throw new Error("passa de 25 MB");
      var item = await chamar("POST", "/entrada/itens", JSON.stringify({ nome: nome, tipo: tipo, bytes: bytes.length }), "application/json");
      var parte = item.parte, total = Math.ceil(bytes.length / parte);
      for (var n = 1; n <= total; n++) {
        li.textContent = "Enviando " + nome + " (" + n + "/" + total + ")…";
        await chamar("PUT", "/entrada/itens/" + item.id + "/parte/" + n, bytes.subarray((n - 1) * parte, Math.min(bytes.length, n * parte)), "application/octet-stream");
      }
      await chamar("POST", "/entrada/itens/" + item.id + "/concluir");
      marcar(li, "Enviado: " + nome, "ok");
    } catch (e) {
      marcar(li, nome + ": " + (e && e.message ? e.message : "não consegui enviar"), "erro");
    }
  }

  function entrar() {
    var j = window.open(API + "/id?plataforma=web&nome=" + encodeURIComponent("Enviar ao DeepNux"), "vetorial-id", "width=460,height=720");
    if (!j) { linha("O navegador bloqueou a janela de entrada. Permita e toque de novo.", "erro"); return; }
    var origem; try { origem = new URL(API).origin; } catch (e) { return; }
    function ouvir(e) {
      if (e.origin !== origem) return;
      var tk = e.data && e.data.vetorialId;
      if (typeof tk === "string" && tk) { guardar(tk); window.removeEventListener("message", ouvir); try { j.close(); } catch (x) { /* ok */ } tela(); }
    }
    window.addEventListener("message", ouvir);
  }

  $("btn-entrar").addEventListener("click", entrar);
  $("btn-sair").addEventListener("click", function () { guardar(""); try { localStorage.removeItem("vid_token"); } catch (e) { /* ok */ } tela(); });
  $("btn-texto").addEventListener("click", async function () {
    var campo = $("texto"), t = campo.value.trim();
    if (!t) return;
    var ehLink = /^https?:\/\/\S+$/.test(t);
    var b = $("btn-texto"); b.disabled = true;
    await enviar(ehLink ? "link.txt" : "texto.txt", ehLink ? "link" : "texto", new TextEncoder().encode(t));
    campo.value = ""; b.disabled = false;
  });
  $("btn-arquivos").addEventListener("click", async function () {
    var campo = $("arquivos"), b = $("btn-arquivos");
    var lista = Array.prototype.slice.call(campo.files || []);
    if (!lista.length) return;
    b.disabled = true;
    for (var i = 0; i < lista.length; i++) {
      var f = lista[i];
      if (f.size > MAX) { linha(f.name + ": passa de 25 MB", "erro"); continue; }
      await enviar(f.name, "arquivo", new Uint8Array(await f.arrayBuffer()));
    }
    campo.value = ""; b.disabled = false;
  });
  tela();
})();
