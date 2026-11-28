const { criarServico } = require('../comunicados-servico');

test('não processa eventos quando monitoramento não está ativado', async () => {
  const db = { select: jest.fn().mockResolvedValue([{ iniciado_em: null }]), rpc: jest.fn() };
  await criarServico(db).receber({ data: { key: { remoteJid: '120363421483823721@g.us' } } });
  expect(db.select).toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});

test('repassa ao banco evento válido com o horário de envio', async () => {
  const db = { select: jest.fn().mockResolvedValue([{ iniciado_em: '2026-01-01T00:00:00Z' }]), rpc: jest.fn().mockResolvedValue(true) };
  const payload = { event: 'messages.upsert', data: { key: { remoteJid: '120363421483823721@g.us', id: 'id-1' }, messageTimestamp: 1790000000, message: { conversation: 'COP REDE INFORMA:\n🔴 INCIDENTE\nREC/RAL: RAL-123/2026' } } };
  await criarServico(db, () => 1800000000000).receber(payload);
  expect(db.rpc).toHaveBeenCalledWith('comunicados_aplicar', expect.objectContaining({ p_referencia: 'RAL-123/2026', p_id: 'id-1', p_enviado: new Date(1790000000000).toISOString() }));
});

test('registra horário de mensagem não operacional sem guardar seu conteúdo', async () => {
  const db = { select: jest.fn().mockResolvedValue([{ iniciado_em: '2026-01-01T00:00:00Z' }]), rpc: jest.fn().mockResolvedValue(true) };
  const payload = { event: 'messages.upsert', data: { key: { remoteJid: '120363421483823721@g.us', id: 'id-2' }, messageTimestamp: 1790000000, message: { conversation: 'Mensagem sem comunicado' } } };
  await criarServico(db, () => 1800000000000).receber(payload);
  expect(db.rpc).toHaveBeenCalledWith('comunicados_registrar_recebimento', { p_grupo: '120363421483823721@g.us', p_enviado: new Date(1790000000000).toISOString() });
});
