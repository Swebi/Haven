import type { Plugin } from 'vite';

/**
 * Prerenders the landing (src/landing/prerender.tsx) into index.html on build. A first visit
 * to `/` then paints from the HTML and CSS alone: the headline, the copy and the demo rows are
 * on screen before the entry chunk arrives, and its CSS entrance starts at once. When React
 * boots it hydrates this shell (main.tsx): the nodes stay, so the entrance simply carries on
 * (`window.__havenShellT0` tells the stage's timers how far it got). index.html's head script hides
 * the shell (`data-app`) for any other path and for a returning user with a session hint, so
 * they never see it flash.
 */
export function prerenderLanding(): Plugin {
  // The build's mode, so the prerender reads the same .env.<mode> file (VITE_STATIC_DEMO, ...)
  // as the client build it ends up in. Otherwise its HTML would not match what React renders.
  let mode: string | undefined;
  return {
    name: 'haven-prerender-landing',
    apply: 'build',
    configResolved(config) {
      mode = config.mode;
    },
    async transformIndexHtml(html) {
      const { createServer } = await import('vite');
      const server = await createServer({
        mode,
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'custom',
        logLevel: 'error',
        optimizeDeps: { noDiscovery: true, include: [] },
      });
      try {
        const mod = (await server.ssrLoadModule('/src/landing/prerender.tsx')) as {
          renderLanding: () => string;
        };
        const shell = mod.renderLanding();
        const marker = '<div id="root"></div>';
        if (!html.includes(marker))
          throw new Error('prerender-landing: no empty #root in index.html');
        return html.replace(
          marker,
          `<div id="root">${shell}<script>window.__havenShellT0=performance.now()</script></div>`,
        );
      } finally {
        await server.close();
      }
    },
  };
}

/**
 * When the display face is not ready at first paint (a slow first visit), the landing's
 * headline words wait in their masks (`fonts-pending`, landing.css) and rise once it has
 * arrived, at most 2.5s later. Hidden words can't shift, so the font swap moves nothing on
 * screen. Runs right after the inlined stylesheet, when its @font-face rules exist.
 */
const HOLD_HEADLINE = `(function(){try{var f=document.fonts,q='600 16px "Schibsted Grotesk Variable"';if(!f||f.check(q))return;var h=document.documentElement;h.classList.add('fonts-pending');var d=function(){h.classList.remove('fonts-pending')};f.load(q).then(d,d);setTimeout(d,2500)}catch(e){}})()`;

/**
 * Inlines the stylesheet into the built index.html, so the first paint needs the document
 * alone (one request, no render-blocking second round trip on a slow mobile link). The <link>
 * stays, `disabled` (never fetched), only so Vite's preload helper sees the stylesheet as
 * already present when the app chunk loads, and does not fetch it again.
 */
export function inlineStylesheet(): Plugin {
  return {
    name: 'haven-inline-stylesheet',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const link = /<link rel="stylesheet" crossorigin href="\/(assets\/[^"]+\.css)">/.exec(html);
        const asset = link?.[1] ? ctx.bundle?.[link[1]] : undefined;
        if (!link || asset?.type !== 'asset')
          throw new Error('inline-stylesheet: stylesheet not found');
        const css = String(asset.source);
        return html.replace(
          link[0],
          `<style>${css}</style>\n    <script>${HOLD_HEADLINE}</script>\n    <link rel="stylesheet" crossorigin href="/${link[1]}" disabled>`,
        );
      },
    },
  };
}
