import { test, expect } from "@playwright/test";

const BASE = process.env.PLAYWRIGHT_BASE_URL as string;

test.describe("GET /api/live/[channel] — polling endpoint", () => {
	test("returns events for feed channel", async ({ request }) => {
		const res = await request.get(`${BASE}/api/live/feed`);
		expect(res.status()).toBe(200);
		expect(await res.json()).toHaveProperty("events");
	});

	test("returns empty events for post channel", async ({ request }) => {
		const res = await request.get(`${BASE}/api/live/post:abcdefghijklmnopqrstu`);
		expect(res.status()).toBe(200);
		expect((await res.json()).events).toEqual([]);
	});

	test("returns 400 for invalid channel name", async ({ request }) => {
		const res = await request.get(`${BASE}/api/live/invalid-channel`);
		expect(res.status()).toBe(400);
	});
});
