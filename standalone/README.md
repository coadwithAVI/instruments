# Downloadable app

**[Hands-On-Instruments.html](Hands-On-Instruments.html)** is the actual application, not a link to a dev server.

On GitHub, open the HTML file and click **Download raw file**. Save the `.html`, then double-click it in your file manager. Do not save the GitHub code-view page. No installation or Node.js is needed to use the downloaded file.

- Classic inline JavaScript (IIFE) and inline CSS; no adjacent app asset folders needed.
- Synthesized instruments, mouse/touch, loops, JSON projects and WAV export work offline.
- Webcam tracking needs internet for MediaPipe/WASM/model downloads. Camera access or CDN loading from a local file can be blocked by browser policy. If that happens, use the hosted HTTPS app or serve this folder on localhost.
- To serve locally: `python3 -m http.server 8000`, then open `http://localhost:8000/Hands-On-Instruments.html`.
- Audio needs a click to start. Start camera explicitly requests permission; Stop camera ends the stream. Video is not uploaded or recorded.

The generated HTML is intentionally versionable here so it can be downloaded directly from GitHub. Regenerate it from the source using `npm ci && npm run build` at the repository root. Do not manually edit the generated HTML.
