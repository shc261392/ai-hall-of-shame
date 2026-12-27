import type { RequestHandler } from "@sveltejs/kit";
import { getEnv } from "$lib/server/middleware";

/** created_at is stored as Unix seconds. */
const isoDate = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString().slice(0, 10);

export const GET: RequestHandler = async ({ platform }) => {
	const db = getEnv(platform).DB;
	const { results: posts } = await db
		.prepare(
			"SELECT id, created_at FROM posts WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 1000",
		)
		.all<{ id: string; created_at: number }>();

	const base = "https://hallofshame.cc";
	const now = isoDate(Date.now() / 1000);

	const urls = [
		`<url><loc>${base}</loc><lastmod>${now}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
		`<url><loc>${base}/faq</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>`,
		...posts.map(
			(p) =>
				`<url><loc>${base}/post/${p.id}</loc><lastmod>${isoDate(p.created_at)}</lastmod><changefreq>daily</changefreq><priority>0.7</priority></url>`,
		),
	];

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml",
		},
	});
};
