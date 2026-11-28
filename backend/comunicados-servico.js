'use strict';
const { extrairCabecalho, extrairEvento, GRUPOS } = require('./comunicados-webhook');

function criarServico(db, agora = Date.now) {
  async function config() {
    const linhas = await db.select('comunicados_config', { select: 'iniciado_em,ultima_mensagem_em,limites', filters: { singleton: 'eq.true' }, limit: 1 });
    if (!linhas[0]) throw new Error('Configuração de comunicados indisponível');
    return linhas[0];
  }
  async function receber(body) {
    const grupo = body?.data?.key?.remoteJid;
    if (!Object.hasOwn(GRUPOS, grupo)) return false;
    const configuracao = await config();
    if (!configuracao.iniciado_em) return false;
    const marco = Date.parse(configuracao.iniciado_em), momento = agora();
    const cabecalho = extrairCabecalho(body, marco, momento);
    if (!cabecalho) return false;
    const evento = extrairEvento(body, marco, momento);
    if (!evento) {
      await db.rpc('comunicados_registrar_recebimento', { p_grupo: cabecalho.grupo, p_enviado: new Date(cabecalho.timestamp).toISOString() });
      return false;
    }
    if (!evento) return false;
    return db.rpc('comunicados_aplicar', {
      p_referencia: evento.referencia, p_id: evento.id, p_grupo: evento.grupo,
      p_enviado: new Date(evento.timestamp).toISOString(), p_encerrado: evento.encerrado, p_campos: evento.campos
    });
  }
  return { config, receber };
}
module.exports = { criarServico };
