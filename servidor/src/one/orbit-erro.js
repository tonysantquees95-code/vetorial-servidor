// Erro das rotas do Orbit (separado para a ponte usar sem import circular).
export class ErroOrbit extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.name = "ErroOrbit";
    this.status = status;
    this.codigo = codigo;
  }
}
