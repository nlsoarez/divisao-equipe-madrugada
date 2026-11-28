const { extrairEvento, GRUPOS } = require('../comunicados-webhook');
const grupo = Object.keys(GRUPOS)[0];
const body = { event: 'messages.upsert', data: { key: { remoteJid: grupo, id: 'msg-1' }, messageTimestamp: 1800000000, message: { conversation: 'COP REDE INFORMA:\n🔴 INCIDENTE\n📝REC/RAL (Referência): RAL-123/2026\n📜Status: EM ANDAMENTO' } } };

test('usa horário real da mensagem e identifica grupo autorizado', () => {
  expect(extrairEvento(body, 1799999999000, 1800000001000)).toMatchObject({ id: 'msg-1', grupo, timestamp: 1800000000000, referencia: 'RAL-123/2026' });
});
test('ignora mensagem anterior à ativação e grupo não permitido', () => {
  expect(extrairEvento(body, 1800000000000, 1800000001000)).toBeNull();
  expect(extrairEvento({ ...body, data: { ...body.data, key: { ...body.data.key, remoteJid: 'outro@g.us' } } }, 1, 1800000001000)).toBeNull();
});
test('não substitui timestamp ausente pelo horário de processamento', () => {
  expect(extrairEvento({ ...body, data: { ...body.data, messageTimestamp: null } }, 1, 1800000001000)).toBeNull();
});
