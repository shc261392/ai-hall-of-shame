import { test, expect, type APIResponse } from "@playwright/test";
import { SECURITY_HEADERS } from "../../../src/lib/server/security-headers";

/** Checks the headers every response needs and returns its script-src. */
function expectSecurityHeaders(res: APIResponse): string {
	const headers = res.headers();
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
		expect(headers[name.toLowerCase()], name).toBe(value);
	}
	const csp = headers["content-security-policy"] ?? "";
	expect(csp).toContain("default-src 'self'");
	expect(csp).toContain("frame-ancestors 'none'");
	const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
	expect(scriptSrc).toContain("'self'");
	expect(scriptSrc).not.toContain("unsafe-inline");
	return scriptSrc;
}

test.describe("Security headers", () => {
	for (const path of ["/", "/faq", "/submit"]) {
		test(`page ${path} allows its own inline script by hash`, async ({ request }) => {
			// The second request may come from the Worker's cache
			for (let i = 0; i < 2; i++) {
				const res = await request.get(path, { headers: { Accept: "text/html" } });
				expect(res.status()).toBe(200);
				expect(expectSecurityHeaders(res)).toMatch(/'sha256-[^']+'/);
			}
		});
	}

	test("error page", async ({ request }) => {
		const res = await request.get("/no-such-page", { headers: { Accept: "text/html" } });
		expect(res.status()).toBe(404);
		expect(res.headers()["content-type"]).toContain("text/html");
		expect(expectSecurityHeaders(res)).toMatch(/'sha256-[^']+'/);
	});

	test("API: success, error and preflight", async ({ request }) => {
		const ok = await request.get("/api/heartbeat");
		expect(ok.status()).toBe(200);
		const invalid = await request.get("/api/live/invalid-channel");
		expect(invalid.status()).toBe(400);
		const preflight = await request.fetch("/api/posts", { method: "OPTIONS" });
		expect(preflight.status()).toBe(204);
		for (const res of [ok, invalid, preflight]) {
			expectSecurityHeaders(res);
			expect(res.headers()["access-control-allow-origin"]).toBe("https://hallofshame.cc");
		}
	});

	test("page data and other routes", async ({ request }) => {
		for (const path of ["/__data.json", "/robots.txt"]) {
			const res = await request.get(path);
			expect(res.status(), path).toBe(200);
			expectSecurityHeaders(res);
		}
	});

	test("responses outside the hook, and static files (build only)", async ({ request }) => {
		test.skip(!process.env.E2E_BUILD, "vite dev has neither the Worker entry nor _headers");
		const missing = await request.get("/_app/immutable/no-such-file.js");
		expect(missing.status()).toBe(404);
		const redirect = await request.get("/faq/", { maxRedirects: 0 });
		expect(redirect.status()).toBe(308);
		const file = await request.get("/skill.md");
		expect(file.status()).toBe(200);
		for (const res of [missing, redirect, file]) expectSecurityHeaders(res);
	});
});
