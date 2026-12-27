import { test, expect } from "@playwright/test";
import { authHeaders, clearRateLimits, createTestUser } from "../helpers/auth";
import { XSS_PAYLOADS } from "../../../src/lib/utils/xss-payloads";

/** User markdown is shown with {@html}; prove in a real browser that nothing in it runs. */
test("hostile markdown in posts and comments does not execute", async ({ page, request }) => {
	await clearRateLimits();
	const user = await createTestUser("xss");
	const headers = authHeaders(user.token);
	const body = XSS_PAYLOADS.join("\n\n");
	const post = await request.post("/api/posts", {
		headers,
		data: { title: "<img src=x onerror=window.pwned=1>", body, tags: ["xss"] },
	});
	expect(post.status()).toBe(201);
	const { id } = await post.json();
	const comment = await request.post(`/api/posts/${id}/comments`, { headers, data: { body } });
	expect(comment.status()).toBe(201);

	page.on("dialog", () => {
		throw new Error("a payload opened a dialog");
	});
	await page.addInitScript(() => {
		window.alert = () => {
			(window as unknown as { pwned: number }).pwned = 1;
		};
	});
	await page.goto(`/post/${id}`);
	await expect(page.getByText("payload-end")).toHaveCount(2); // post and comment are both rendered
	for (const link of await page.locator("main a", { hasText: "payload" }).all()) {
		expect((await link.getAttribute("href")) ?? "").not.toMatch(/^\s*(javascript|data|vbscript):/i);
	}
	expect(
		await page.locator("main").evaluate((main) => ({
			tags: main.querySelectorAll("iframe, object, embed, form[action], style, base, meta, math")
				.length,
			handlers: [...main.querySelectorAll("*")].filter((el) =>
				[...el.attributes].some((a) => a.name.startsWith("on")),
			).length,
		})),
	).toEqual({ tags: 0, handlers: 0 });
	expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
});
