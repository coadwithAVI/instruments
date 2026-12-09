import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM, VirtualConsole } from 'jsdom';

const html = await readFile('standalone/Hands-On-Instruments.html', 'utf8');
for (const url of ['file:///download/Hands-On-Instruments.html', 'https://example.test/app.html']) {
  const errors = [];
  let cameraRequests = 0;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) {
      window.addEventListener('error', event => errors.push(event.message));
      Object.defineProperty(window.navigator, 'mediaDevices', {value: {
        getUserMedia: () => { cameraRequests++; throw new Error('Unexpected camera request'); },
      }});
    },
  });
  try {
    const wait = () => new Promise(resolve => setTimeout(resolve, 80));
    await wait();
    const doc = dom.window.document;
    assert.ok(doc.querySelector('h1')?.textContent.includes('Hands-On Instruments'), 'App must mount');
    assert.ok(doc.querySelector('[aria-label="Piano keyboard"]'), 'Piano must render');
    assert.equal(doc.querySelectorAll('.piano-inner .white-key, .piano-inner .black-key').length, 88);
    for (const [name, selector] of [['Guitar', '.fretboard'], ['Drums', '.kit'], ['Piano', '.piano-inner']]) {
      const button = [...doc.querySelectorAll('nav button')].find(b => b.textContent.includes(name));
      assert.ok(button, `${name} tab exists`);
      button.click(); await wait();
      assert.ok(doc.querySelector(selector), `${name} screen renders`);
    }
    assert.equal(cameraRequests, 0, 'Mounting and tab switching must not request a camera');
    assert.deepEqual(errors, [], 'Final packaged HTML must execute without runtime errors');
    console.log(`Standalone runtime smoke passed: ${url.startsWith('file:') ? 'file://' : 'HTTPS'} mount, 88 keys, three screens, no camera request.`);
  } finally { dom.window.close(); }
}
