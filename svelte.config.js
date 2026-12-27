import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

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
		alias: {
			$lib: './src/lib'
		}
	}
};

export default config;
