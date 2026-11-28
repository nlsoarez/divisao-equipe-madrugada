'use strict';
// Teste isolado: navegador descartável e respostas locais simuladas.
const { chromium } = require('playwright-core');
const path = require('path');
const assert = require('assert');
const http = require('http');

(async () => {
  const server = http.createServer((req, res) => res.end(`<!doctype html><html><body>
    <p id="comunicadosResumo"></p><button id="comunicadosIniciar" hidden>Iniciar</button>
    <input id="comunicadosBusca"><select id="comunicadosRegional" onchange="ComunicadosUI.render()"><option value="">Todas</option></select>
    <input id="comunicadosCluster" oninput="ComunicadosUI.render()"><input id="comunicadosCidade" oninput="ComunicadosUI.render()"><input id="comunicadosReferencia" oninput="ComunicadosUI.render()"><input id="comunicadosTipo" oninput="ComunicadosUI.render()">
    <select id="comunicadosTempo"><option value="0">Todos</option></select>
    <form id="comunicadosLimites"><input id="comunicadosLimite1"><input id="comunicadosLimite2"><input id="comunicadosLimite3"></form>
    <div id="comunicadosConteudo"></div><dialog id="comunicadosDetalhes"><h3 id="comunicadosDetalhesTitulo"></h3><div id="comunicadosDetalhesConteudo"></div><button id="comunicadosCopiar">Copiar</button><button id="fechar" onclick="document.getElementById('comunicadosDetalhes').close()">Fechar</button></dialog></body></html>`));
  await new Promise(resolve => server.listen(31878, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    page.on('pageerror', error => console.error('Erro da página:', error.message));
    let removed = false;
    page.on('dialog', dialog => dialog.accept());
    await page.route('**/api/comunicados**', route => {
      if (route.request().url().endsWith('/remover')) {
        removed = true; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"sucesso":true}' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        config: { iniciado_em: '2026-11-28T00:00:00Z', limites: [30, 60, 120] },
        whatsapp: { conectado: true }, grupos: { g1: 'Rio/ES', g2: 'Leste' },
        incidentes: removed ? [] : [{ referencia: 'RAL-123/2026', mensagem_em: new Date(Date.now() - 7200000).toISOString(), grupos: ['g1'], campos: { cidade: 'TESTE', status: 'DESCRIÇÃO LONGA DE TESTE', mensagem: 'MENSAGEM TESTE' } }]
      }) });
    });
    await page.goto('http://127.0.0.1:31878');
    await page.addScriptTag({ path: path.join(__dirname, '../../js/comunicados-ui.js') });
    await page.evaluate(() => window.ComunicadosUI.iniciar());
    await page.getByText('RAL-123/2026').waitFor();
    assert.doesNotMatch(await page.locator('#comunicadosConteudo').innerText(), /DESCRIÇÃO LONGA DE TESTE/);
    assert.match(await page.locator('#comunicadosResumo').innerText(), /1 em andamento/);
    await page.locator('#comunicadosRegional').selectOption('g2');
    assert.equal(await page.getByText('RAL-123/2026').count(), 0);
    await page.locator('#comunicadosRegional').selectOption('g1');
    await page.locator('#comunicadosCidade').fill('inexistente');
    await page.getByText('Nenhum comunicado corresponde aos filtros selecionados.').waitFor();
    await page.locator('#comunicadosCidade').fill('TESTE');
    await page.getByText('RAL-123/2026').waitFor();
    await page.getByText('Detalhes').click();
    await page.locator('#comunicadosDetalhes').waitFor();
    assert.match(await page.locator('#comunicadosDetalhesConteudo').innerText(), /MENSAGEM TESTE/);
    assert.match(await page.locator('#comunicadosDetalhesConteudo').innerText(), /DESCRIÇÃO LONGA DE TESTE/);
    await page.locator('#fechar').click();
    await page.getByRole('button', { name: 'Remover RAL-123/2026 do monitoramento' }).click();
    try { await page.getByText('Nenhum comunicado em andamento nos grupos monitorados.').waitFor({ timeout: 5000 }); }
    catch (error) { console.error('Removido:', removed, 'Resumo:', await page.locator('#comunicadosResumo').innerText()); throw error; }
    console.log('PASS: renderização, filtros regionais e remoção com atualização automática');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
