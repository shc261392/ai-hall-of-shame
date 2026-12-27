import { defineConfig, devices } from "@playwright/test";

/**
 * By default the tests start their own server (scripts/e2e-server.js) with a throwaway
 * local database. To test a server you started yourself, set PLAYWRIGHT_BASE_URL, and set
 * TEST_JWT_SECRET to the JWT_SECRET that server uses.
 */
const PORT = process.env.E2E_PORT ?? "5187";
const externalUrl = process.env.PLAYWRIGHT_BASE_URL;
const BASE_URL = externalUrl ?? `http://localhost:${PORT}`;

// Workers inherit these, so the tests and the server always agree.
process.env.PLAYWRIGHT_BASE_URL = BASE_URL;
process.env.TEST_JWT_SECRET ??= "e2e-only-secret-that-is-long-enough-for-hs256";

// Use an already installed Chromium/Chrome instead of `playwright install`.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
	testDir: "./tests/e2e",
	fullyParallel: false, // sequential to avoid rate-limit collisions
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: 1,
	reporter: [["list"], ["html", { open: "never" }]],
	timeout: 15_000,

	use: {
		baseURL: BASE_URL,
		trace: "on-first-retry",
		launchOptions: executablePath ? { executablePath } : {},
		// API tests use the request context directly
		extraHTTPHeaders: {
			Accept: "application/json",
		},
	},

	projects: [
		{
			name: "api",
			testMatch: "tests/e2e/api/**/*.test.ts",
			use: { ...devices["Desktop Chrome"] },
		},
		{
			name: "ui",
			testMatch: "tests/e2e/ui/**/*.test.ts",
			use: { ...devices["Desktop Chrome"] },
		},
	],

	webServer: externalUrl
		? undefined
		: {
				command: `node scripts/e2e-server.js ${PORT}`,
				url: `${BASE_URL}/api/heartbeat`,
				reuseExistingServer: false,
				timeout: 60_000,
				gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
			},
});
