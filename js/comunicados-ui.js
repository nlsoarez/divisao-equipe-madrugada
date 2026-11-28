(function () {
  'use strict';
  let timer, dados;
  const el = id => document.getElementById(id);
  const texto = value => String(value ?? '');
  function celula(tr, value) { const td = document.createElement('td'); td.textContent = texto(value); tr.append(td); }
  function formato(data) { return new Date(data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }); }
  function abrirDetalhes(incidente) {
    const campos = incidente.campos || {}, dialogo = el('comunicadosDetalhes'), conteudo = el('comunicadosDetalhesConteudo');
    el('comunicadosDetalhesTitulo').textContent = incidente.referencia;
    conteudo.replaceChildren();
    const grade = document.createElement('dl'); grade.className = 'comunicados-detalhes-grid';
    const valores = [['Regional', (incidente.grupos || []).map(g => dados.grupos[g] || g).join(', ')], ['Cidade', campos.cidade], ['Cluster', campos.cluster], ['Ocorrência', campos.tipo], ['Impacto', campos.impacto], ['Designação', campos.designacao], ['Abertura', campos.abertura], ['Recebimento no COP', campos.recebimento], ['Acionamento técnico', campos.acionamento], ['Motivo do prejuízo', campos.motivo], ['Status', campos.status], ['Escalonamentos', campos.escalonamentos?.join(' · ')], ['Previsão', campos.previsao], ['Causa', campos.causa], ['Esert 4h', campos.esert4h], ['Esert 6h', campos.esert6h], ['Fechamento', campos.fechamento], ['Último comunicado', formato(incidente.mensagem_em)]];
    valores.forEach(([nome, valor]) => { const bloco = document.createElement('div'), termo = document.createElement('dt'), descricao = document.createElement('dd'); termo.textContent = nome; descricao.textContent = valor || 'Não informado'; bloco.append(termo, descricao); grade.append(bloco); });
    conteudo.append(grade);
    const titulo = document.createElement('h4'); titulo.className = 'h6 border-top pt-3'; titulo.textContent = 'Última mensagem';
    const mensagem = document.createElement('pre'); mensagem.className = 'comunicados-mensagem'; mensagem.textContent = campos.mensagem || 'Mensagem não disponível.';
    conteudo.append(titulo, mensagem);
    el('comunicadosCopiar').onclick = async () => { try { await navigator.clipboard.writeText(campos.mensagem || ''); } catch { alert('Não foi possível copiar a mensagem.'); } };
    dialogo.showModal();
  }
  async function atualizar() {
    try {
      const resposta = await fetch('/api/comunicados', { credentials: 'same-origin', cache: 'no-store' });
      if (!resposta.ok) throw new Error('Não foi possível consultar os comunicados.');
      dados = await resposta.json();
      const seletor = el('comunicadosRegional');
      if (seletor.options.length === 1) Object.entries(dados.grupos || {}).forEach(([id, nome]) => { const option = document.createElement('option'); option.value = id; option.textContent = nome; seletor.append(option); });
      if (!el('comunicadosLimites').contains(document.activeElement)) (dados.config?.limites || [30, 60, 120]).forEach((n, i) => { el(`comunicadosLimite${i + 1}`).value = n; });
      render();
    } catch (erro) { el('comunicadosResumo').textContent = erro.message; }
  }
  function render() {
    if (!dados) return;
    const lista = dados.incidentes || [], limites = dados.config?.limites || [30, 60, 120];
    const busca = texto(el('comunicadosBusca').value).toLocaleLowerCase('pt-BR');
    const conectado = dados.whatsapp?.conectado ? 'conectado' : 'indisponível';
    const atrasados = lista.filter(i => (Date.now() - Date.parse(i.mensagem_em)) / 60000 > limites[0]).length;
    const contagens = Object.entries(dados.grupos || {}).map(([id, nome]) => `${nome}: ${lista.filter(item => (item.grupos || []).includes(id)).length}`).join(' · ');
    const resumo = el('comunicadosResumo'); resumo.replaceChildren();
    const indicador = (icone, rotulo, valor, classe = '') => {
      const item = document.createElement('span'); item.className = `comunicados-resumo-item ${classe}`;
      const simbolo = document.createElement('i'); simbolo.className = `bi ${icone}`; simbolo.setAttribute('aria-hidden', 'true');
      const textoItem = document.createElement('span');
      if (valor !== null) { const destaque = document.createElement('strong'); destaque.textContent = String(valor); textoItem.append(destaque, document.createTextNode(` ${rotulo}`)); }
      else textoItem.textContent = rotulo;
      item.append(simbolo, textoItem); resumo.append(item);
    };
    indicador('bi-activity', 'em andamento', lista.length);
    indicador('bi-clock-history', 'sem atualização recente', atrasados);
    indicador('bi-whatsapp', `WhatsApp ${conectado}`, null, dados.whatsapp?.conectado ? 'conectado' : 'indisponivel');
    indicador('bi-calendar3', `Última mensagem: ${dados.config?.ultima_mensagem_em ? formato(dados.config.ultima_mensagem_em) : 'nenhuma'}`, null);
    if (el('comunicadosRegionais')) el('comunicadosRegionais').textContent = contagens;
    const iniciar = el('comunicadosIniciar');
    iniciar.hidden = Boolean(dados.config?.iniciado_em);
    if (!dados.config?.iniciado_em) el('comunicadosResumo').textContent = 'Monitoramento ainda não iniciado. Nenhuma mensagem antiga será importada. WhatsApp: ' + conectado;
    const destino = el('comunicadosConteudo'); destino.replaceChildren();
    if (!lista.length) { destino.textContent = 'Nenhum comunicado em andamento nos grupos monitorados.'; return; }
    const tabela = document.createElement('table'); tabela.className = 'table table-sm align-middle';
    const head = tabela.createTHead().insertRow(); ['Incidente','Localidade','Impacto','Última mensagem · Brasília','Sem atualização','Ações'].forEach(x => { const th = document.createElement('th'); th.textContent = x; head.append(th); });
    const corpo = tabela.createTBody();
    const regional = el('comunicadosRegional').value, tempo = Number(el('comunicadosTempo').value);
    const contem = (valor, filtro) => texto(valor).toLocaleLowerCase('pt-BR').includes(texto(el(filtro)?.value).trim().toLocaleLowerCase('pt-BR'));
    const filtrados = lista.filter(i => JSON.stringify(i).toLocaleLowerCase('pt-BR').includes(busca) && (!regional || (i.grupos || []).includes(regional)) && (!tempo || (Date.now() - Date.parse(i.mensagem_em)) / 60000 > tempo) && contem(i.campos?.cluster, 'comunicadosCluster') && contem(i.campos?.cidade, 'comunicadosCidade') && contem(i.referencia, 'comunicadosReferencia') && contem(i.campos?.tipo, 'comunicadosTipo'));
    if (!filtrados.length) { destino.textContent = 'Nenhum comunicado corresponde aos filtros selecionados.'; return; }
    filtrados.forEach(i => {
      const c = i.campos || {}, minutos = Math.max(0, Math.floor((Date.now() - Date.parse(i.mensagem_em)) / 60000));
      const tr = corpo.insertRow();
      celula(tr, i.referencia);
      tr.cells[0].className = 'fw-semibold text-nowrap';
      celula(tr, [c.cidade, (i.grupos || []).map(g => dados.grupos[g] || g).join(', ')].filter(Boolean).join(' · ') || 'Não informada');
      [c.impacto || 'Não informado', formato(i.mensagem_em), `${Math.floor(minutos / 60)}h ${minutos % 60}min`].forEach(v => celula(tr, v));
      const indicador = tr.cells[4];
      indicador.className = minutos > limites[2] ? 'text-danger fw-bold' : minutos > limites[1] ? 'text-danger' : minutos > limites[0] ? 'text-warning' : 'text-success';
      const acoes = tr.insertCell(), detalhes = document.createElement('button'); acoes.className = 'text-nowrap'; detalhes.type = 'button'; detalhes.className = 'btn btn-sm btn-outline-secondary me-1'; detalhes.textContent = 'Detalhes'; detalhes.setAttribute('aria-label', `Ver detalhes de ${i.referencia}`); detalhes.onclick = () => abrirDetalhes(i);
      const remover = document.createElement('button'); remover.type = 'button'; remover.className = 'btn btn-sm btn-outline-danger'; remover.textContent = 'Remover'; remover.setAttribute('aria-label', `Remover ${i.referencia} do monitoramento`); remover.onclick = async () => {
        if (!confirm(`Remover ${i.referencia} — ${c.cidade || 'cidade não informada'} do monitoramento?`)) return;
        const resposta = await fetch('/api/comunicados/remover', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ referencia: i.referencia }) });
        if (!resposta.ok) { alert('Não foi possível remover o comunicado.'); return; } await atualizar();
      }; acoes.append(detalhes, remover);
    });
    const wrapper = document.createElement('div'); wrapper.className = 'table-responsive'; wrapper.append(tabela); destino.append(wrapper);
  }
  function iniciar() {
    if (timer) return;
    el('comunicadosIniciar').onclick = async () => {
      if (!confirm('Iniciar o monitoramento a partir de agora? Mensagens anteriores não serão importadas.')) return;
      const resposta = await fetch('/api/comunicados/iniciar', { method: 'POST', credentials: 'same-origin' });
      if (!resposta.ok) { alert('Não foi possível iniciar o monitoramento.'); return; }
      await atualizar();
    };
    el('comunicadosLimites').onsubmit = async event => {
      event.preventDefault();
      const limites = [1, 2, 3].map(n => Number(el(`comunicadosLimite${n}`).value));
      const resposta = await fetch('/api/comunicados/limites', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limites }) });
      if (!resposta.ok) { alert('Não foi possível salvar os limites. Verifique se estão em ordem crescente.'); return; }
      await atualizar();
    };
    atualizar(); timer = setInterval(atualizar, 15000);
  }
  function parar() { clearInterval(timer); timer = null; }
  window.ComunicadosUI = { iniciar, parar, render };
})();
