'use strict';
const { interpretarComunicado } = require('./comunicados-parser');

const GRUPOS = Object.freeze({
  '5521994003069-1485427833@g.us': 'Rio/ES',
  '557181661088-1608031441@g.us': 'Bahia/SE',
  '120363421483823721@g.us': 'Centro-Oeste',
  '120363353923537257@g.us': 'Minas Gerais',
  '5521993571609-1617804100@g.us': 'Norte'
});

function extrairCabecalho(body, inicio, agora = Date.now()) {
  if (!body || !['messages.upsert', 'MESSAGES_UPSERT'].includes(body.event || body.type)) return null;
  const data = body.data || {};
  const grupo = data.key?.remoteJid;
  const id = String(data.key?.id || '').trim();
  if (!Object.hasOwn(GRUPOS, grupo) || !id || id.length > 256) return null;
  let rawTimestamp = data.messageTimestamp ?? data.timestamp;
  if (rawTimestamp && typeof rawTimestamp === 'object') rawTimestamp = rawTimestamp.low ?? rawTimestamp.seconds;
  const numero = Number(rawTimestamp);
  if (!Number.isFinite(numero) || numero <= 0 || !Number.isFinite(inicio)) return null;
  const timestamp = numero < 1e12 ? numero * 1000 : numero;
  if (timestamp <= inicio || timestamp > agora + 60000) return null;
  return { grupo, id, timestamp };
}

function extrairEvento(body, inicio, agora = Date.now()) {
  const cabecalho = extrairCabecalho(body, inicio, agora);
  if (!cabecalho) return null;
  const { grupo, id, timestamp } = cabecalho;
  const data = body.data || {};
  const mensagem = data.message || {};
  const texto = mensagem.conversation || mensagem.extendedTextMessage?.text || mensagem.imageMessage?.caption || mensagem.videoMessage?.caption || data.body || data.text;
  if (typeof texto !== 'string' || texto.length > 30000) return null;
  const campos = interpretarComunicado(texto);
  if (!campos) return null;
  const { referencia, encerrado, ...detalhes } = campos;
  return { id, grupo, timestamp, referencia, encerrado, campos: { ...detalhes, mensagem: texto } };
}

module.exports = { GRUPOS, extrairCabecalho, extrairEvento };
