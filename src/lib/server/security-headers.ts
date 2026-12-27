/**
 * Security headers for everything the Worker sends.
 *
 * - svelte.config.js gives CSP_DIRECTIVES to SvelteKit, which adds the hashes of its own
 *   inline scripts to each page.
 * - src/hooks.server.ts and the built Worker (scripts/patch-worker.js) call withSecurityHeaders().
 * - `_headers` repeats the same values for static files; security-headers.test.ts compares them.
 *
 * Node loads this file directly from svelte.config.js, so keep it free of imports and of
 * TypeScript syntax that cannot simply be stripped (enums, namespaces).
 */

/** Keywords are unquoted here, the way SvelteKit's `kit.csp` wants them. */
export const CSP_DIRECTIVES = {
	"default-src": ["self"],
	"script-src": ["self"],
	// style="" attributes (tag colors, SvelteKit's route announcer) cannot be hashed usefully
	"style-src": ["self", "unsafe-inline"],
	"img-src": ["self", "data:"],
	"connect-src": ["self"],
	"font-src": ["self"],
	"object-src": ["none"],
	"frame-ancestors": ["none"],
	"base-uri": ["self"],
	"form-action": ["self"],
} satisfies Record<string, ("self" | "none" | "unsafe-inline" | "data:")[]>;

/** The policy without script hashes: for responses that are not a rendered page. */
export const BASE_CSP = Object.entries(CSP_DIRECTIVES)
	.map(([name, sources]) =>
		[name, ...sources.map((s) => (s.endsWith(":") ? s : `'${s}'`))].join(" "),
	)
	.join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
	"X-Frame-Options": "DENY",
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	// Passkeys need publickey-credentials-get/-create; leaving them out keeps the default, `self`
	"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
	"X-XSS-Protection": "0",
};

/** Returns the response with the security headers; a CSP that is already there is kept. */
export function withSecurityHeaders(response: Response): Response {
	// A WebSocket upgrade cannot be rebuilt, and browsers ignore these headers on it
	if (response.status === 101) return response;

	// Copy: the headers of fetched, redirect and cached responses are immutable
	const result = new Response(response.body, response);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) result.headers.set(name, value);
	if (!result.headers.has("Content-Security-Policy")) {
		result.headers.set("Content-Security-Policy", BASE_CSP);
	}
	return result;
}
