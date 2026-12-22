
async function searchResults(keyword) {
    const results = [];

    try {
        const url = `https://witanime.site/search?q=${encodeURIComponent(keyword)}`;

        console.log("[WitAnime] Search URL:", url);

        const response = await soraFetch(url);
        const html = await response.text();

        const cardRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

        let match;

        while ((match = cardRegex.exec(html)) !== null) {
            const href = match[1];
            const content = match[2];

            // استخراج عنوان الأنمي
            const titleMatch = content.match(
                /<h3\b[^>]*>([\s\S]*?)<\/h3>/i
            );

            if (!titleMatch) continue;

            const title = titleMatch[1]
                .replace(/<[^>]*>/g, "")
                .replace(/&amp;/g, "&")
                .replace(/&quot;/g, '"')
                .replace(/&#039;/g, "'")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/\s+/g, " ")
                .trim();

            if (!title) continue;

            // استخراج صورة البوستر
            const imageMatch = content.match(
                /<img\b[^>]*\bsrc=["']([^"']+)["']/i
            ) || content.match(
                /<img\b[^>]*\bdata-src=["']([^"']+)["']/i
            );

            if (!imageMatch) continue;

            let image = imageMatch[1];

            if (image.startsWith("//")) {
                image = "https:" + image;
            } else if (image.startsWith("/")) {
                image = "https://witanime.site" + image;
            }

            let animeUrl = href;

            if (animeUrl.startsWith("/")) {
                animeUrl = "https://witanime.site" + animeUrl;
            }

            if (!animeUrl.startsWith("http")) continue;

            // منع تكرار النتائج
            if (results.some(item => item.href === animeUrl)) {
                continue;
            }

            results.push({
                title: title,
                image: image,
                href: animeUrl
            });
        }

        console.log(
            `[WitAnime] Search completed: ${results.length} results`
        );

        return JSON.stringify(results);

    } catch (error) {
        console.error("[WitAnime] Search error:", error);
        return JSON.stringify([]);
    }
}
