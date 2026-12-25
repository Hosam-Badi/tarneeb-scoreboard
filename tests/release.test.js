'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('رقم الإصدار واحد في الصفحة وفي ملف العمل بدون إنترنت', () => {
  const version = read('sw.js').match(/VERSION = '([^']+)'/)[1];
  const used = [...read('index.html').matchAll(/\?v=([\d.]+)/g)].map((m) => m[1]);
  assert.equal(used.length, 3);
  used.forEach((v) => assert.equal(v, version));
});

test('كل الملفات المذكورة موجودة', () => {
  const list = read('sw.js').match(/FILES = \[([\s\S]*?)\]/)[1];
  const files = [...list.matchAll(/['`]([^'`]+)['`]/g)].map((m) => m[1].split('?')[0]).filter((f) => f !== './');
  const icons = JSON.parse(read('manifest.webmanifest')).icons.map((i) => i.src);
  [...files, ...icons, 'img/share.jpg', 'img/icon-180.png'].forEach((file) => {
    assert.ok(fs.existsSync(path.join(root, file)), file);
  });
});
