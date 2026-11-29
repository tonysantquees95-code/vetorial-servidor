-- Os 7 dias passam a contar da primeira entrada na Vênus (ou no Vindex), e não da criação da conta.
-- teste_pendente = 1: conta com direito ao teste que ainda não entrou. Contas antigas ficam em 0 (nada muda para elas).
ALTER TABLE lojas ADD COLUMN teste_pendente INTEGER NOT NULL DEFAULT 0;
