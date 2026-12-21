'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'app', 'src', 'main', 'assets', 'public', 'sw.js'), 'utf8');

(async () => {
  const listeners = {};
  const store = new Map();
  const deleted = [];
  const added = [];
  const ctx = {
    URL,
    Promise,
    Response,
    fetch: async request => new Response(`network:${request.url}`, {status: 200}),
    self: {
      location: new URL('https://example.test/lolo/jarvis/'),
      clients: {claim: async () => { ctx.claimed = true; }},
      skipWaiting: async () => { ctx.skipped = true; },
      addEventListener: (name, fn) => { listeners[name] = fn; }
    },
    caches: {
      open: async name => {
        if (!store.has(name)) store.set(name, new Map());
        const cache = store.get(name);
        return {
          addAll: async urls => { added.push(...urls); urls.forEach(url => cache.set(url, new Response(`cached:${url}`))); },
          put: async (url, response) => cache.set(url, response)
        };
      },
      keys: async () => [...store.keys(), 'jarvis-shell-old', 'other-cache'],
      delete: async key => { deleted.push(key); return true; },
      match: async request => {
        const url = typeof request === 'string' ? request : request.url;
        for (const cache of store.values()) if (cache.has(url)) return cache.get(url);
        return undefined;
      }
    }
  };
  vm.runInNewContext(source, ctx, {filename: 'sw.js'});
  assert.equal(typeof listeners.install, 'function');
  let installPromise;
  listeners.install({waitUntil: p => { installPromise = p; }});
  await installPromise;
  assert.equal(ctx.skipped, true);
  assert.ok(added.length >= 7, 'Debe precargar la pantalla y todos los recursos esenciales.');
  assert.ok(added.every(url => url.startsWith('https://example.test/lolo/jarvis/')), 'Las rutas deben respetar subcarpetas de hosting.');
  let activatePromise;
  listeners.activate({waitUntil: p => { activatePromise = p; }});
  await activatePromise;
  assert.equal(ctx.claimed, true);
  assert.ok(deleted.includes('jarvis-shell-old'));
  assert.ok(!deleted.includes('other-cache'));
  let responsePromise;
  listeners.fetch({request: new Request('https://example.test/lolo/jarvis/index.html'), respondWith: p => { responsePromise = p; }});
  const response = await responsePromise;
  assert.match(await response.text(), /cached:/);
  console.log('✓ instalación y precaché de recursos');
  console.log('✓ activación, limpieza selectiva y control del cliente');
  console.log('✓ rutas compatibles con hosting bajo subcarpetas');
  console.log('\nPruebas del service worker aprobadas.');
})().catch(error => { console.error(error); process.exitCode = 1; });
