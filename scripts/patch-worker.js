/**
 * Post-build script: patches the SvelteKit-generated _worker.js.
 *
 * 1. Re-exports the LiveRoom Durable Object class. Cloudflare Workers requires DO classes
 *    to be exported from the `main` entry point; the adapter only exports a fetch handler.
 * 2. Wraps the fetch handler in withSecurityHeaders(). src/hooks.server.ts does the same for
 *    routes, but SvelteKit answers some requests before the hook runs (missing /_app files,
 *    trailing slash redirects, blocked cross-site form posts).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const WORKER_PATH = '.svelte-kit/cloudflare/_worker.js';
const ADAPTER_EXPORT = /export \{\s*worker_default as default\s*\};/;

const content = readFileSync(WORKER_PATH, 'utf-8');

if (content.includes('LiveRoom')) {
	console.log('  ✔ _worker.js is already patched');
} else if (!ADAPTER_EXPORT.test(content)) {
	throw new Error(`${WORKER_PATH}: default export not found, did the adapter output change?`);
} else {
	const patched = content.replace(
		ADAPTER_EXPORT,
		`import { withSecurityHeaders } from "../../src/lib/server/security-headers.ts";
export default {
  async fetch(req, env, ctx) {
    return withSecurityHeaders(await worker_default.fetch(req, env, ctx));
  }
};
export { LiveRoom } from "../../src/lib/server/live-room.ts";`,
	);
	writeFileSync(WORKER_PATH, patched);
	console.log('  ✔ Patched _worker.js: LiveRoom export, security headers');
}
