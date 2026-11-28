const { interpretarComunicado } = require('../comunicados-parser');

const mensagem = `COP REDE INFORMA:
🔴 ROMPIMENTO DE FIBRA REDE EMPRESARIAL
💥 Impacto: REC RAL 6
⚠️Grupo: CLUSTER CENTRO OESTE
🌎Cidade: BRASILIA
📝REC/RAL (Referência): RAL-757796/2026
✍🏼Designação (Referência): CABO OPTICO
📜Status: EQUIPE ACIONADA
ESCALONADO COORDENADOR LUCAS
⌛Previsão:
🕕Horário Fechamento:`;

test('identifica comunicado e extrai referência, cidade e status', () => {
  expect(interpretarComunicado(mensagem)).toMatchObject({ referencia: 'RAL-757796/2026', cidade: 'BRASILIA', status: 'EQUIPE ACIONADA', encerrado: false });
});
test('reconhece encerramento explícito e não pelo emoji verde isolado', () => {
  expect(interpretarComunicado(mensagem.replace('EQUIPE ACIONADA', 'ENCERRADO')).encerrado).toBe(true);
  expect(interpretarComunicado(mensagem.replace('🔴', '🟢')).encerrado).toBe(false);
});
test('ignora mensagem sem referência operacional', () => {
  expect(interpretarComunicado('COP REDE INFORMA: teste')).toBeNull();
});
test('não elimina escalonamentos anteriores quando não há escalonamento novo', () => {
  expect(interpretarComunicado(mensagem.replace('ESCALONADO COORDENADOR LUCAS\n', ''))).not.toHaveProperty('escalonamentos');
});
test('não fecha por texto adicional após ENCERRADO no status', () => {
  expect(interpretarComunicado(mensagem.replace('EQUIPE ACIONADA', 'ENCERRADO PARCIALMENTE')).encerrado).toBe(false);
});
test('reconhece encerramento por data e horário válidos', () => {
  expect(interpretarComunicado(mensagem.replace('Horário Fechamento:', 'Horário Fechamento: 27/11/2026 - 21:30')).encerrado).toBe(true);
});
test('não encerra com data de fechamento inválida', () => {
  expect(interpretarComunicado(mensagem.replace('Horário Fechamento:', 'Horário Fechamento: 31/02/2026 - 25:00')).encerrado).toBe(false);
});
test('reconhece outro tipo de ocorrência com campos opcionais vazios', () => {
  const texto = 'cop rede informa:\n🟡 Falha de energia\nREC/RAL (Referencia): rec 55 / 2026\nCidade:\nStatus: Em andamento';
  expect(interpretarComunicado(texto)).toMatchObject({ referencia: 'REC-55/2026', tipo: 'Falha de energia', encerrado: false });
});
