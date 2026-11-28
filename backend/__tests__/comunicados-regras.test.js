const { aplicarEvento, remover } = require('../comunicados-regras');
const evento = (timestamp, extra = {}) => ({ referencia: 'RAL-757796/2026', timestamp, id: `msg-${timestamp}`, grupo: 'g1', campos: { cidade: 'Brasília' }, ...extra });

test('cria e atualiza preservando campos ausentes e reunindo grupos', () => {
  const inicial = aplicarEvento(null, evento(10));
  const atualizado = aplicarEvento(inicial, evento(20, { grupo: 'g2', campos: { status: 'Acionado' } }));
  expect(atualizado.campos).toEqual({ cidade: 'Brasília', status: 'Acionado' });
  expect(atualizado.grupos).toEqual(['g1', 'g2']);
});
test('ignora evento duplicado ou fora de ordem', () => {
  const inicial = aplicarEvento(null, evento(20));
  expect(aplicarEvento(inicial, evento(10))).toEqual(inicial);
  expect(aplicarEvento(inicial, evento(20))).toEqual(inicial);
});
test('encerramento elimina conteúdo e impede reativação antiga', () => {
  const fechado = aplicarEvento(aplicarEvento(null, evento(10)), evento(20, { encerrado: true }));
  expect(fechado.ativo).toBe(false);
  expect(fechado.campos).toBeUndefined();
  expect(aplicarEvento(fechado, evento(15))).toEqual(fechado);
});
test('remoção permite nova mensagem posterior, mas não anterior', () => {
  const removido = remover(aplicarEvento(null, evento(10)), 30);
  expect(aplicarEvento(removido, evento(20))).toEqual(removido);
  expect(aplicarEvento(removido, evento(40)).ativo).toBe(true);
});
test('encerramento desconhecido não gera incidente ativo', () => {
  expect(aplicarEvento(null, evento(10, { encerrado: true })).ativo).toBe(false);
});
