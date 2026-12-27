import { test, expect } from "@playwright/test";
import { clearRateLimits } from "../helpers/auth";

/**
 * Real WebAuthn round trips through Chromium's virtual authenticator.
 * This is what catches a breaking @simplewebauthn, D1 or zod upgrade.
 */
test.describe("Passkey authentication", () => {
	test.beforeEach(async ({ page }) => {
		await clearRateLimits();
		const cdp = await page.context().newCDPSession(page);
		await cdp.send("WebAuthn.enable");
		await cdp.send("WebAuthn.addVirtualAuthenticator", {
			options: {
				protocol: "ctap2",
				transport: "internal",
				hasResidentKey: true,
				hasUserVerification: true,
				isUserVerified: true,
				automaticPresenceSimulation: true,
			},
		});
		await page.goto("/");
		await page.waitForLoadState("networkidle");
	});

	const storedUsername = (page: import("@playwright/test").Page) =>
		page.evaluate(() => JSON.parse(sessionStorage.getItem("ahos_auth") ?? "{}").username);

	test("register, sign in again, then recover with the backup code", async ({ page }) => {
		const openDialog = () => page.getByRole("button", { name: "Sign In", exact: true }).click();
		const signOut = async () => {
			await page.evaluate(() => sessionStorage.clear());
			await page.goto("/");
			await page.waitForLoadState("networkidle");
		};

		await openDialog();
		await page.getByRole("button", { name: /create account/i }).click();
		const code = page.locator('[aria-labelledby="backup-code-title"] code');
		await expect(code).toHaveText(/^\s*([A-Z2-9]{4}-){7}[A-Z2-9]{4}\s*$/);
		const backupCode = (await code.innerText()).trim();
		const username = await storedUsername(page);
		expect(username).toBeTruthy();

		await signOut();
		await openDialog();
		await page.getByRole("button", { name: /sign in with passkey/i }).click();
		await expect.poll(() => storedUsername(page)).toBe(username);

		await signOut();
		await openDialog();
		await page.getByRole("button", { name: /recover account/i }).click();
		await page.getByPlaceholder(/XXXX-XXXX/).fill(backupCode);
		await page.getByRole("button", { name: /re-register/i }).click();
		await expect(code).toHaveText(/^\s*([A-Z2-9]{4}-){7}[A-Z2-9]{4}\s*$/);
		expect((await code.innerText()).trim()).not.toBe(backupCode);
		expect(await storedUsername(page)).toBe(username);
	});
});
