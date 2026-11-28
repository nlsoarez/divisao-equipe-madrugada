(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ColaboradorExtra = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function adicionar(dia, nome) {
    const nomeLimpo = String(nome || '').trim().replace(/\s+/g, ' ');
    if (!dia || !nomeLimpo) return { ok: false, erro: 'Informe o nome do colaborador.' };
    const chave = nomeLimpo.toLocaleLowerCase('pt-BR');
    const pessoas = [...(dia.trabalhando || []), ...(dia.ausentes || []).map(a => a.nome)];
    if (pessoas.some(p => String(p || '').trim().toLocaleLowerCase('pt-BR') === chave)) {
      return { ok: false, erro: 'Esta pessoa já consta na escala deste dia. Para uma folga, use Cancelar folga.' };
    }
    if (!Array.isArray(dia.trabalhando)) dia.trabalhando = [];
    dia.trabalhando.push(nomeLimpo);
    dia.numPessoas = dia.trabalhando.length;
    if (!Array.isArray(dia.colaboradoresExtras)) dia.colaboradoresExtras = [];
    dia.colaboradoresExtras.push(nomeLimpo);
    return { ok: true, nome: nomeLimpo };
  }
  return { adicionar };
});
