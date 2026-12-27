import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import test from 'node:test';
import { app } from '../backend/server.js';

test('static build serves all pages, modules and unchanged assets', async (t) => {
  execFileSync(process.execPath, ['build-frontend.mjs']);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/', '/home.html', '/battle.html', '/forest/forest.html', '/animations/animation.html']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /shared\/theme\.css/);
    if (path === '/' || path === '/home.html') {
      assert.match(html, /id="forest-map"/);
      assert.match(html, /shared\/home\.js/);
      assert.doesNotMatch(html, /data-kf-navigation/);
    } else {
      assert.match(html, /data-kf-navigation/);
      assert.match(html, /shared\/navigation\.js/);
    }
    if (path === "/animations/animation.html") assert.doesNotMatch(html, /Developer JSON Playground|Developer API Test|id="quest-options"|>Explore<[/]/);
  }
  const paths = [
    '/games/assets/standing.png', '/games/assets/attacking.png',
    '/games/assets/hurt.png', '/games/assets/defeat.png', '/games/assets/victory.png',
    '/forest/assets/trees/tree.png', '/forest/assets/trees/seed.png',
    '/forest/assets/trees/sprout.png', '/forest/assets/trees/sapling.png',
    '/animations/assets/silkscreen.woff2', '/animations/assets/forest-icon.svg',
    '/animations/visualSchema.json', '/animations/mockVisuals.json',
    '/animations/mocks/balanced-forces.json', '/animations/mocks/historical-timeline.json',
    '/shared/config.js', '/shared/navigation.js', '/shared/theme.css',
    '/games/studyQuest.js', '/games/main.js', '/forest/forest.js', '/animations/animation.js',
  ];
  for (const path of paths) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.ok((await response.arrayBuffer()).byteLength > 0, path);
  }
  const legacy = await (await fetch(base + '/project/animations/animation.html')).text();
  assert.match(legacy, /\.\.\/\.\.\/animations\/animation\.html/);
  assert.match(legacy, /location\.search\+location\.hash/);
  assert.equal((await fetch(base + '/api/health')).status, 200);
  assert.equal((await fetch(base + '/backend/gemini.js')).status, 404);
  assert.equal((await fetch(base + '/.env.example')).status, 404);
});

test('relative frontend imports and HTML/CSS resources resolve in built output', async () => {
  const root = resolve('dist');
  async function check(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, item.name);
      if (item.isDirectory()) { await check(path); continue; }
      if (!/\.(js|html|css)$/.test(path)) continue;
      const data = await readFile(path, 'utf8');
      const regex = path.endsWith('.js')
        ? /(?:from\s*|import\s*\()(['"])(\.{1,2}\/[^'"]+)\1/g
        : path.endsWith('.html')
          ? /(?:src|href)="([^"]+)"/g
          : /url\(['"]?([^)'"]+)['"]?\)/g;
      for (const match of data.matchAll(regex)) {
        const rel = (path.endsWith('.js') ? match[2] : match[1]).split(/[?#]/)[0];
        if (!rel || /^(https?:|data:|\/)/.test(rel)) continue;
        await assert.doesNotReject(readFile(resolve(dirname(path), rel)), path + ': ' + rel);
      }
    }
  }
  await check(root);
});
