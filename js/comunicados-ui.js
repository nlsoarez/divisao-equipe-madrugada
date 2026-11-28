(function () {
  'use strict';
  let timer, dados;
  const el = id => document.getElementById(id);
  const texto = value => String(value ?? '');
  function celula(tr, value) { const td = document.createElement('td'); td.textContent = texto(value); tr.append(td); }
  function formato(data) { return new Date(data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }); }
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
    el('comunicadosResumo').textContent = `${lista.length} em andamento · ${atrasados} sem atualização recente · WhatsApp ${conectado} · Última mensagem: ${dados.config?.ultima_mensagem_em ? formato(dados.config.ultima_mensagem_em) : 'nenhuma'} · ${contagens}`;
    const iniciar = el('comunicadosIniciar');
    iniciar.hidden = Boolean(dados.config?.iniciado_em);
    if (!dados.config?.iniciado_em) el('comunicadosResumo').textContent = 'Monitoramento ainda não iniciado. Nenhuma mensagem antiga será importada. WhatsApp: ' + conectado;
    const destino = el('comunicadosConteudo'); destino.replaceChildren();
    if (!lista.length) { destino.textContent = 'Nenhum comunicado em andamento nos grupos monitorados.'; return; }
    const tabela = document.createElement('table'); tabela.className = 'table table-sm table-striped';
    const head = tabela.createTHead().insertRow(); ['Regional','Cidade','REC/RAL','Impacto','Abertura','Status','Previsão','Último comunicado','Sem atualização','Ações'].forEach(x => { const th = document.createElement('th'); th.textContent = x; head.append(th); });
    const corpo = tabela.createTBody();
    const regional = el('comunicadosRegional').value, tempo = Number(el('comunicadosTempo').value);
    const contem = (valor, filtro) => texto(valor).toLocaleLowerCase('pt-BR').includes(texto(el(filtro)?.value).trim().toLocaleLowerCase('pt-BR'));
    const filtrados = lista.filter(i => JSON.stringify(i).toLocaleLowerCase('pt-BR').includes(busca) && (!regional || (i.grupos || []).includes(regional)) && (!tempo || (Date.now() - Date.parse(i.mensagem_em)) / 60000 > tempo) && contem(i.campos?.cluster, 'comunicadosCluster') && contem(i.campos?.cidade, 'comunicadosCidade') && contem(i.referencia, 'comunicadosReferencia') && contem(i.campos?.tipo, 'comunicadosTipo'));
    if (!filtrados.length) { destino.textContent = 'Nenhum comunicado corresponde aos filtros selecionados.'; return; }
    filtrados.forEach(i => {
      const c = i.campos || {}, minutos = Math.max(0, Math.floor((Date.now() - Date.parse(i.mensagem_em)) / 60000));
      const tr = corpo.insertRow();
      celula(tr, (i.grupos || []).map(g => dados.grupos[g] || g).join(', '));
      [c.cidade, i.referencia, c.impacto, c.abertura, c.status, c.previsao, formato(i.mensagem_em), `${Math.floor(minutos / 60)}h ${minutos % 60}min`].forEach(v => celula(tr, v));
      tr.className = minutos > limites[2] ? 'table-danger' : minutos > limites[1] ? 'comunicados-alerta-laranja' : minutos > limites[0] ? 'table-warning' : 'table-success';
      tr.title = minutos > limites[2] ? 'Vermelho: atualização atrasada' : minutos > limites[1] ? 'Laranja: atualização atrasada' : minutos > limites[0] ? 'Amarelo: atenção' : 'Verde: atualizado';
      const acoes = tr.insertCell(), detalhes = document.createElement('details'), titulo = document.createElement('summary'); titulo.textContent = 'Detalhes'; detalhes.append(titulo);
      const pre = document.createElement('pre'); pre.style.whiteSpace = 'pre-wrap'; pre.textContent = Object.entries(c).map(([k,v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n'); detalhes.append(pre);
      const copiar = document.createElement('button'); copiar.type = 'button'; copiar.className = 'btn btn-sm btn-outline-secondary'; copiar.textContent = 'Copiar mensagem'; copiar.onclick = () => navigator.clipboard.writeText(c.mensagem || ''); detalhes.append(copiar);
      const remover = document.createElement('button'); remover.type = 'button'; remover.className = 'btn btn-sm btn-outline-danger'; remover.textContent = 'Remover do monitoramento'; remover.onclick = async () => {
        if (!confirm(`Remover ${i.referencia} — ${c.cidade || 'cidade não informada'} do monitoramento?`)) return;
        const resposta = await fetch('/api/comunicados/remover', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ referencia: i.referencia }) });
        if (!resposta.ok) { alert('Não foi possível remover o comunicado.'); return; } await atualizar();
      }; detalhes.append(remover); acoes.append(detalhes);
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
