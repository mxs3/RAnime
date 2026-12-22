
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


async function extractDetails(url) {
    try {
        console.log("[WitAnime] Details URL:", url);

        const response = await fetchv2(url);
        const html = await response.text();

        function cleanText(text) {
            return (text || "")
                .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
                .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
                .replace(/<[^>]*>/g, "")
                .replace(/&amp;/g, "&")
                .replace(/&quot;/g, '"')
                .replace(/&#039;|&#39;/g, "'")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&nbsp;/g, " ")
                .replace(/&#8217;/g, "'")
                .replace(/\s+/g, " ")
                .trim();
        }

        function getValue(label) {
            const regex = new RegExp(
                '<span[^>]*>\\s*' + label +
                '\\s*<\\/span>\\s*<p[^>]*>([\\s\\S]*?)<\\/p>',
                "i"
            );

            const match = html.match(regex);
            return match ? cleanText(match[1]) : "";
        }

        // Title
        const titleMatch = html.match(
            /<h1\b[^>]*>([\s\S]*?)<\/h1>/i
        );

        const title = titleMatch
            ? cleanText(titleMatch[1])
            : "";

        // Poster image
        const posterMatch = html.match(
            /<img\b[^>]*src=["']([^"']+)["'][^>]*alt=["']One Piece["']/i
        ) || html.match(
            /<img\b[^>]*src=["']([^"']*\/posters\/[^"']+)["']/i
        );

        let image = posterMatch ? posterMatch[1] : "";

        if (image.startsWith("//")) {
            image = "https:" + image;
        } else if (image.startsWith("/")) {
            image = "https://witanime.site" + image;
        }

        // Description
        const descriptionMatch = html.match(
            /<p\b[^>]*class=["'][^"']*leading-relaxed[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
        );

        const description = descriptionMatch
            ? cleanText(descriptionMatch[1])
            : "";

        // Type
        const typeMatch = html.match(
            /<span\b[^>]*class=["'][^"']*bg-white[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
        );

        const type = typeMatch
            ? cleanText(typeMatch[1])
            : "";

        // Status
        const statusMatch = html.match(
            /<span\b[^>]*class=["'][^"']*bg-neutral-800[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
        );

        const status = statusMatch
            ? cleanText(statusMatch[1])
            : "";

        // Rating
        const ratingMatch = html.match(
            /<span\b[^>]*class=["'][^"']*bg-black\/60[^"']*["'][^>]*>[\s\S]*?([\d.]+)\s*<\/span>/i
        );

        const rating = ratingMatch
            ? ratingMatch[1]
            : "";

        // Genres
        const genres = [];

        const genreSection = html.match(
            /<div\b[^>]*class=["'][^"']*mb-6[^"']*flex[^"']*flex-wrap[^"']*gap-2[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
        );

        if (genreSection) {
            const genreRegex = /<span\b[^>]*>([\s\S]*?)<\/span>/gi;
            let match;

            while ((match = genreRegex.exec(genreSection[1])) !== null) {
                const genre = cleanText(match[1]);
                if (genre && !genres.includes(genre)) {
                    genres.push(genre);
                }
            }
        }

        // Additional information
        const studio = getValue("الاستوديو");
        const country = getValue("البلد");
        const source = getValue("المصدر");
        const episodes = getValue("الحلقات");
        const year = getValue("السنة");
        const season = getValue("الموسم");
        const duration = getValue("المدة");
        const ageRating = getValue("التصنيف العمري");

        const details = [{
            title: title,
            image: image,
            description: description,
            genres: genres,
            type: type,
            airdate: year,
            episodes: episodes,
            duration: duration,
            season: season,
            source: source,
            status: status,
            rating: rating,
            studio: studio,
            country: country,
            ageRating: ageRating
        }];

        console.log("[WitAnime] Details extracted:", title);

        return JSON.stringify(details);

    } catch (error) {
        console.error("[WitAnime] Details error:", error);
        return JSON.stringify([]);
    }
}

async function extractEpisodes(url) {
    const episodes = [];

    try {
        const res = await fetchv2(url);
        const html = await res.text();

        const doc = new DOMParser().parseFromString(html, "text/html");

        const links = doc.querySelectorAll('a[href*="/watch/"]');

        const seen = new Set();

        links.forEach(link => {
            const href = link.getAttribute("href");

            if (!href) return;

            const match = href.match(/\/watch\/([^/]+)\/(\d+(?:\.\d+)?)/);

            if (!match) return;

            const episodeNumber = match[2];
            const episodeUrl = new URL(href, url).href;

            if (seen.has(episodeUrl)) return;
            seen.add(episodeUrl);

            episodes.push({
                title: `الحلقة ${episodeNumber}`,
                episode: episodeNumber,
                url: episodeUrl
            });
        });

        episodes.sort((a, b) => {
            return parseFloat(a.episode) - parseFloat(b.episode);
        });

        return episodes;

    } catch (error) {
        console.log("extractEpisodes error:", error);
        return [];
    }
}
