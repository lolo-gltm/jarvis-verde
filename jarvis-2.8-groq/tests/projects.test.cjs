const assert = require('assert');
const C = require('../app/src/main/assets/public/projects.js');

const reply = `Mejoré el botón principal.

<<<<<<< BUSCAR
.btn{padding:4px}
=======
.btn{padding:12px 18px;border-radius:12px}
>>>>>>> REEMPLAZAR

Y el título:
\`\`\`
<<<<<<< BUSCAR
<h1>Hola</h1>
=======
<h1 class="titulo">Hola</h1>
>>>>>>> REEMPLAZAR
\`\`\``;
const p = C.parseEdits(reply);
assert.strictEqual(p.edits.length, 2);
assert.deepStrictEqual(p.edits[0], { search: '.btn{padding:4px}', replace: '.btn{padding:12px 18px;border-radius:12px}' });
assert.strictEqual(p.edits[1].search, '<h1>Hola</h1>');
assert.ok(p.prose.startsWith('Mejoré el botón principal.'));
assert.ok(!p.prose.includes('BUSCAR'));

const del = C.parseEdits('<<<<<<< BUSCAR\nborrame\n=======\n>>>>>>> REEMPLAZAR');
assert.deepStrictEqual(del.edits, [{ search: 'borrame', replace: '' }]);

assert.deepStrictEqual(C.parseTool('LEER 120-260'), [{ type: 'read', from: 120, to: 260 }]);
assert.deepStrictEqual(C.parseTool('LEER 1-900'), [{ type: 'read', from: 1, to: 200 }], 'cada lectura se limita a 200 líneas');
assert.deepStrictEqual(C.parseTool('`LEER 10 a 20`\nBUSCAR_TEXTO: "menu"'), [{ type: 'read', from: 10, to: 20 }, { type: 'search', query: 'menu' }]);
assert.strictEqual(C.parseTool('Este archivo es un juego. LEER 1-20 si querés'), null, 'texto normal no es una orden');
assert.strictEqual(C.parseTool('LEER 50-10'), null);

const outline = C.formatOutline({ name: 'a.html', lines: 3, chars: 4096, embeddedChars: 3_000_000, items: [{ line: 1, text: '<title>X</title>' }] });
assert.match(outline, /a\.html · 3 líneas · 4 KB/);
assert.match(outline, /datos incrustados/);
assert.match(outline, /1\| <title>X<\/title>/);
console.log('✓ proyectos: bloques de cambios, órdenes LEER/BUSCAR_TEXTO y mapa del archivo');
