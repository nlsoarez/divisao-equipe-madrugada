'use strict';

// Regras puras: a persistência deve executar leitura e escrita numa única
// transação com bloqueio por referência; este módulo não garante atomicidade.
function aplicarEvento(atual, evento) {
  if (!evento || !evento.referencia || !evento.id || !evento.grupo || !Number.isFinite(evento.timestamp)) {
    throw new Error('Evento inválido');
  }
  if (atual && evento.referencia !== atual.referencia) throw new Error('Referência divergente');
  if (atual && evento.timestamp <= atual.timestamp) return atual;
  if (evento.encerrado) {
    return { referencia: evento.referencia, timestamp: evento.timestamp, ativo: false, motivo: 'encerrado', id: evento.id };
  }
  if (atual && !atual.ativo && atual.motivo === 'encerrado') return atual;
  const camposAnteriores = atual?.ativo ? atual.campos : {};
  const camposNovos = Object.fromEntries(Object.entries(evento.campos || {}).filter(([, valor]) => valor != null && valor !== ''));
  return {
    referencia: evento.referencia,
    timestamp: evento.timestamp,
    ativo: true,
    id: evento.id,
    campos: { ...camposAnteriores, ...camposNovos },
    grupos: [...new Set([...(atual?.ativo ? atual.grupos : []), evento.grupo])]
  };
}

function remover(atual, timestamp) {
  if (!atual?.ativo || !Number.isFinite(timestamp) || timestamp < atual.timestamp) throw new Error('Remoção inválida');
  return { referencia: atual.referencia, timestamp, ativo: false, motivo: 'removido', id: atual.id };
}

module.exports = { aplicarEvento, remover };
