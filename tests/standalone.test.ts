import { describe, expect, it } from 'vitest';
// @ts-expect-error Node build helper intentionally uses plain JavaScript.
import { makeStandalone } from '../scripts/standalone-html.mjs';

const page = (assets: string) => `<html><head>${assets}</head><body><div id="root"></div></body></html>`;
describe('double-click HTML packaging', () => {
  it('turns the bundled IIFE into a classic script after the root DOM', () => {
    const result = makeStandalone(page('<style>body{color:red}</style><script type="module" crossorigin>(function(){window.ready=true})()</script>'));
    expect(result).not.toContain('type="module"');
    expect(result).not.toContain('crossorigin');
    expect(result.indexOf('<script>')).toBeGreaterThan(result.indexOf('id="root"'));
    expect(result).toContain('<style>body{color:red}</style>');
  });
  it.each([
    '<script src="assets/app.js"></script>',
    '<link rel="stylesheet" href="assets/style.css"><script>ok()</script>',
    '<link rel="modulepreload" href="assets/app.js"><script>ok()</script>',
    '<script>a()</script><script>b()</script>',
    '<script type="module">import x from "./app.js";</script>',
  ])('fails instead of delivering an incomplete app', assets => {
    expect(() => makeStandalone(page(assets))).toThrow();
  });
});

it('preserves JavaScript dollar sequences literally during HTML insertion', () => {
  const code = 'window.values = ["$&", "$$", "$`", "$\'"];';
  const result = makeStandalone(page(`<script>${code}</script>`));
  expect(result).toContain(`<script>${code}</script>`);
  expect(result.match(/<\/body>/g)).toHaveLength(1);
});
