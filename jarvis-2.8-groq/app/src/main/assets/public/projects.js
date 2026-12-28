/* JARVIS 2.9 — Proyectos del teléfono: abrir, explicar y mejorar código con Groq.
   El archivo completo vive en Android; acá solo llegan fragmentos. Escribir siempre pasa por un diálogo de Android. */
(function (root) {
  'use strict';

  /* ---------- núcleo puro (probado en tests/projects.test.cjs) ---------- */
  const EDIT_RE = /<{7}\s*BUSCAR[^\n]*\n([\s\S]*?)\n?={7}[^\n]*\n([\s\S]*?)\n?>{7}\s*REEMPLAZAR[^\n]*/g;
  function parseEdits(text) {
    const src = String(text || '').replace(/\r\n/g, '\n');
    const edits = [];
    let m; EDIT_RE.lastIndex = 0;
    while ((m = EDIT_RE.exec(src))) edits.push({ search: stripFence(m[1]), replace: stripFence(m[2]) });
    const prose = src.replace(EDIT_RE, '').replace(/```[a-z]*\n?\s*```/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { edits, prose };
  }
  function stripFence(s) { return String(s).replace(/^```[a-z]*\n/i, '').replace(/\n```\s*$/, ''); }
  function parseTool(text) {
    const lines = String(text || '').trim().split('\n').map((l) => l.trim().replace(/^[`*>\s-]+|[`*\s]+$/g, '')).filter(Boolean);
    if (!lines.length || lines.length > 4) return null;
    const out = [];
    for (const l of lines) {
      let m = l.match(/^LEER\s+(?:l[ií]neas?\s+)?(\d{1,7})\s*(?:-|a|hasta)\s*(\d{1,7})$/i);
      if (m) { const from = +m[1], to = Math.min(+m[2], +m[1] + 199); if (to >= from) { out.push({ type: 'read', from, to }); continue; } }
      m = l.match(/^BUSCAR_TEXTO\s*:\s*(.{2,200})$/i);
      if (m) { out.push({ type: 'search', query: m[1].replace(/^["“']|["”']$/g, '') }); continue; }
      return null;
    }
    return out.length ? out : null;
  }
  function formatOutline(o) {
    const head = `Archivo: ${o.name} · ${o.lines} líneas · ${Math.round(o.chars / 1024)} KB` + (o.embeddedChars > 50000 ? ` · ${Math.round(o.embeddedChars / 1048576 * 10) / 10} MB son datos incrustados (imágenes, sonidos o juegos) que no se muestran` : '');
    const items = (o.items || []).map((i) => `${i.line}| ${i.text}`).join('\n');
    return `${head}\n\nMAPA DEL ARCHIVO (línea | contenido):\n${items || '(sin marcas reconocibles)'}`;
  }
  const Core = { parseEdits, parseTool, formatOutline };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Core; return; }
  root.JarvisProjectsCore = Core;

  /* ---------- interfaz ---------- */
  (function boot(tries) {
    const H = root.JarvisHost;
    if (!H) { if ((tries || 0) < 100) setTimeout(() => boot((tries || 0) + 1), 100); return; }
    const $ = (id) => document.getElementById(id);
    const N = () => (root.JarvisNative && typeof root.JarvisNative.projectOutline === 'function' ? root.JarvisNative : null);
    const MAX_ROUNDS = 6;
    let session = []; let busy = false; let proposal = null; let seq = 0; let folder = null;
    const aiWaiting = new Map(), writeWaiting = new Map();

    // Las respuestas de Groq para proyectos usan su propio prefijo; el resto sigue yendo al chat.
    const previousAI = root.onJarvisNativeAIResult;
    root.onJarvisNativeAIResult = function (id, json) {
      const w = aiWaiting.get(String(id));
      if (!w) return previousAI && previousAI.apply(this, arguments);
      aiWaiting.delete(String(id)); clearTimeout(w.t);
      try { const r = JSON.parse(json); r.ok ? w.resolve(String(r.text || '')) : w.reject(new Error(r.error || 'Error de Groq.')); }
      catch (e) { w.reject(new Error('Respuesta nativa inválida.')); }
    };
    function ask(messages) {
      return new Promise((resolve, reject) => {
        const n = root.JarvisNative;
        if (!n || typeof n.askGroq !== 'function') { reject(new Error('Esta función necesita la app Android de JARVIS.')); return; }
        const id = 'proj-' + (++seq) + '-' + Date.now();
        const t = setTimeout(() => { aiWaiting.delete(id); reject(new Error('Groq tardó demasiado. Probá de nuevo.')); }, 180000);
        aiWaiting.set(id, { resolve, reject, t });
        const st = H.state();
        try { n.askGroq(JSON.stringify({ requestId: id, projectMode: true, messages, memory: [], model: st.groqModel || 'openai/gpt-oss-120b', maxTokens: 3000 })); }
        catch (e) { aiWaiting.delete(id); clearTimeout(t); reject(e); }
      });
    }

    function parse(json) { try { return JSON.parse(json); } catch (e) { return { ok: false, error: 'Respuesta inválida.' }; } }
    function setBusy(v, label) { busy = v; const b = $('projectBusy'); if (b) b.textContent = v ? (label || 'PENSANDO…') : 'LISTO'; const a = $('projectAskBtn'); if (a) a.disabled = v; }
    function log(role, text) {
      const message = String(text || '');
      const box = $('projectLog');
      if (box) { const d = document.createElement('div'); d.className = 'project-msg ' + role; d.textContent = message; box.append(d); d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      if (role === 'assistant' || role === 'assistant error') { H.addMessage('assistant', message.slice(0, 3500)); const st = H.state(); if (st.voice && typeof H.speak === 'function') H.speak(message.slice(0, 1200)); }
    }

    function info() { const n = N(); return n ? parse(n.projectInfo()) : { open: false }; }
    function renderFile() {
      const i = info(); const card = $('projectFileCard'), work = $('projectWorkPanel'), chip = $('projectStatusChip');
      if (card) card.hidden = !i.open; if (work) work.hidden = !i.open;
      if (chip) chip.textContent = i.open ? 'PROYECTO ABIERTO' : 'SIN PROYECTO';
      if (i.open) { $('projectFileName').textContent = i.name; $('projectFileMeta').textContent = ` · ${i.lines} líneas · ${Math.round(i.chars / 1024)} KB`; }
      const u = $('projectUndoBtn'); if (u) u.disabled = !i.hasBackup;
      renderRecents();
    }
    function renderRecents() {
      const box = $('projectRecents'); if (!box) return; box.textContent = '';
      const list = (H.state().projectRecents || []).slice(0, 6); if (!list.length) return;
      const t = document.createElement('div'); t.className = 'small-note'; t.textContent = 'RECIENTES'; box.append(t);
      list.forEach((r) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pill project-recent'; b.textContent = r.name; b.addEventListener('click', () => openUri(r.uri, r.name)); box.append(b); });
    }
    function remember(uri, name) {
      const st = H.state(); const list = (st.projectRecents || []).filter((r) => r.uri !== uri);
      list.unshift({ uri, name: String(name).slice(0, 120), at: Date.now() }); st.projectRecents = list.slice(0, 8); H.persist();
    }
    function openUri(uri, name) { const n = N(); if (!n) return; setBusy(true, 'ABRIENDO…'); n.openProjectFile(uri, name || ''); }

    root.onJarvisNativeProjectOpened = (json) => {
      setBusy(false); const r = parse(json);
      if (!r.ok) { if (!r.cancelled) H.showToast(r.error || 'No pude abrir el archivo.'); return; }
      session = []; proposal = null; renderEdits(); const lg = $('projectLog'); if (lg) lg.textContent = '';
      remember(r.uri, r.name); renderFile();
      log('assistant', `Abrí “${r.name}” (${r.lines} líneas). ¿Querés que te lo explique o que mejore algo?`);
    };
    root.onJarvisNativeProjectFolder = (json) => {
      const r = parse(json); const box = $('projectFolderList');
      if (!r.ok) { if (!r.cancelled) H.showToast(r.error || 'No pude leer la carpeta.'); return; }
      folder = r; if (!box) return; box.hidden = false; box.textContent = '';
      const h = document.createElement('div'); h.className = 'small-note'; h.textContent = `CARPETA ${r.folder} · ${r.files.length} archivos de código`; box.append(h);
      r.files.forEach((f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'project-item'; b.textContent = f.path; b.addEventListener('click', () => openUri(f.uri, f.path)); box.append(b); });
      if (!r.files.length) { const p = document.createElement('p'); p.className = 'small-note'; p.textContent = 'No encontré archivos de código (HTML, CSS, JS, Kotlin, Python…) en esa carpeta.'; box.append(p); }
    };
    root.onJarvisNativeProjectResult = (id, json) => {
      const r = parse(json);
      if (id === 'copy') { H.showToast(r.ok ? 'Copia guardada.' : (r.error || 'No se guardó la copia.')); return; }
      const w = writeWaiting.get(String(id)); if (w) { writeWaiting.delete(String(id)); w(r); }
    };

    function context() {
      const n = N(); const o = parse(n.projectOutline());
      if (!o.ok) throw new Error(o.error || 'No pude leer el proyecto.');
      const first = parse(n.projectReadLines(1, 60));
      const files = folder && folder.files && folder.files.length ? `\n\nOtros archivos de la carpeta: ${folder.files.slice(0, 60).map((f) => f.path).join(', ')}` : '';
      return formatOutline(o).slice(0, 6000) + files.slice(0, 1500) + `\n\nPRIMERAS LÍNEAS:\n${(first.text || '').slice(0, 3500)}`;
    }
    function runTools(tools) {
      const n = N();
      return tools.map((t) => {
        if (t.type === 'read') { const r = parse(n.projectReadLines(t.from, t.to)); return `LÍNEAS ${t.from}-${t.to}:\n${r.ok ? r.text : r.error}`; }
        const r = parse(n.projectSearch(t.query));
        if (!r.ok) return r.error;
        return r.hits.length ? `“${t.query}” aparece en:\n` + r.hits.map((h) => `${h.line}| ${h.text}`).join('\n') : `“${t.query}” no aparece en el archivo.`;
      }).join('\n\n').slice(0, 9500);
    }

    async function request(text) {
      const value = String(text || '').trim(); if (!value || busy) return;
      if (!info().open) { H.showToast('Primero abrí un archivo.'); return; }
      log('user', value); setBusy(true);
      try {
        const first = session.length === 0;
        session.push({ role: 'user', content: (first ? context() + '\n\nPEDIDO DEL USUARIO: ' : 'PEDIDO DEL USUARIO: ') + value });
        for (let round = 0; round <= MAX_ROUNDS; round++) {
          const reply = (await ask(session)).trim();
          session.push({ role: 'assistant', content: reply.slice(0, 6000) });
          const tools = round < MAX_ROUNDS ? Core.parseTool(reply) : null;
          if (tools) {
            setBusy(true, tools[0].type === 'read' ? `LEYENDO ${tools[0].from}-${tools[0].to}` : 'BUSCANDO…');
            session.push({ role: 'user', content: 'RESULTADO:\n' + runTools(tools) });
            continue;
          }
          const p = Core.parseEdits(reply);
          if (p.prose) log('assistant', p.prose);
          if (p.edits.length) await propose(p.edits);
          else if (!p.prose) log('assistant', reply);
          break;
        }
      } catch (e) { log('assistant error', (e && e.message) || 'No pude consultar Groq.'); }
      finally { setBusy(false); session = session.slice(-10); }
    }

    async function propose(edits, retried) {
      const r = parse(N().projectPreviewEdits(JSON.stringify(edits)));
      const bad = (r.results || []).filter((x) => !x.ok);
      if (!r.ok && bad.length && !retried) {
        // Un reintento automático: le cuento a Groq qué bloques no coincidieron.
        setBusy(true, 'CORRIGIENDO…');
        session.push({ role: 'user', content: 'Estos bloques no se pueden aplicar: ' + bad.map((b) => `#${b.index}: ${b.error}`).join('; ') + '. Leé de nuevo esas líneas con LEER y mandá todos los bloques corregidos.' });
        for (let i = 0; i < 4; i++) {
          const reply = (await ask(session)).trim(); session.push({ role: 'assistant', content: reply.slice(0, 6000) });
          const tools = Core.parseTool(reply);
          if (tools) { session.push({ role: 'user', content: 'RESULTADO:\n' + runTools(tools) }); continue; }
          const p2 = Core.parseEdits(reply);
          if (p2.edits.length) return propose(p2.edits, true);
          if (p2.prose) log('assistant', p2.prose); return;
        }
        return;
      }
      proposal = { edits, report: r }; renderEdits();
      H.addMessage('assistant', r.ok ? 'Preparé ' + edits.length + ' cambio(s) para el proyecto. Decí “aplicar cambios” para abrir la confirmación de Android, o “descartar cambios” para rechazarlos.' : 'Encontré cambios que no coinciden exactamente con el archivo. No escribí nada; estoy revisando el contexto antes de volver a proponerlos.');
    }

    function renderEdits() {
      const box = $('projectEdits'), list = $('projectEditsList'); if (!box || !list) return;
      list.textContent = ''; box.hidden = !proposal || !proposal.edits; if (box.hidden) return;
      const res = proposal.report.results || [];
      $('projectEditsCount').textContent = String(proposal.edits.length);
      proposal.edits.forEach((e, i) => {
        const r = res[i] || {}; const card = document.createElement('details'); card.className = 'project-edit' + (r.ok ? '' : ' bad');
        const s = document.createElement('summary'); s.textContent = r.ok ? `Cambio ${i + 1} · línea ${r.line} · −${r.removed} +${r.added}` : `Cambio ${i + 1} · no coincide: ${r.error}`;
        const del = document.createElement('pre'); del.className = 'del'; del.textContent = e.search.slice(0, 4000);
        const add = document.createElement('pre'); add.className = 'add'; add.textContent = e.replace.slice(0, 4000);
        card.append(s, del, add); list.append(card);
      });
      $('projectApplyBtn').disabled = !proposal.report.ok;
    }

    function write(kind, edits) {
      return new Promise((resolve) => {
        const id = 'pw' + (++seq) + '-' + Date.now(); writeWaiting.set(id, resolve);
        if (kind === 'undo') N().undoProjectEdit(id); else N().applyProjectEdits(id, JSON.stringify(edits));
      });
    }
    async function applyProposal() {
      if (!proposal || !proposal.report.ok) return;
      setBusy(true, 'ESPERANDO TU OK…');
      const r = await write('apply', proposal.edits); setBusy(false);
      if (r.ok) {
        log('assistant', `Listo: guardé ${proposal.edits.length} cambio(s). Si algo no te gusta, tocá “Deshacer último cambio”.`);
        session.push({ role: 'user', content: 'Apliqué tus cambios en el archivo. Si sigo pidiendo cosas, volvé a leer las líneas antes de editar.' });
        proposal = null; renderEdits(); renderFile();
      } else { H.showToast(r.error || 'No se guardaron los cambios.'); H.addMessage('assistant', r.error || 'Android no confirmó la escritura. No di por guardados los cambios.'); }
    }

    function bind() {
      const n = N();
      $('projectPickFile')?.addEventListener('click', () => { if (!n) { H.showToast('Esta función necesita la app Android de JARVIS.'); return; } n.pickProjectFile(); });
      $('projectPickFolder')?.addEventListener('click', () => { if (!n) { H.showToast('Esta función necesita la app Android de JARVIS.'); return; } n.pickProjectFolder(); });
      $('projectAskBtn')?.addEventListener('click', () => { const f = $('projectRequest'); const v = f.value; f.value = ''; request(v); });
      document.querySelectorAll('[data-project-ask]').forEach((b) => b.addEventListener('click', () => request(b.dataset.projectAsk)));
      $('projectResetBtn')?.addEventListener('click', () => { session = []; proposal = null; renderEdits(); const l = $('projectLog'); if (l) l.textContent = ''; });
      $('projectApplyBtn')?.addEventListener('click', applyProposal);
      $('projectDiscardBtn')?.addEventListener('click', () => { proposal = null; renderEdits(); session.push({ role: 'user', content: 'Descarté esos cambios.' }); H.addMessage('assistant', 'Descarté la propuesta. El archivo original no fue modificado.'); });
      $('projectUndoBtn')?.addEventListener('click', async () => { const r = await write('undo'); if (r.ok) { log('assistant', 'Volví el archivo a cómo estaba antes del último cambio.'); session.push({ role: 'user', content: 'Deshice tu último cambio.' }); } else if (!r.cancelled) H.showToast(r.error || 'No pude deshacer.'); renderFile(); });
      $('projectCopyBtn')?.addEventListener('click', () => { const i = info(); const name = String(i.name || 'proyecto.html').split('/').pop().replace(/(\.[^.]+)?$/, (ext) => '-jarvis' + (ext || '.html')); n && n.saveProjectCopy(name); });
      document.querySelectorAll('[data-view="projects"]').forEach((b) => b.addEventListener('click', renderFile));
      renderFile();
    }

    // Desde el chat o la voz: "abrí mis proyectos", "mejorá la interfaz de mi proyecto".
    const agent = root.JarvisAgent;
    if (agent && typeof agent.preCommand === 'function') {
      const original = agent.preCommand;
      agent.preCommand = function (raw) {
        const t = H.normalize(String(raw || ''));
        const current = info();
        const wantsFolder = /\b(?:abrir|abre|abri|abrime|seleccionar)\s+(?:una\s+)?carpeta(?:\s+de\s+proyecto)?\b/.test(t);
        const wantsFile = /\b(?:mis proyectos|abrir proyecto|abre proyecto|abri proyecto|modo proyecto|abrir archivo del proyecto|seleccionar archivo del proyecto)\b/.test(t);
        if (wantsFolder || wantsFile) {
          H.goView('projects'); renderFile();
          if (!current.open) {
            const picker = $(wantsFolder ? 'projectPickFolder' : 'projectPickFile');
            if (picker) picker.click();
            H.addMessage('assistant', wantsFolder
              ? 'Abrí el selector seguro de Android. Elegí la carpeta del proyecto para que pueda revisar sus archivos.'
              : 'Abrí el selector seguro de Android. Elegí el archivo del proyecto que querés que revise.');
          } else {
            H.addMessage('assistant', 'Ya tengo abierto "' + current.name + '". Podés pedirme que lo explique, revise o mejore.');
          }
          return true;
        }
        if (/\b(?:aplica|aplicar|aplicá|guarda|guardar|escribe|escribir)\s+(?:los\s+)?cambios\b/.test(t)) {
          if (!proposal || !proposal.report || !proposal.report.ok) {
            H.addMessage('assistant', 'No hay una propuesta válida pendiente para aplicar. Primero pedime que revise o modifique el proyecto.');
          } else {
            H.addMessage('assistant', 'Voy a solicitar la escritura. Android te mostrará su confirmación; el archivo no cambia hasta que la aceptes.');
            applyProposal();
          }
          return true;
        }
        if (/\b(?:descarta|descartar|rechaza|rechazar)\s+(?:los\s+)?cambios\b/.test(t)) {
          if (proposal) { proposal = null; renderEdits(); session.push({ role: 'user', content: 'Descarté esos cambios.' }); H.addMessage('assistant', 'Descarté la propuesta. No escribí nada en el archivo.'); }
          else H.addMessage('assistant', 'No hay cambios propuestos para descartar.');
          return true;
        }
        if (/\b(?:deshacer|deshace|deshacé)\s+(?:el\s+)?(?:ultimo|último)\s+cambio\b/.test(t)) {
          if ($('projectUndoBtn') && !$('projectUndoBtn').disabled) $('projectUndoBtn').click();
          else H.addMessage('assistant', 'No hay una copia de seguridad de cambios para deshacer.');
          return true;
        }
        if (/\b(?:guarda|guardar|crea|crear)\s+(?:una\s+)?copia(?:\s+del\s+proyecto)?\b/.test(t)) {
          if (current.open && $('projectCopyBtn')) $('projectCopyBtn').click();
          else H.addMessage('assistant', 'Primero abrí el archivo del proyecto.');
          return true;
        }
        if (/\b(?:nueva conversacion|nueva conversación|reinicia la conversacion del proyecto)\b/.test(t)) {
          session = []; proposal = null; renderEdits(); const logBox = $('projectLog'); if (logBox) logBox.textContent = '';
          H.addMessage('assistant', 'Reinicié la conversación del proyecto. El archivo no se modificó.');
          return true;
        }
        const projectAction = /\b(?:explica|explicar|analiza|analizar|revisa|revisar|mejora|mejorar|arregla|arreglar|corrige|corregir|cambia|cambiar|modifica|modificar|refactoriza|refactorizar|muestra|mostrar|busca|buscar|lista|listar)\b/.test(t);
        const projectTarget = /\b(?:proyecto|archivo|codigo|interfaz|funcion|error|bug|clase|pantalla)\b/.test(t);
        if (current.open && projectAction && projectTarget) {
          H.goView('projects'); renderFile(); request(String(raw)); return true;
        }
        return original.apply(this, arguments);
      };
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
  })(0);
})(typeof window !== 'undefined' ? window : globalThis);
