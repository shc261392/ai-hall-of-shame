import { describe, it, expect } from "vitest";
import { renderMarkdown } from "./markdown";
import { XSS_PAYLOADS } from "./xss-payloads";

describe("renderMarkdown", () => {
	it("returns empty string for empty input", () => {
		expect(renderMarkdown("")).toBe("");
	});

	it("returns empty string for falsy input", () => {
		expect(renderMarkdown(undefined as unknown as string)).toBe("");
	});

	it("renders bold text", () => {
		const html = renderMarkdown("**bold**");
		expect(html).toContain("<strong>bold</strong>");
	});

	it("renders italic text", () => {
		const html = renderMarkdown("*italic*");
		expect(html).toContain("<em>italic</em>");
	});

	it("renders headers", () => {
		const html = renderMarkdown("# Hello");
		expect(html).toContain("<h1>Hello</h1>");
	});

	it("renders links with target=_blank", () => {
		const html = renderMarkdown("[link](https://example.com)");
		expect(html).toContain('href="https://example.com"');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('rel="noopener noreferrer"');
	});

	it("strips script tags (XSS prevention)", () => {
		const html = renderMarkdown('<script>alert("xss")</script>');
		expect(html).not.toContain("<script>");
		expect(html).not.toContain("</script>");
	});

	it("strips javascript: href (XSS prevention)", () => {
		const html = renderMarkdown('[click](javascript:alert("xss"))');
		expect(html).not.toContain("javascript:");
	});

	it("preserves safe https links", () => {
		const html = renderMarkdown("[safe](https://example.com)");
		expect(html).toContain('href="https://example.com"');
	});

	it("preserves mailto links", () => {
		const html = renderMarkdown("[email](mailto:test@example.com)");
		expect(html).toContain('href="mailto:test@example.com"');
	});

	it("renders code blocks", () => {
		const html = renderMarkdown("```\nconst x = 1;\n```");
		expect(html).toContain("<code>");
		expect(html).toContain("const x = 1;");
	});

	it("renders inline code", () => {
		const html = renderMarkdown("Use `console.log`");
		expect(html).toContain("<code>console.log</code>");
	});

	it("strips dangerous HTML tags", () => {
		const html = renderMarkdown("<img src=x onerror=alert(1)>");
		expect(html).not.toContain("<img");
	});

	it("allows whitelisted tags", () => {
		const html = renderMarkdown("**bold** and *italic*");
		expect(html).toContain("<strong>");
		expect(html).toContain("<em>");
	});

	// Every tag that is left must be on the allow list, with only link attributes on it.
	it.each(XSS_PAYLOADS)("leaves nothing executable in: %s", (payload) => {
		const html = renderMarkdown(payload);
		for (const [, name, attrs] of html.matchAll(/<\/?([a-z][\w-]*)([^>]*)>/gi)) {
			expect(name).toMatch(/^(p|br|strong|em|u|s|code|pre|a|[uo]l|li|blockquote|h[1-6]|hr)$/);
			// nothing may be left outside of quoted attributes
			expect(attrs.replace(/\s[\w-]+="[^"]*"/g, "")).toMatch(/^\s*\/?$/);
			for (const [, attr, value] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) {
				expect(name).toBe("a");
				expect(attr).toMatch(/^(href|title|target|rel)$/);
				if (attr === "href") expect(value).toMatch(/^(https?:|mailto:|$)/i);
			}
		}
	});
});
