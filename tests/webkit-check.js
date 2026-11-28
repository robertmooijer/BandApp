// Controleert de app in WebKit (de engine van Bluefy/iOS): laden zonder fouten en verbinden met de mock-loopband.
// Gebruik: node webkit-check.js [url]   (standaard de lokale index.html)
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { webkit } = require('playwright');
const src = fs.readFileSync(path.join(__dirname, 'e2e.test.js'), 'utf8');
const MOCK = src.match(/const MOCK = `([\s\S]*?)`;/)[1];
const url = process.argv[2] || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
(async () => {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(MOCK);
  await page.goto(url);
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on', { timeout: 10000 }).catch(() => {});
  console.log('url:', url);
  console.log('verbonden:', await page.textContent('#conn'));
  console.log('log:', (await page.textContent('#log')).split('\n').slice(-4).join(' | '));
  await page.click('nav.tabs button[data-tab=lib]');
  console.log('workouts in lijst:', await page.$$eval('#wList li', l => l.length));
  console.log('fouten:', errors.length ? errors : 'geen');
  await browser.close();
})();
