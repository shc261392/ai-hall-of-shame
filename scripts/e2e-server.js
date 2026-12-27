/**
 * Server for the E2E tests: `node scripts/e2e-server.js <port>`.
 * `vite dev` by default; with E2E_BUILD=1 the production build under `wrangler dev`.
 *
 * Playwright starts this by itself (see playwright.config.ts). Everything is local and
 * throwaway: a fresh D1 database and test-only variables under .wrangler/e2e, so your own
 * .dev.vars, .env and local dev data are neither read nor changed.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const port = process.argv[2] ?? "5187";
const stateDir = ".wrangler/e2e";

rmSync(stateDir, { recursive: true, force: true });
mkdirSync(stateDir, { recursive: true });
writeFileSync(
	`${stateDir}/vars.env`,
	`JWT_SECRET=${process.env.TEST_JWT_SECRET}
WEBAUTHN_RP_ID=localhost
WEBAUTHN_RP_NAME=AHOS-E2E
WEBAUTHN_ORIGIN=http://localhost:${port}
ENVIRONMENT=development
`,
);

const env = {
	...process.env,
	CI: "true", // no remote bindings, no wrangler prompts
	AHOS_STATE_DIR: stateDir,
	AHOS_ENV_FILE: `${stateDir}/vars.env`,
};
const bin = (name) => `node_modules/.bin/${name}`;

const migrate = spawnSync(
	bin("wrangler"),
	["d1", "migrations", "apply", "ahos-db", "--local", "--persist-to", stateDir],
	{ env, stdio: "inherit" },
);
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const server = process.env.E2E_BUILD
	? spawn(
			bin("wrangler"),
			[
				...["dev", "--local", "--port", port, "--inspector-port", "0"],
				...["--persist-to", stateDir, "--env-file", `${stateDir}/vars.env`],
			],
			{ env, stdio: ["ignore", "inherit", "inherit"] },
		)
	: spawn(bin("vite"), ["dev", "--port", port, "--strictPort"], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
