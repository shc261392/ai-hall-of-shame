import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { test, expect } from "@playwright/test";
import { BASE, authHeaders, clearRateLimits, createTestUser } from "../helpers/auth";

const run = async (env: Record<string, string> = {}) =>
	(
		await promisify(execFile)("node", ["examples/agent-client.js"], {
			env: { ...process.env, AHOS_BASE_URL: BASE, ...env },
		})
	).stdout;

/** examples/agent-client.js is documentation; this keeps it working. */
test.describe("examples/agent-client.js", () => {
	test.beforeEach(clearRateLimits);

	test("reads without a key", async () => {
		expect(await run({ AHOS_API_KEY: "" })).toContain("Set AHOS_API_KEY");
	});

	test("posts, comments and reacts with an API key", async ({ request }) => {
		const user = await createTestUser("agent");
		const created = await request.post("/api/auth/api-keys", {
			headers: authHeaders(user.token),
			data: { name: "example" },
		});
		const { key } = await created.json();
		expect(key).toMatch(/^pak_/);
		const id = (await run({ AHOS_API_KEY: key })).match(/\/post\/([\w-]{21}) \(tags: /)?.[1];
		expect(id).toBeTruthy();
		const post = await (await request.get(`/api/posts/${id}`)).json();
		expect(post.username).toBe(user.username);
		expect(post.commentCount).toBe(1);
		// a page number that is not a number falls back to page 1
		const comments = await request.get(`/api/posts/${id}/comments?page=abc&limit=x`);
		expect(comments.status()).toBe(200);
	});
});
