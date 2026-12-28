/* JARVIS 2.7 — núcleo puro del motor de acciones: lista blanca, validación, riesgo, plan, recordatorios.
   Todo lo que salga del modelo se trata como dato no confiable. Sin DOM, sin eval. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.JarvisActions = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX_STEPS = 8;
  const SETTINGS = ['wifi', 'bluetooth', 'display', 'sound', 'battery', 'notifications', 'apps', 'location', 'date', 'nfc', 'airplane', 'storage', 'dnd', 'general'];
  const MEDIA = ['play', 'pause', 'toggle', 'next', 'previous'];
  const RISK = { low: 1, medium: 2, high: 3 };
  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const fail = (e) => ({ ok: false, error: e });
  const good = (args) => ({ ok: true, args });
  const PKG = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+){1,8}$/;
  const PHONE = /^\+?[0-9][0-9 \-()]{4,18}[0-9]$/;

  const TOOLS = {
    open_app: { risk: 'medium', label: 'Abrir app', native: true, validate(a) {
      const pkg = clean(a.package, 120), name = clean(a.name || a.app, 60);
      if (pkg) return PKG.test(pkg) ? good({ package: pkg }) : fail('Paquete inválido.');
      return name ? good({ name }) : fail('Indicá qué app abrir.');
    } },
    open_settings: { risk: 'low', label: 'Abrir ajustes', native: true, validate(a) {
      const s = clean(a.screen, 24).toLowerCase();
      return SETTINGS.includes(s) ? good({ screen: s }) : fail('Pantalla de ajustes no permitida.');
    } },
    flashlight: { risk: 'low', label: 'Linterna', native: true, validate(a) {
      return typeof a.on === 'boolean' ? good({ on: a.on }) : fail('Indicá on true/false.');
    } },
    media: { risk: 'low', label: 'Multimedia', native: true, validate(a) {
      const c = clean(a.command, 12).toLowerCase();
      const provider = clean(a.provider, 24).toLowerCase();
      if (provider && !['youtube_music', 'spotify'].includes(provider)) return fail('Proveedor multimedia no permitido.');
      if (!MEDIA.includes(c)) return fail('Comando multimedia inválido.');
      return good(provider ? { command: c, provider } : { command: c });
    } },
    navigate: { risk: 'medium', label: 'Navegar', native: true, validate(a) {
      const q = clean(a.query, 160);
      return q.length >= 2 ? good({ query: q }) : fail('Destino vacío.');
    } },
    prepare_call: { risk: 'high', label: 'Preparar llamada', native: true, validate(a) {
      const n = clean(a.number, 24);
      return PHONE.test(n) ? good({ number: n }) : fail('Número de teléfono inválido.');
    } },
    prepare_sms: { risk: 'high', label: 'Preparar mensaje', native: true, validate(a) {
      const n = clean(a.number, 24), t = clean(a.text, 480);
      if (!PHONE.test(n)) return fail('Número de teléfono inválido.');
      return t ? good({ number: n, text: t }) : fail('Mensaje vacío.');
    } },
    set_timer: { risk: 'medium', label: 'Temporizador', native: true, validate(a) {
      const s = Math.round(Number(a.seconds));
      if (!Number.isFinite(s) || s < 1 || s > 86400) return fail('El temporizador va de 1 s a 24 h.');
      return good({ seconds: s, label: clean(a.label, 60) });
    } },
    set_alarm: { risk: 'medium', label: 'Alarma', native: true, validate(a) {
      const h = Number(a.hour), m = Number(a.minute);
      if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) return fail('Hora de alarma inválida.');
      return good({ hour: h, minute: m, label: clean(a.label, 60) });
    } },
    remind: { risk: 'medium', label: 'Recordatorio', native: true, validate(a) {
      const at = Date.parse(a.at), text = clean(a.text, 200);
      if (!Number.isFinite(at)) return fail('Fecha de recordatorio inválida.');
      if (at < Date.now() - 60000) return fail('El recordatorio ya pasó.');
      if (at > Date.now() + 366 * 86400000) return fail('Máximo un año hacia adelante.');
      return text ? good({ at: new Date(at).toISOString(), text }) : fail('Texto de recordatorio vacío.');
    } },
    share_text: { risk: 'medium', label: 'Compartir texto', native: true, validate(a) {
      const t = clean(a.text, 4000);
      return t ? good({ text: t }) : fail('Texto vacío.');
    } },
    create_event: { risk: 'medium', label: 'Evento de calendario', native: true, validate(a) {
      const title = clean(a.title, 120), b = Date.parse(a.begin);
      if (!title || !Number.isFinite(b)) return fail('Evento incompleto.');
      const e = a.end ? Date.parse(a.end) : b + 3600000;
      return good({ title, begin: new Date(b).toISOString(), end: new Date(Number.isFinite(e) && e > b ? e : b + 3600000).toISOString() });
    } },
    add_task: { risk: 'low', label: 'Crear tarea', native: false, validate(a) {
      const t = clean(a.text, 200); return t ? good({ text: t }) : fail('Tarea vacía.');
    } },
    add_memory: { risk: 'low', label: 'Guardar en memoria', native: false, validate(a) {
      const t = clean(a.text, 400); return t ? good({ text: t }) : fail('Memoria vacía.');
    } },
    speak: { risk: 'low', label: 'Decir en voz alta', native: false, validate(a) {
      const t = clean(a.text, 400); return t ? good({ text: t }) : fail('Texto vacío.');
    } }
  };

  function validateStep(step) {
    if (!step || typeof step !== 'object' || Array.isArray(step)) return fail('Paso inválido.');
    const name = clean(step.tool, 32);
    if (!Object.prototype.hasOwnProperty.call(TOOLS, name)) return fail(`Herramienta no permitida: ${name || 'sin nombre'}.`);
    const t = TOOLS[name];
    const args = step.args && typeof step.args === 'object' && !Array.isArray(step.args) ? step.args : {};
    const v = t.validate(args);
    if (!v.ok) return fail(`${t.label}: ${v.error}`);
    return { ok: true, tool: name, args: v.args, risk: t.risk, label: t.label, native: t.native };
  }
  function validatePlan(plan) {
    if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) return { ok: false, errors: ['El plan no tiene pasos.'], steps: [] };
    const errors = [], steps = [];
    if (plan.steps.length > MAX_STEPS) errors.push(`Máximo ${MAX_STEPS} pasos por plan.`);
    plan.steps.slice(0, MAX_STEPS).forEach((s, i) => { const r = validateStep(s); if (r.ok) steps.push(r); else errors.push(`Paso ${i + 1}: ${r.error}`); });
    const risk = steps.reduce((m, s) => (RISK[s.risk] > RISK[m] ? s.risk : m), 'low');
    // Every agent-proposed step requires a fresh human approval, including low-risk steps.
    return { ok: !errors.length, errors, steps, risk, needsApproval: true };
  }
  function extractPlan(text) {
    const src = String(text || '');
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(src);
    const candidates = [];
    if (fence) candidates.push(fence[1]);
    const i = src.indexOf('{"steps"'); if (i >= 0) candidates.push(src.slice(i));
    for (const c of candidates) {
      let s = c.trim();
      for (let end = s.lastIndexOf('}'); end > 0; end = s.lastIndexOf('}', end - 1)) {
        try { const o = JSON.parse(s.slice(0, end + 1)); if (o && Array.isArray(o.steps)) return { goal: clean(o.goal, 160), steps: o.steps }; } catch (e) { /* sigue */ }
      }
    }
    return null;
  }
  function describeStep(s) {
    const a = s.args;
    switch (s.tool) {
      case 'open_app': return `Abrir ${a.name || a.package}`;
      case 'open_settings': return `Abrir ajustes: ${a.screen}`;
      case 'flashlight': return a.on ? 'Encender linterna' : 'Apagar linterna';
      case 'media': return `Multimedia: ${a.command}`;
      case 'navigate': return `Navegar a ${a.query}`;
      case 'prepare_call': return `Preparar llamada a ${a.number} (vos tocás llamar)`;
      case 'prepare_sms': return `Preparar mensaje a ${a.number} (vos tocás enviar)`;
      case 'set_timer': return `Temporizador de ${fmtDur(a.seconds)}${a.label ? ' · ' + a.label : ''}`;
      case 'set_alarm': return `Alarma ${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}${a.label ? ' · ' + a.label : ''}`;
      case 'remind': return `Recordatorio "${a.text}" el ${new Date(a.at).toLocaleString('es-AR')}`;
      case 'share_text': return 'Compartir texto con otra app';
      case 'create_event': return `Evento "${a.title}" el ${new Date(a.begin).toLocaleString('es-AR')}`;
      case 'add_task': return `Crear tarea: ${a.text}`;
      case 'add_memory': return `Guardar en memoria: ${a.text}`;
      case 'speak': return 'Decir en voz alta';
      default: return s.label;
    }
  }
  function fmtDur(sec) {
    if (sec % 3600 === 0) return `${sec / 3600} h`;
    if (sec >= 3600) return `${Math.floor(sec / 3600)} h ${Math.round((sec % 3600) / 60)} min`;
    if (sec % 60 === 0) return `${sec / 60} min`;
    return sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`;
  }
  function agentPrompt(goal) {
    const list = Object.keys(TOOLS).join(', ');
    return `Necesito que trabajes en MODO AGENTE. Objetivo: ${clean(goal, 400)}.\n` +
      `Respondé primero con 1-3 líneas en español argentino y después UN bloque \`\`\`json con este formato exacto: {"goal":"...","steps":[{"tool":"...","args":{...}}]}.\n` +
      `Herramientas permitidas (no existe ninguna otra): ${list}.\n` +
      `Argumentos: open_app{name|package}; open_settings{screen:${SETTINGS.join('|')}}; flashlight{on:boolean}; media{command:${MEDIA.join('|')}}; navigate{query}; prepare_call{number}; prepare_sms{number,text}; set_timer{seconds,label}; set_alarm{hour,minute,label}; remind{at:ISO-8601,text}; share_text{text}; create_event{title,begin,end}; add_task{text}; add_memory{text}; speak{text}.\n` +
      `Máximo ${MAX_STEPS} pasos. No inventes números ni datos que no te di. Si falta información, no pongas el paso y preguntámelo. Las llamadas y mensajes sólo se preparan: yo hago el envío final. No afirmes que ya ejecutaste nada; la app valida y ejecuta con mi aprobación.`;
  }

  /* ---------- recordatorios en lenguaje natural ---------- */
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const NUMS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, media: 0.5 };
  const num = (w) => (/^\d+(?:[.,]\d+)?$/.test(w) ? Number(w.replace(',', '.')) : NUMS[w]);
  const DAYS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
  function parseReminder(input, now) {
    const raw = clean(input, 400), t = norm(raw);
    const m = /^(?:recordame|recuerdame|acordate de|avisame|recordarme)\s+(.*)$/.exec(t);
    if (!m) return null;
    const base = now ? new Date(now) : new Date();
    let rest = m[1], when = null;
    const rel = /^(?:en|dentro de)\s+(\w+(?:[.,]\d+)?)\s*(?:y media\s*)?(segundos?|minutos?|min|horas?|hs?|dias?)\s*(.*)$/.exec(rest);
    if (rel) {
      let n = num(rel[1]); if (n == null) return { error: 'No entendí cuánto falta.' };
      if (/y media/.test(rest.slice(0, 40)) && /hora/.test(rel[2])) n += 0.5;
      const u = rel[2][0] === 's' ? 1000 : rel[2][0] === 'm' ? 60000 : rel[2][0] === 'h' ? 3600000 : 86400000;
      when = new Date(base.getTime() + n * u); rest = rel[3];
    } else {
      const abs = /^(?:(hoy|manana|pasado manana|el (lunes|martes|miercoles|jueves|viernes|sabado|domingo))\s+)?(?:a las?\s+)(\d{1,2})(?::(\d{2}))?\s*(?:hs?|horas)?\s*(de la manana|de la tarde|de la noche|am|pm)?\s*(.*)$/.exec(rest);
      if (!abs) return { error: 'Decime cuándo: "en 10 minutos…" o "mañana a las 9…".' };
      let h = Number(abs[3]); const mi = abs[4] ? Number(abs[4]) : 0;
      if (/tarde|noche|pm/.test(abs[5] || '') && h < 12) h += 12;
      if (h > 23 || mi > 59) return { error: 'Hora inválida.' };
      const d = new Date(base); d.setHours(h, mi, 0, 0);
      if (abs[1] === 'manana') d.setDate(d.getDate() + 1);
      else if (abs[1] === 'pasado manana') d.setDate(d.getDate() + 2);
      else if (abs[2]) { let add = (DAYS[abs[2]] - d.getDay() + 7) % 7; if (add === 0 && d <= base) add = 7; d.setDate(d.getDate() + add); }
      else if (d <= base) d.setDate(d.getDate() + 1);
      when = d; rest = abs[6];
    }
    const text = clean(rest.replace(/^(?:de|que|para)\s+/, ''), 200) || 'Recordatorio';
    // conservar mayúsculas originales del texto si es posible
    const idx = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').lastIndexOf(text);
    const original = idx >= 0 ? clean(raw.slice(idx, idx + text.length), 200) : text;
    return { at: when.toISOString(), text: original };
  }

  /* ---------- auditoría ---------- */
  const ACTION_STATUSES = ['SUCCESS', 'FAILED', 'UNKNOWN'];
  function resultStatus(result) {
    if (result && ACTION_STATUSES.includes(result.status)) return result.status;
    if (!result || !result.ok) return 'FAILED';
    return result.verified === false ? 'UNKNOWN' : 'SUCCESS';
  }
  function auditEntry(step, result, now) {
    return { at: new Date(now || Date.now()).toISOString(), tool: step.tool, risk: step.risk, status: resultStatus(result), detail: clean(result.detail || result.error || '', 160) };
  }
  function pushAudit(list, entry, max) { const out = (Array.isArray(list) ? list : []).concat([entry]); return out.slice(-(max || 100)); }

  /* ---------- ejecutor (máquina de estados) ---------- */
  async function runPlan(plan, host, opts) {
    const o = Object.assign({ stepTimeoutMs: 110000, totalTimeoutMs: 600000 }, opts || {});
    const started = Date.now(), results = [];
    let state = 'VALIDATING', hasUnknown = false;
    const emit = (s) => { state = s; if (host.onState) host.onState(s); };
    const check = validatePlan(plan);
    if (!check.ok) { emit('FAILED'); return { state, results, errors: check.errors }; }
    for (let index = 0; index < check.steps.length; index += 1) {
      const step = check.steps[index];
      if (host.cancelled && host.cancelled()) { emit('CANCELLED'); return { state, results, errors: [] }; }
      if (Date.now() - started > o.totalTimeoutMs) { emit('FAILED'); return { state, results, errors: ['Se agotó el tiempo total del plan.'] }; }
      const recheck = validateStep({ tool: step.tool, args: step.args });
      if (!recheck.ok) { results.push({ step, ok: false, error: recheck.error }); emit('FAILED'); return { state, results, errors: [recheck.error] }; }
      // Ask again immediately before each individual step. No approval carries over to the next one.
      emit('WAITING_APPROVAL');
      const oneStep = { ok: true, errors: [], steps: [recheck], risk: recheck.risk, needsApproval: true, goal: plan.goal || '' };
      const approved = host.approve ? await host.approve(oneStep, { index: index + 1, total: check.steps.length }) : false;
      if (!approved) { emit('CANCELLED'); return { state, results, errors: [] }; }
      if (host.cancelled && host.cancelled()) { emit('CANCELLED'); return { state, results, errors: [] }; }
      emit('EXECUTING');
      let res;
      let timeoutHandle = null;
      try {
        const timeout = new Promise((resolve) => {
          timeoutHandle = setTimeout(() => resolve({ ok: false, error: 'Tiempo agotado.' }), o.stepTimeoutMs);
        });
        res = await Promise.race([Promise.resolve(host.exec(recheck)), timeout]);
      } catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
      finally { if (timeoutHandle !== null) clearTimeout(timeoutHandle); }
      res = res || { ok: false, error: 'Sin respuesta.' };
      const status = resultStatus(res);
      const normalized = { ...res, status, ok: status !== 'FAILED', verified: status === 'SUCCESS' };
      results.push({ step: recheck, status, ok: normalized.ok, verified: normalized.verified, detail: normalized.detail, error: normalized.error });
      if (host.onStep) host.onStep(recheck, normalized);
      if (normalized.cancelled) { emit('CANCELLED'); return { state, results, errors: [] }; }
      if (status === 'FAILED') { emit('FAILED'); return { state, results, errors: [normalized.error || 'Falló un paso.'] }; }
      if (status === 'UNKNOWN') hasUnknown = true;
    }
    emit('VERIFYING');
    if (hasUnknown) { emit('UNKNOWN'); return { state, results, errors: [], status: 'UNKNOWN' }; }
    emit('COMPLETED');
    return { state, results, errors: [], status: 'SUCCESS' };
  }

  return { MAX_STEPS, SETTINGS, MEDIA, TOOLS, validateStep, validatePlan, extractPlan, describeStep, agentPrompt, parseReminder, resultStatus, auditEntry, pushAudit, runPlan, fmtDur, clean };
});
