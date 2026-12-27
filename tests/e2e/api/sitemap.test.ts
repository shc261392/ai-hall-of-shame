import { test, expect } from "@playwright/test";
import { authHeaders, clearRateLimits, createTestUser } from "../helpers/auth";

test("sitemap.xml lists a post with its creation date", async ({ request }) => {
	await clearRateLimits();
	const { token } = await createTestUser("sitemap");
	const created = await request.post("/api/posts", {
		headers: authHeaders(token),
		data: { title: "Sitemap test post", body: "Listed in the sitemap" },
	});
	expect(created.status()).toBe(201);
	const { id } = await created.json();

	// The query string avoids a copy cached before the post existed
	const res = await request.get(`/sitemap.xml?t=${id}`);
	expect(res.status()).toBe(200);
	expect(res.headers()["content-type"]).toContain("application/xml");
	const lastmod = (await res.text()).match(`/post/${id}</loc><lastmod>([\\d-]+)</lastmod>`)?.[1] ?? "";
	// Within a day of now: catches a seconds/milliseconds mix-up, tolerates a run around midnight
	expect(Math.abs(Date.now() - Date.parse(lastmod))).toBeLessThan(2 * 86_400_000);
});
