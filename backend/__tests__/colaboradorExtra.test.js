const { adicionar } = require('../../js/colaborador-extra');

test('inclui extra apenas no dia informado e atualiza a contagem', () => {
  const dia = { trabalhando: ['Ana'], ausentes: [], numPessoas: 1 };
  expect(adicionar(dia, '  Igor Silva  ').ok).toBe(true);
  expect(dia.trabalhando).toEqual(['Ana', 'Igor Silva']);
  expect(dia.numPessoas).toBe(2);
});

test('recusa nome vazio ou pessoa já presente ou ausente', () => {
  const dia = { trabalhando: ['Ana'], ausentes: [{ nome: 'Igor' }] };
  expect(adicionar(dia, ' ').ok).toBe(false);
  expect(adicionar(dia, 'ana').ok).toBe(false);
  expect(adicionar(dia, 'igor').ok).toBe(false);
});
