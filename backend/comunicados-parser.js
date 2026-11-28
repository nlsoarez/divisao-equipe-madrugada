'use strict';

const labels = {
  impacto: /^impacto$/, cluster: /^grupo$|^cluster$/, cidade: /^cidade$/,
  referencia: /^rec\s*\/\s*ral(?:\s*\(referencia\))?$/,
  designacao: /^designacao(?:\s*\(referencia\))?$/,
  abertura: /^horario de abertura$/,
  recebimento: /^horario de recebimento no cop\s*rede$/,
  acionamento: /^horario de acionamento tecnico$/,
  motivo: /^motivo do prejuizo$/, status: /^status$/, previsao: /^previsao$/,
  causa: /^causa$/, esert4h: /^esert\s*4\s*h$/, esert6h: /^esert\s*6\s*h$/,
  fechamento: /^horario fechamento$|^horario de fechamento$/
};

function normalizar(texto) {
  return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function dataValida(valor) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})\s*[-–]?\s*(\d{2}):(\d{2})$/.exec(valor || '');
  if (!m) return false;
  const [, d, mes, ano, h, min] = m.map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, d, h, min));
  return dt.getUTCFullYear() === ano && dt.getUTCMonth() === mes - 1 && dt.getUTCDate() === d && h < 24 && min < 60;
}

function interpretarComunicado(texto) {
  if (typeof texto !== 'string' || !/cop\s*rede\s*informa/i.test(texto)) return null;
  const linhas = texto.split(/\r?\n/);
  const result = {};
  let campo = null;
  let statusInicial = '';
  for (const linha of linhas) {
    const separador = linha.indexOf(':');
    const rotulo = separador >= 0 ? normalizar(linha.slice(0, separador)).replace(/^[^a-z0-9]+/, '') : '';
    const chave = Object.keys(labels).find(k => labels[k].test(rotulo));
    if (chave) {
      campo = chave;
      const valor = linha.slice(separador + 1).trim();
      if (valor) result[chave] = valor;
      if (chave === 'status') statusInicial = valor;
    } else if (/^\s*escalonado\b/i.test(linha)) {
      if (!result.escalonamentos) result.escalonamentos = [];
      result.escalonamentos.push(linha.trim());
    } else if (campo === 'status' && linha.trim() && separador < 0) {
      result.status = [result.status, linha.trim()].filter(Boolean).join('\n');
    }
  }
  const ref = /\b(RAL|REC)\s*[-–]?\s*(\d+)\s*\/\s*(\d{4})\b/i.exec(result.referencia || '');
  if (!ref) return null;
  result.referencia = `${ref[1].toUpperCase()}-${ref[2]}/${ref[3]}`;
  const cabecalho = linhas.findIndex(l => /cop\s*rede\s*informa/i.test(l));
  const tipo = linhas.slice(cabecalho + 1).find(l => l.trim());
  if (tipo && !tipo.includes(':')) result.tipo = tipo.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  result.encerrado = /^(encerrado|finalizado)$/.test(normalizar(statusInicial)) || dataValida(result.fechamento);
  return result;
}

module.exports = { interpretarComunicado, dataValida };
