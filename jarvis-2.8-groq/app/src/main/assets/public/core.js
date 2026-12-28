/*
 * JARVIS · núcleo de lógica (sin DOM).
 * Todas las funciones de este archivo son puras o solo leen argumentos,
 * para poder probarlas en Node (ver tests/core.test.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.JarvisCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const APP_VERSION = '1.4.4-auditada';
  const MAX_INPUT = 2000;
  const MAX_MEMORY_TEXT = 300;
  const MAX_TASK_TEXT = 160;
  const MAX_TASKS = 100;

  const STOP_WORDS = new Set('que como para por con una uno unos unas el la los las de del en y o a mi mis tu tus es soy fue son era tengo tiene quiero necesito sobre desde hasta esto esta ese esa'.split(' '));
  const ALLOWED_HOSTS = new Set(['www.youtube.com', 'youtube.com', 'www.google.com', 'google.com', 'maps.google.com', 'web.whatsapp.com', 'mail.google.com', 'open.spotify.com', 'music.youtube.com', 'calendar.google.com', 'wa.me', 'www.instagram.com', 'instagram.com', 'www.facebook.com', 'facebook.com']);
  const WORD_NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60 };

  function normalize(value) {
    return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  function tokens(value) {
    return normalize(value).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !STOP_WORDS.has(word));
  }

  // Devuelve el sufijo del texto original que corresponde a un cuerpo ya normalizado.
  // normalize() conserva la cantidad de caracteres de cada letra, así que contamos desde el final.
  function originalSuffix(raw, normalizedBody) {
    const chars = Array.from(String(raw || '').trim());
    const count = Array.from(normalizedBody).length;
    return chars.slice(Math.max(0, chars.length - count)).join('').trim();
  }

  function parseMemorySaveCommand(value) {
    const text = normalize(value);
    const match = text.match(/^(?:recorda que|recorda|recuerda que|recuerda|acordate|guarda en memoria que|guarda que|guarda)\s+(.+)$/);
    return match ? originalSuffix(value, match[1]) : null;
  }

  // Memoria automática local, sin consultar otro modelo ni abrir una petición adicional.
  function isSensitiveMemory(value) {
    const text = normalize(value);
    const sensitive = /\b(?:contrasena|password|passcode|token|api[_ -]?key|gsk|clave|pin|cvv|cbu|cvu|dni|documento|tarjeta|cuenta bancaria|domicilio|direccion exacta|ubicacion exacta|coordenadas|diagnostico|enfermedad|medicacion|medicamento|tratamiento medico|salud|religion|iglesia|politica|partido politico|orientacion sexual|sexualidad|raza|etnia)\b/;
    return sensitive.test(text) ||
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(String(value || '')) ||
      /\b\d{7,}\b/.test(String(value || ''));
  }

  function extractAutomaticMemory(value) {
    const raw = String(value || '').replace(/\s+/g, ' ').trim();
    if (raw.length < 12 || raw.length > MAX_MEMORY_TEXT || isSensitiveMemory(raw)) return null;
    const text = normalize(raw);
    const durable = [
      /^(?:prefiero|me gusta|no me gusta|me interesa|suelo usar|normalmente uso|siempre uso)\b/,
      /^(?:de ahora en adelante|a partir de ahora|en adelante|para futuras conversaciones|cuando trabajemos en)\b/,
      /^mi (?:telefono|celular|movil|computadora|pc|notebook|auto|coche|vehiculo|proyecto|app|aplicacion|asistente|dispositivo) (?:es|se llama|usa|tiene)\b/,
      /^mi proyecto (?:es|se llama|consiste en)\b/,
      /^(?:estoy trabajando en|estoy desarrollando|estoy creando)\b/,
      /^(?:uso mi (?:telefono|celular|computadora|pc|motorola)|tengo (?:un|una) (?:motorola|iphone|samsung|bmw|mercedes|volkswagen))\b/,
      /^(?:para (?:jarvis|el proyecto|la app|la aplicacion)|en (?:jarvis|mi proyecto))\b.*\b(?:prefiero|quiero|manten|conserva|usa|evita)\b/,
      /^quiero que (?:jarvis|el asistente) (?:siempre|de ahora en adelante)\b/
    ];
    if (!durable.some(pattern => pattern.test(text))) return null;
    if (/[?؟]$/.test(raw) || /\b(?:hoy|manana|esta tarde|esta noche|por ahora|solo por hoy|esta semana)\b/.test(text)) return null;
    return raw;
  }

  function classifyMemory(value) {
    const text = normalize(value);
    if (/proyecto|cartech|jarvis|juego|web|html|pagina|app/.test(text)) return 'Proyectos';
    if (/auto|bmw|mercedes|golf|coche|carro|vehiculo|motor/.test(text)) return 'Autos';
    if (/prefiero|me gusta|quiero|estilo|color|voz/.test(text)) return 'Preferencias';
    return 'General';
  }

  function upsertMemory(list, text, idFactory, timestamp) {
    const clean = String(text || '').trim().slice(0, MAX_MEMORY_TEXT);
    if (clean.length < 3) return { ok: false, items: list };
    const key = normalize(clean);
    const next = Array.isArray(list) ? list.map(item => ({ ...item })) : [];
    const existing = next.find(item => normalize(item.text) === key);
    if (existing) {
      existing.text = clean;
      existing.category = classifyMemory(clean);
      existing.updatedAt = timestamp;
      return { ok: true, updated: true, item: existing, items: next };
    }
    const item = { id: idFactory(), text: clean, category: classifyMemory(clean), createdAt: timestamp, updatedAt: timestamp };
    next.unshift(item);
    return { ok: true, updated: false, item, items: next.slice(0, 80) };
  }

  function withinOneEdit(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      const mismatches = [];
      for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) mismatches.push(i);
      if (mismatches.length <= 1) return true;
      if (mismatches.length !== 2) return false;
      const i = mismatches[0], j = mismatches[1];
      return j === i + 1 && a[i] === b[j] && a[j] === b[i];
    }
    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;
    let i = 0, j = 0, edits = 0;
    while (i < longer.length && j < shorter.length) {
      if (longer[i] === shorter[j]) { i += 1; j += 1; continue; }
      edits += 1;
      if (edits > 1) return false;
      i += 1;
    }
    return true;
  }

  function rankMemories(list, query, limit = 6) {
    const memories = Array.isArray(list) ? list : [];
    const normalizedQuery = normalize(query);
    const words = tokens(query);
    if (!words.length && !normalizedQuery) return memories.slice(0, Math.min(limit, 4));
    return memories.map(memory => {
      const memoryTokens = tokens(memory.text);
      let score = 0;
      for (const word of words) {
        if (memoryTokens.includes(word)) score += 3;
        else if (memoryTokens.some(token => token.length >= 4 && (token.startsWith(word) || word.startsWith(token) || token.includes(word) || word.includes(token)))) score += 1;
        else if (word.length >= 3 && memoryTokens.some(token => token.length >= 3 && withinOneEdit(token, word))) score += 1;
      }
      if (normalizedQuery && normalize(memory.text).includes(normalizedQuery)) score += 5;
      const labels = [memory.category, ...(Array.isArray(memory.tags) ? memory.tags : [])]
        .filter(Boolean).map(normalize);
      if (normalizedQuery && labels.includes(normalizedQuery)) score += 3;
      if (memory.pinned) score += 1;
      return { memory, score };
    }).filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || String(b.memory.updatedAt || b.memory.createdAt || '').localeCompare(String(a.memory.updatedAt || a.memory.createdAt || '')))
      .slice(0, limit).map(item => item.memory);
  }

  function splitWakeCommand(value) {
    const raw = String(value || '').trim();
    const match = raw.match(/(?:hola\s+|hey\s+|ok\s+|oye\s+)?(?:jarvis|yarvis)\b/i);
    if (!match) return { triggered: false, command: '' };
    const command = raw.slice(match.index + match[0].length).replace(/^[\s,.;:¡!¿?]+/, '').trim();
    return { triggered: true, command };
  }

  // Palabra clave configurable: acepta "hola <frase>", "hey <frase>", etc.
  function splitConfiguredWakeCommand(value, phrase) {
    const raw = String(value || '').trim();
    if (!raw) return { triggered: false, command: '' };
    const key = normalize(phrase || 'jarvis');
    if (!key) return splitWakeCommand(raw);
    const spoken = normalize(raw);
    const prefixes = [`hola ${key}`, `hey ${key}`, `ok ${key}`, `oye ${key}`, key];
    for (const candidate of prefixes) {
      if (spoken === candidate || spoken.startsWith(candidate + ' ') || spoken.startsWith(candidate + ',')) {
        const rest = Array.from(raw).slice(Array.from(candidate).length).join('');
        return { triggered: true, command: rest.replace(/^[\s,.;:¡!¿?]+/, '').trim() };
      }
    }
    return { triggered: false, command: '' };
  }

  function sanitizePhone(value) {
    const digits = String(value || '').replace(/[\s()\-.]/g, '');
    return /^\+?[0-9]{6,18}$/.test(digits) ? digits : null;
  }

  function isAllowedActionUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:') return ALLOWED_HOSTS.has(url.hostname);
      if (url.protocol === 'tel:') return /^tel:\+?[0-9]{6,18}$/.test(url.href);
      if (url.protocol === 'sms:') return /^sms:\+?[0-9]{6,18}(\?body=[^\s]*)?$/.test(url.href);
      return false;
    } catch { return false; }
  }

  // ---------- Aritmética en español (sin eval) ----------
  // Gramática: expr := term (('+'|'-') term)* ; term := unary (('*'|'/') unary)* ;
  // unary := '-' unary | postfix ; postfix := primary '%'* ; primary := número | '(' expr ')'
  function tokenizeMath(text) {
    // "1.000" → 1000 (separador de miles) y "2,5" → 2.5 (decimal)
    const src = String(text).replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/,/g, '.');
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === ' ') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < src.length && /[0-9.]/.test(src[j])) j++;
        const num = src.slice(i, j);
        if ((num.match(/\./g) || []).length > 1 || num === '.' || num.endsWith('.')) return null;
        out.push({ t: 'n', v: Number(num) });
        i = j;
        continue;
      }
      if ('+-*/()%'.includes(c)) { out.push({ t: c }); i++; continue; }
      return null;
    }
    return out;
  }

  function evaluateExpression(text) {
    if (typeof text !== 'string' || text.length === 0 || text.length > 80) return null;
    const tokensList = tokenizeMath(text);
    if (!tokensList || !tokensList.length) return null;
    let pos = 0;
    const peek = () => tokensList[pos];
    const eat = (t) => { if (peek() && peek().t === t) { pos++; return true; } return false; };
    let failed = false;

    function primary() {
      const tk = peek();
      if (!tk) { failed = true; return 0; }
      if (tk.t === 'n') { pos++; return tk.v; }
      if (tk.t === '(') { pos++; const v = expr(); if (!eat(')')) failed = true; return v; }
      failed = true; return 0;
    }
    function postfix() {
      let v = primary();
      while (eat('%')) v = v / 100;
      return v;
    }
    function unary() {
      if (eat('-')) return -unary();
      if (eat('+')) return unary();
      return postfix();
    }
    function term() {
      let v = unary();
      for (;;) {
        if (eat('*')) v = v * unary();
        else if (eat('/')) { const d = unary(); if (d === 0) { failed = true; return 0; } v = v / d; }
        else return v;
      }
    }
    function expr() {
      let v = term();
      for (;;) {
        if (eat('+')) v = v + term();
        else if (eat('-')) v = v - term();
        else return v;
      }
    }

    const result = expr();
    if (failed || pos !== tokensList.length || !Number.isFinite(result)) return null;
    return Math.round(result * 1e10) / 1e10;
  }

  // Convierte frases como "cuánto es 15 por 3" o "calculá 20% de 850" en una expresión.
  function parseCalculation(raw) {
    const n = normalize(raw);
    const m = n.match(/^(?:cuanto (?:es|da|son|hace)|calcula(?:me|r)?|calcular|resultado de|cuanto hace)\s+(.+?)\s*\??$/);
    if (!m) return null;
    let body = m[1]
      .replace(/(\d+(?:[.,]\d+)?)\s*(?:%|por ciento)\s+de\s+(\d+(?:[.,]\d+)?)/g, '($1/100)*$2')
      .replace(/\bmultiplicado por\b/g, '*')
      .replace(/\bdividido por\b/g, '/')
      .replace(/\bdividido\b/g, '/')
      .replace(/\bentre\b/g, '/')
      .replace(/\bmenos\b/g, '-')
      .replace(/\bmas\b/g, '+')
      .replace(/\bpor\b/g, '*')
      .replace(/\bx\b/g, '*')
      .replace(/\bcon\b/g, '');
    body = body.replace(/\s+/g, ' ').trim();
    if (!body || !/\d/.test(body)) return null;
    const value = evaluateExpression(body);
    if (value === null) return null;
    return { expression: body, value };
  }

  // ---------- Temporizadores ----------
  function parseTimer(text) {
    const n = normalize(text);
    if (!/(?:temporizador|timer|cuenta regresiva|avisame|recordame|pon(?:e|eme)? una alarma)/.test(n)) return null;
    // Evita interpretar una duración negativa como positiva (por ejemplo, «-5 minutos»).
    if (/(?:^|[^a-z])-(?:\d+|[a-z]+)\s*(?:segundos?|seg|minutos?|min|horas?|h)\b/.test(n)) return null;

    const words = Object.keys(WORD_NUM).join('|');
    const quantityPattern = `(?:\\d+|${words})`;
    const durationPattern = new RegExp(`\\b(${quantityPattern})\\s*(segundos?|seg|minutos?|min|horas?|h)\\b`, 'g');
    const parts = { hours: 0, minutes: 0, seconds: 0 };
    let found = false;
    let match;

    // Admite duraciones compuestas: "1 hora 30 minutos" o "una hora y media".
    if (/\bmedia hora\b/.test(n)) {
      parts.minutes += 30;
      found = true;
    }
    while ((match = durationPattern.exec(n)) !== null) {
      const quantity = Object.prototype.hasOwnProperty.call(WORD_NUM, match[1]) ? WORD_NUM[match[1]] : Number(match[1]);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const unit = match[2];
      if (unit.startsWith('seg')) parts.seconds += quantity;
      else if (unit.startsWith('min')) parts.minutes += quantity;
      else parts.hours += quantity;
      found = true;
    }
    if (/\b(?:\d+|[a-z]+)\s*horas?\s+y\s+media\b/.test(n) && !/\bmedia hora\b/.test(n)) {
      parts.minutes += 30;
      found = true;
    }
    if (!found) return null;

    const total = parts.hours * 3600 + parts.minutes * 60 + parts.seconds;
    if (!Number.isFinite(total) || total <= 0 || total > 86400) return null;
    // Canonicaliza unidades: «1 minuto y 90 segundos» pasa a «2 minutos y 30 segundos».
    const normalized = {
      hours: Math.floor(total / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60
    };
    const labels = [];
    if (normalized.hours) labels.push(`${normalized.hours} ${normalized.hours === 1 ? 'hora' : 'horas'}`);
    if (normalized.minutes) labels.push(`${normalized.minutes} ${normalized.minutes === 1 ? 'minuto' : 'minutos'}`);
    if (normalized.seconds) labels.push(`${normalized.seconds} ${normalized.seconds === 1 ? 'segundo' : 'segundos'}`);
    return { seconds: total, label: labels.join(' y ') };
  }

  function parseTimerCommand(text) {
    const n = normalize(text);
    if (/(cancela|cancelar|borra|elimina|para)\s+(todos\s+)?(los\s+)?temporizadores/.test(n)) return { type: 'cancel' };
    if (/(que|cuales|mis)\s+temporizadores|temporizadores activos/.test(n)) return { type: 'list' };
    return null;
  }

  // ---------- Tareas ----------
  function parseTask(text) {
    const raw = String(text || '').trim();
    const n = normalize(raw);
    let m;
    if ((m = n.match(/^(?:agrega|agregar|anota|anotar|crea|crear|nueva|nuevo|suma|sumar)\s+(?:una\s+|un\s+)?(?:nueva\s+)?(?:tarea|pendiente)\s*:?\s*(.+)$/)) ||
        (m = n.match(/^(?:tarea|pendiente)\s*:\s*(.+)$/))) {
      const body = originalSuffix(raw, m[1]).slice(0, MAX_TASK_TEXT);
      return body ? { type: 'add', text: body } : null;
    }
    if ((m = n.match(/^(?:completa|completar|marca|marcar|termina|terminar)\s+(?:como hecha\s+|como hecho\s+)?(?:la |una |el )?(?:tarea|pendiente)\s*(\d+)(?:\s+como\s+(?:hecha|hecho|completada|terminada))?$/))) {
      return { type: 'done', index: Number(m[1]) };
    }
    if ((m = n.match(/^(?:borra|borrar|elimina|eliminar|quita|quitar)\s+(?:la |una |el )?(?:tarea|pendiente)\s*(\d+)$/))) {
      return { type: 'delete', index: Number(m[1]) };
    }
    if (/^(?:borra|elimina|quita)\s+(?:las |todas las )?tareas\s+(?:completadas|hechas|terminadas)$/.test(n)) return { type: 'clearDone' };
    if (/^(?:mis |ver |mostrame |decime |que |cuales )?(?:tareas|pendientes)(?: pendientes)?(?: tengo)?\??$/.test(n) || /^(?:que|cuales) tareas tengo\??$/.test(n)) {
      return { type: 'list' };
    }
    return null;
  }

  // ---------- Memoria: comandos de voz ----------
  function parseForgetCommand(text) {
    const n = normalize(text);
    const m = n.match(/^(?:olvida|borra|elimina) (?:el recuerdo de |el recuerdo |que )?(.+)$/);
    return m ? m[1].trim() : null;
  }

  // ---------- Conversación exportable ----------
  function transcript(messages, options = {}) {
    const name = options.name || 'Huésped';
    const assistant = options.assistantName || 'JARVIS';
    const list = Array.isArray(messages) ? messages : [];
    const lines = [
      `${assistant} · conversación exportada`,
      `Huésped: ${name}`,
      `Exportado: ${new Date(options.exportedAt || Date.now()).toLocaleString('es-AR')}`,
      '----------------------------------------'
    ];
    for (const m of list) {
      const who = m.role === 'user' ? name : assistant;
      const when = m.at ? new Date(m.at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      lines.push(`[${when}] ${who}:`);
      lines.push(String(m.text || ''));
      lines.push('');
    }
    return lines.join('\n');
  }

  // ---------- Payload para la IA ----------
  function styleTone(style) {
    if (style === 'Cercano') return 'Usá un tono cálido, natural y amigable.';
    if (style === 'Directo') return 'Respondé de forma breve, clara y directa.';
    return 'Usá un tono profesional, preciso y ordenado.';
  }

  function buildGroqPayload(messages, options = {}) {
    const limit = options.maxMessages || 12;
    const history = (Array.isArray(messages) ? messages : [])
      .filter(m => (m.role === 'user' || m.role === 'assistant') && m.text && !m.error)
      .slice(-limit)
      .map(m => ({ role: m.role, content: String(m.text) }));
    const lastUserIndex = history.map(m => m.role).lastIndexOf('user');
    const lastUser = lastUserIndex >= 0 ? history[lastUserIndex].content : '';
    const memory = options.shareMemory === false ? [] : rankMemories(options.memories || [], lastUser, 8).filter(m => !isSensitiveMemory(m.text)).map(m => m.text);
    if (lastUserIndex >= 0) {
      history[lastUserIndex].content += `\n\n[Preferencia de estilo: ${styleTone(options.style)} Respondé en español argentino.]`;
    }
    return { messages: history, memory };
  }

  return {
    APP_VERSION, MAX_INPUT, MAX_TASKS, MAX_MEMORY_TEXT, MAX_TASK_TEXT,
    normalize, tokens, parseMemorySaveCommand, extractAutomaticMemory, isSensitiveMemory, classifyMemory, upsertMemory, rankMemories,
    splitWakeCommand, splitConfiguredWakeCommand, sanitizePhone, isAllowedActionUrl,
    evaluateExpression, parseCalculation, parseTimer, parseTimerCommand, parseTask, parseForgetCommand,
    transcript, styleTone, buildGroqPayload, originalSuffix
  };
});
