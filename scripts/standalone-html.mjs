import { Script } from 'node:vm';

/** Move the bundled classic script after the root DOM, and fail on split assets. */
export function makeStandalone(html) {
  const scripts = [];
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_tag, attrs, code) => {
    if (/\bsrc\s*=/i.test(attrs)) throw new Error('Standalone build contains an external script.');
    // Vite's HTML pipeline marks the IIFE as a module. It is deliberately classic here.
    attrs = attrs.replace(/\s*type\s*=\s*(["'])module\1/gi, '').replace(/\s*crossorigin(?:\s*=\s*(["'])[^"']*\1)?/gi, '');
    // Parse without executing: top-level import/export must not survive the IIFE build.
    new Script(code, { filename: 'standalone-app.js' });
    scripts.push(`<script${attrs}>${code}</script>`);
    return '';
  });
  if (scripts.length !== 1) throw new Error('Expected exactly one bundled application script.');
  if (/<link\b[^>]*\brel\s*=\s*["'](?:stylesheet|modulepreload)["']/i.test(html)) {
    throw new Error('Standalone build contains an external stylesheet or module preload.');
  }
  if (/(?:src|href)\s*=\s*["'](?:\.?\.?\/)?assets\//i.test(html)) {
    throw new Error('Standalone build still references split assets.');
  }
  if (!/<div\b[^>]*id=["']root["']/i.test(html) || !/<\/body>/i.test(html)) {
    throw new Error('Standalone build has no root or body.');
  }
  return html.replace(/<\/body>/i, () => `${scripts.join('\n')}\n</body>`);
}
