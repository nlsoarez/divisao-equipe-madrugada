'use strict';

// Monitoramento restrito ao turno: nunca consulta historico e nao persiste conteudo.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const TIMEZONE = 'America/Sao_Paulo';
const GROUP_ID = String(process.env.GERENCIA_GROUP_CHAT_ID || '').trim();
const PASSWORD_HASH = String(process.env.GERENCIA_CONTROL_PASSWORD_HASH || '').trim();
const WEBHOOK_TOKEN = String(process.env.GERENCIA_WEBHOOK_TOKEN || '').trim();
const MAX_MESSAGES = 80;
const attempts = new Map();
let active = false;
let activatedAt = 0;
let expiresAt = 0;
let messages = [];
let identifiers = new Set();
let autoDisabledUntil = 0;

function validPasswordHash() {
  return ['$2a$', '$2b$', '$2y$'].some(prefix => PASSWORD_HASH.startsWith(prefix)) && PASSWORD_HASH.length === 60;
}

function configured() {
  return Boolean(GROUP_ID && validPasswordHash() && WEBHOOK_TOKEN.length >= 32);
}

function parts(when = Date.now()) {
  const list = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(when));
  return Object.fromEntries(list.filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
}

function epochForLocal(target) {
  const desired = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute || 0, 0);
  let candidate = desired;

  // Converte um horario civil da zona configurada em epoch sem assumir um offset fixo.
  // As iteracoes tambem acomodam uma eventual mudanca futura de horario legal.
  for (let index = 0; index < 4; index++) {
    const actual = parts(candidate);
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, 0);
    const difference = desired - represented;
    candidate += difference;
    if (Math.abs(difference) < 60000) break;
  }
  return candidate;
}

function isNight(when = Date.now()) {
  const hour = parts(when).hour;
  return hour >= 21 || hour < 7;
}

function nextCutoff(when = Date.now()) {
  const p = parts(when);
  const dayDelta = p.hour >= 7 ? 1 : 0;
  const targetDay = new Date(Date.UTC(p.year, p.month - 1, p.day + dayDelta));
  return epochForLocal({
    year: targetDay.getUTCFullYear(),
    month: targetDay.getUTCMonth() + 1,
    day: targetDay.getUTCDate(),
    hour: 7,
    minute: 0
  });
}

function isWeekendAutomaticWindow(when = Date.now()) {
  const p = parts(when);
  if (p.hour >= 7 && p.hour < 22) return false;
  // O turno pertence ao dia em que começa: sábado ou domingo às 22h.
  const day = new Date(Date.UTC(p.year, p.month - 1, p.day - (p.hour < 7 ? 1 : 0))).getUTCDay();
  return day === 6 || day === 0;
}

function deactivate() {
  active = false;
  activatedAt = 0;
  expiresAt = 0;
  messages = [];
  identifiers = new Set();
}

function validateState() {
  if (active && (!configured() || Date.now() >= expiresAt)) deactivate();
  if (!active && configured() && isWeekendAutomaticWindow() && Date.now() >= autoDisabledUntil) {
    active = true;
    activatedAt = Date.now();
    expiresAt = nextCutoff(activatedAt);
    messages = [];
    identifiers = new Set();
  }
}

function setEnabled(enabled) {
  validateState();
  if (!enabled) {
    if (isWeekendAutomaticWindow()) autoDisabledUntil = nextCutoff();
    deactivate();
    return state();
  }
  if (!configured()) {
    const error = new Error('Grupo, senha exclusiva e token do webhook precisam ser configurados no servidor');
    error.status = 503;
    throw error;
  }
  if (!active) {
    autoDisabledUntil = 0;
    active = true;
    activatedAt = Date.now();
    expiresAt = nextCutoff(activatedAt);
    messages = [];
    identifiers = new Set();
  }
  return state();
}

// Não depende de uma pessoa abrir o portal; também expira o conteúdo às 07h.
const scheduler = setInterval(validateState, 1000);
scheduler.unref();
validateState();

function state({ includeMessages = false } = {}) {
  validateState();
  return {
    active, groupConfigured: Boolean(GROUP_ID),
    passwordConfigured: validPasswordHash(),
    webhookAuthConfigured: WEBHOOK_TOKEN.length >= 32,
    openedAt: active ? new Date(activatedAt).toISOString() : null,
    closesAt: active ? new Date(expiresAt).toISOString() : null,
    inWindow: isNight(), messages: active && includeMessages ? messages.slice() : []
  };
}

function timestamp(value) {
  if (value && typeof value === 'object') value = value.low ?? value.seconds ?? value.toNumber?.();
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 1e12 ? Math.floor(n * 1000) : Math.floor(n);
}

function validWebhookToken(provided) {
  if (WEBHOOK_TOKEN.length < 32 || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(WEBHOOK_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function receiveWebhook(body, providedToken) {
  const data = body?.data || body;
  const chatId = data?.key?.remoteJid || data?.remoteJid;
  if (!GROUP_ID || chatId !== GROUP_ID) return false;
  // Retorno true impede que mensagens sensiveis do grupo entrem em parsers e logs legados.
  validateState();
  if (!active || !isNight() || !validWebhookToken(providedToken)) return true;
  const sentAt = timestamp(data?.messageTimestamp ?? data?.timestamp ?? body?.messageTimestamp);
  // Nao recuperar nada anterior ao instante em que o coordenador habilitou.
  if (!sentAt || sentAt < activatedAt - 3000 || sentAt > Date.now() + 60000) return true;
  const id = String(data?.key?.id || '').trim();
  if (!id || identifiers.has(id)) return true;
  const msg = data?.message || {};
  const content = msg.conversation || msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption || msg.videoMessage?.caption ||
    data?.body || data?.text || '';
  const kind = msg.imageMessage ? 'imagem' : msg.videoMessage ? 'video' :
    msg.audioMessage ? 'audio' : msg.documentMessage ? 'documento' : 'texto';
  const text = String(content || (kind === 'texto' ? '[Mensagem sem texto]' : '[Midia recebida]')).slice(0, 5000);
  identifiers.add(id);
  messages.push({
    id, sentAt: new Date(sentAt).toISOString(),
    sender: String(data?.pushName || data?.key?.participant || 'Participante').slice(0, 100),
    kind, text
  });
  if (messages.length > MAX_MESSAGES) {
    const old = messages.shift();
    identifiers.delete(old.id);
  }
  return true;
}

function clientState() {
  // O chamador deve validar antes a sessão administrativa.
  return state({ includeMessages: true });
}

async function authenticate(password, ip) {
  if (!validPasswordHash()) return { ok: false, status: 503, error: 'Senha exclusiva ainda nao configurada' };
  const key = String(ip || 'unknown');
  const item = attempts.get(key) || { count: 0, until: 0 };
  if (item.until > Date.now()) return { ok: false, status: 429, error: 'Muitas tentativas. Tente novamente mais tarde.' };
  const ok = typeof password === 'string' && password.length > 0 && password.length <= 256 &&
    await bcrypt.compare(password, PASSWORD_HASH);
  if (!ok) {
    item.count++;
    if (item.count >= 5) { item.count = 0; item.until = Date.now() + 60000; }
    attempts.set(key, item);
    return { ok: false, status: 401, error: 'Senha exclusiva incorreta' };
  }
  attempts.delete(key);
  return { ok: true };
}

module.exports = {
  state, clientState, setEnabled, receiveWebhook, authenticate
};
