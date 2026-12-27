import { test as base, expect, type Page } from "@playwright/test";
import { addPasskeyDevice, clearRateLimits } from "../helpers/auth";

/** `violations` collects every CSP violation the browser reports on the page. */
const test = base.extend<{ violations: string[] }>({
	violations: async ({ page }, use) => {
		const violations: string[] = [];
		await page.exposeFunction("reportViolation", (v: string) => violations.push(v));
		await page.addInitScript(() => {
			document.addEventListener("securitypolicyviolation", (e) => {
				(window as unknown as { reportViolation(v: string): void }).reportViolation(
					`${e.violatedDirective} blocked ${e.blockedURI} on ${location.pathname}`,
				);
			});
		});
		await use(violations);
	},
});

const open = async (page: Page, path: string) => {
	await page.goto(path);
	await page.waitForLoadState("networkidle");
};

test("an injected inline script is blocked, and the violation is seen", async ({
	page,
	violations,
}) => {
	await open(page, "/");
	await page.evaluate(() => {
		const script = document.createElement("script");
		script.textContent = "window.injected = 1";
		document.body.append(script);
	});
	await expect.poll(() => violations).toEqual(["script-src-elem blocked inline on /"]);
	expect(await page.evaluate(() => "injected" in window)).toBe(false);
});

test("home, FAQ and error pages load without violations", async ({ page, violations }) => {
	for (const path of ["/", "/faq", "/no-such-page"]) await open(page, path);
	await expect(page.getByText("404").first()).toBeVisible();
	expect(violations).toEqual([]);
});

// Uses only the UI and the public API, so it also runs against a production build
test("sign up, post markdown and get live updates without violations", async ({
	page,
	violations,
}) => {
	await clearRateLimits();
	await addPasskeyDevice(page);
	await open(page, "/");
	await page.getByRole("button", { name: "Sign In", exact: true }).click();
	await page.getByRole("button", { name: /create account/i }).click();
	const backupCode = page.getByRole("dialog", { name: /backup code/i });
	await expect(backupCode).toBeVisible();
	const token = await page.evaluate(
		() => JSON.parse(sessionStorage.getItem("ahos_auth") ?? "{}").token as string,
	);

	await open(page, "/submit");
	await page.getByLabel(/^title/i).fill("CSP test");
	await page
		.getByLabel(/^details/i)
		.fill("# Heading\n\n**bold** [link](https://example.com)\n\n![img](https://example.com/x.png)");
	await page.getByRole("button", { name: "Preview" }).click(); // has an inline style
	await expect(page.getByRole("heading", { name: "Heading" })).toBeVisible();
	await page.getByLabel("Add a tag").fill("csp-test");
	await page.getByLabel("Add a tag").press("Enter");
	await page.getByRole("button", { name: "Submit Fail" }).click();
	await page.waitForURL(/\/post\/[\w-]{21}$/);

	// Again as a full page load: server-rendered markdown, then hydration
	await open(page, page.url());
	await expect(page.locator("main strong", { hasText: "bold" })).toBeVisible();
	const tag = page.locator("main [style]", { hasText: "#csp-test" }).first();
	expect(await tag.evaluate((el) => (el as HTMLElement).style.length)).toBeGreaterThan(0);

	const postId = page.url().split("/").pop();
	const comment = await page.request.post(`/api/posts/${postId}/comments`, {
		headers: { Authorization: `Bearer ${token}` },
		data: { body: "a comment" },
	});
	expect(comment.status()).toBe(201);
	const poll = page.waitForResponse((r) => r.url().includes(`/api/live/post:${postId}`));
	await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // poll now
	expect((await (await poll).json()).events).toHaveLength(1);

	expect(violations).toEqual([]);
});
