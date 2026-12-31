const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function packagedFiles() {
  const files = [path.join(ROOT, 'popup.html'), path.join(ROOT, 'popup.js'), path.join(ROOT, 'popup.css')];
  for (const name of fs.readdirSync(path.join(ROOT, 'src'))) {
    files.push(path.join(ROOT, 'src', name));
  }
  return files;
}

test('manifest keeps the minimal permission surface', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

  expect(manifest.manifest_version).toBe(3);
  expect(manifest.permissions).toEqual(['storage']);
  expect(manifest.host_permissions).toEqual(['https://www.linkedin.com/*']);
  expect(manifest.background).toBeUndefined();
  expect(manifest.content_scripts).toHaveLength(1);
  expect(manifest.content_scripts[0].matches).toEqual(['https://www.linkedin.com/*']);
  expect(manifest.content_scripts[0].js).toEqual([
    'src/settings.js', 'src/detector.js', 'src/promos.js', 'src/recs.js', 'src/layout.js', 'src/panel.js', 'src/ui.js', 'src/content.js',
  ]);
  expect(manifest.content_scripts[0].css).toEqual(['src/block.css', 'src/layout.css', 'src/ui.css']);
  expect(manifest.browser_specific_settings.gecko.id).toBe('calm-feed@gengwg');
  expect(manifest.browser_specific_settings.gecko.data_collection_permissions.required).toEqual(['none']);
});

test('every icon in the manifest exists at its stated size', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  for (const [size, file] of Object.entries({ ...manifest.icons, ...manifest.action.default_icon })) {
    const png = fs.readFileSync(path.join(ROOT, file));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(size), Number(size)]);
  }
});

test('packaged files contain no network APIs, remote code, or external resources', () => {
  const forbidden = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bWebSocket\b/,
    /\bEventSource\b/,
    /\bsendBeacon\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/,
    /\bimport\s*\(/,
    /\bnavigator\.sendBeacon\b/,
  ];

  for (const file of packagedFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    const name = path.relative(ROOT, file);

    for (const pattern of forbidden) {
      expect(source, `${name} matched ${pattern}`).not.toMatch(pattern);
    }

    for (const api of source.matchAll(/\bchrome\.([A-Za-z0-9_]+)/g)) {
      expect(api[1], `${name} uses chrome.${api[1]}`).toBe('storage');
    }

    if (/\.(js|css)$/.test(file)) {
      expect(source, `${name} has an external URL`).not.toMatch(/https?:\/\//);
    }

    if (file.endsWith('.html')) {
      for (const attr of source.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
        expect(attr[1], `${name} loads external resource ${attr[1]}`).not.toMatch(/^(?:[a-z]+:)?\/\//i);
      }
    }

    if (file.endsWith('.css')) {
      expect(source, `${name} has @import`).not.toMatch(/@import/i);
      for (const url of source.matchAll(/url\(\s*["']?([^"')]+)/g)) {
        expect(url[1], `${name} has external CSS url`).not.toMatch(/^(?:[a-z]+:)?\/\//i);
      }
    }
  }
});
