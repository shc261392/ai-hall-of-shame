import { describe, expect, it } from "vitest";
import staticHeaders from "../../../_headers?raw";
import { BASE_CSP, SECURITY_HEADERS, withSecurityHeaders } from "./security-headers";

describe("withSecurityHeaders", () => {
	it("adds every header and keeps status, body and existing headers", async () => {
		const res = withSecurityHeaders(
			new Response("hi", { status: 404, headers: { "Cache-Control": "no-store" } }),
		);
		expect(res.status).toBe(404);
		expect(await res.text()).toBe("hi");
		expect(res.headers.get("cache-control")).toBe("no-store");
		expect(res.headers.get("content-security-policy")).toBe(BASE_CSP);
		for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
			expect(res.headers.get(name)).toBe(value);
		}
	});

	it("keeps the page policy that SvelteKit already set", () => {
		const csp = "script-src 'self' 'sha256-abc'";
		const res = withSecurityHeaders(
			new Response("", { headers: { "Content-Security-Policy": csp } }),
		);
		expect(res.headers.get("content-security-policy")).toBe(csp);
	});

	it("works on immutable headers and on responses without a body", () => {
		const redirect = Response.redirect("https://example.com/", 302);
		expect(() => redirect.headers.set("x-test", "1")).toThrow();
		const res = withSecurityHeaders(redirect);
		expect(res.headers.get("location")).toBe("https://example.com/");
		expect(res.headers.get("x-frame-options")).toBe("DENY");
		expect(withSecurityHeaders(new Response(null, { status: 204 })).status).toBe(204);
	});

	it("passes a WebSocket upgrade through untouched", () => {
		// Node cannot construct a 101 response; workerd can
		const upgrade = { status: 101 } as Response;
		expect(withSecurityHeaders(upgrade)).toBe(upgrade);
	});
});

it("never allows inline scripts", () => {
	expect(BASE_CSP).toContain("script-src 'self';");
});

it("_headers sends the same values for static files", () => {
	const forAllFiles = staticHeaders.split("\n\n")[0].split("\n");
	expect(forAllFiles).toEqual([
		"/*",
		...Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`),
		`  Content-Security-Policy: ${BASE_CSP}`,
	]);
});
