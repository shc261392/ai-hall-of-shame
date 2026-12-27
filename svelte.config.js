import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { CSP_DIRECTIVES } from './src/lib/server/security-headers.ts';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({
			platformProxy: {
				configPath: 'wrangler.toml',
				experimentalJsonConfig: false,
				// AHOS_STATE_DIR / AHOS_ENV_FILE let the E2E tests use their own database and variables
				persist: { path: `${process.env.AHOS_STATE_DIR ?? '.wrangler/state'}/v3` },
				...(process.env.AHOS_ENV_FILE ? { envFiles: [process.env.AHOS_ENV_FILE] } : {}),
				// In CI there's no Cloudflare auth; use local-only bindings
				remoteBindings: !process.env.CI
			}
		}),
		// Hashes, not nonces: pages are cached and shared between visitors, so a nonce would be reused
		csp: { mode: 'hash', directives: CSP_DIRECTIVES },
		alias: {
			$lib: './src/lib'
		}
	}
};

export default config;
