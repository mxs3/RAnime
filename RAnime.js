async function searchResults(keyword) {
    try {
        const encodedKeyword = encodeURIComponent(keyword);
        const response = await soraFetch(`https://ristoanime.cc/?s=${encodedKeyword}`);
        const html = await response.text();

        const regex = /<div class="MovieItem">[\s\S]*?<a href="([^"]+)"[\s\S]*?background-image:\s*url\(([^)]+)\)[\s\S]*?<h4>(.*?)<\/h4>/g;

        const results = [];
        let match;

        while ((match = regex.exec(html)) !== null) {
            const title = match[3]
                .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, "")
                .replace(/\(\s*\)|\[\s*\]/g, "")
                .replace(/\s+/g, " ")
                .replace(/^[\s\-–|:]+|[\s\-–|:]+$/g, "");

            results.push({
                title: title || match[3].trim(), // لو العنوان كله عربي سيبه زي ما هو
                image: match[2].trim(),
                href: match[1].trim()
            });
        }

        console.log(results);
        return JSON.stringify(results);
    } catch (error) {
        console.log("Fetch error in searchResults: " + error);
        return JSON.stringify([{ title: "Error", image: "", href: "" }]);
    }
}

async function extractDetails(url) {
    try {
        const response = await soraFetch(url);
        const html = await response.text();

        const descriptionMatch = html.match(/<div class="StoryArea">[\s\S]*?<p>(.*?)<\/p>/);
        const description = descriptionMatch ? descriptionMatch[1].trim() : 'No description available';

        const aliasesMatch = html.match(/<h1 class="PostTitle">[\s\S]*?<a[^>]*>(.*?)<\/a>/);
        const aliases = aliasesMatch ? aliasesMatch[1].trim() : 'No aliases available';

        const airdateMatch = html.match(/<li>\s*<div class="icon">\s*<i class="far fa-calendar"><\/i>\s*<\/div>\s*<span>\s*تاريخ الاصدار\s*:\s*<\/span>\s*<a[^>]*>\s*(\d{4})\s*<\/a>/);
        const airdate = airdateMatch ? `Aired: ${airdateMatch[1].trim()}` : 'Aired: Unknown';

        const transformedResults = [{
            description,
            aliases,
            airdate
        }];

        return JSON.stringify(transformedResults);
    } catch (error) {
        console.log('Details error:', error);
        return JSON.stringify([{
            description: 'Error loading description',
            aliases: 'No aliases available',
            airdate: 'Aired: Unknown'
        }]);
    }
}

async function extractEpisodes(url) {
    try {
        const response = await soraFetch(url);
        const html = await response.text();

        const parseEpisodes = (content) => {
            const episodeRegex = /<a href="([^"]+)">\s*الحلقة\s*<em>(\d+)<\/em>\s*<\/a>/g;
            const list = [];
            let match;
            while ((match = episodeRegex.exec(content)) !== null) {
                list.push({
                    href: `${match[1].trim()}watch/`,
                    number: Number(match[2])
                });
            }
            return list.sort((a, b) => a.number - b.number);
        };

        const seasons = [...html.matchAll(/data-season="(\d+)"/g)].map(m => m[1]);
        const postId = html.match(/post_id\s*:\s*['"](\d+)['"]/)?.[1];
        const ajaxUrl = html.match(/AjaxtURL\s*=\s*['"]([^'"]+)['"]/)?.[1]?.replace(/\\\//g, "/");

        console.log("seasons:", seasons, "postId:", postId, "ajaxUrl:", ajaxUrl);

        let episodes = [];

        if (seasons.length && postId && ajaxUrl) {
            for (const season of seasons) {
                const res = await soraFetch(`${ajaxUrl}Single/Episodes.php`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                        "X-Requested-With": "XMLHttpRequest",
                        "Referer": url
                    },
                    body: `season=${season}&post_id=${postId}`
                });
                episodes.push(...parseEpisodes(await res.text()));
            }
        }

        // لو مفيش مواسم أو الطلب فشل، هات اللي في الصفحة
        if (episodes.length === 0) {
            episodes = parseEpisodes(html);
        }

        return JSON.stringify(episodes);
    } catch (error) {
        console.log("Fetch error in extractEpisodes:", error);
        return JSON.stringify([]);
    }
}

async function extractStreamUrl(url) {
    console.log("Ristoanime URL: " + url);

    try {
        const response = await soraFetch(url);
        const html = await response.text();

        // نجيب كل المشغلات (مش أول واحد بس)
        const watchRegex = /data-watch="([^"]+)"/g;
        const embeds = [];
        let wm;
        while ((wm = watchRegex.exec(html)) !== null) {
            let embedUrl = wm[1];
            if (embedUrl.startsWith('//')) embedUrl = 'https:' + embedUrl;
            if (!embeds.includes(embedUrl)) embeds.push(embedUrl);
        }

        if (embeds.length === 0) {
            console.log("No hoster embed found on watch page");
            return JSON.stringify({ streams: [], subtitles: "" });
        }

        const streams = [];

        for (const embedUrl of embeds) {
            const hostMatch = embedUrl.match(/https?:\/\/([^\/]+)/);
            const embedHost = hostMatch ? hostMatch[1] : 'vidmoly.net';
            const serverName = embedHost.replace(/^www\./, '').split('.')[0];

            try {
                const embedRes = await soraFetch(embedUrl, {
                    headers: {
                        'Referer': url,
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                    }
                });
                const embedHtml = embedRes ? await embedRes.text() : "";

                const fileRegex = /file\s*:\s*['"]([^'"]+\.m3u8[^'"]*)['"]/g;
                let fm;
                let added = false;

                while ((fm = fileRegex.exec(embedHtml)) !== null) {
                    const streamUrl = fm[1];
                    if (!/^https?:\/\//i.test(streamUrl)) continue;

                    // نفلتر التكرار
                    if (streams.some(s => s.streamUrl === streamUrl)) continue;

                    streams.push({
                        title: serverName,          // ← اسم السيرفر (vidmoly, mp4upload...)
                        streamUrl: streamUrl,
                        headers: {
                            "Referer": "https://" + embedHost + "/",
                            "Origin": "https://" + embedHost
                        }
                    });
                    added = true;
                }

                if (!added) console.log("No m3u8 in: " + embedHost);
            } catch (e) {
                console.log("Embed error (" + embedHost + "): " + e);
            }
        }

        if (streams.length === 0) {
            console.log("No m3u8 found in embed page");
            return JSON.stringify({ streams: [], subtitles: "" });
        }

        return JSON.stringify({ streams, subtitles: "" });
    } catch (error) {
        console.log('Fetch error in extractStreamUrl: ' + error);
        return JSON.stringify({ streams: [], subtitles: "" });
    }
}

function decodeHTMLEntities(text) {
    text = text.replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec));
    
    const entities = {
        '&quot;': '"',
        '&amp;': '&',
        '&apos;': "'",
        '&lt;': '<',
        '&gt;': '>'
    };
    
    for (const entity in entities) {
        text = text.replace(new RegExp(entity, 'g'), entities[entity]);
    }

    return text;
}

async function soraFetch(url, options = { headers: {}, method: 'GET', body: null }) {
    try {
        return await fetchv2(url, options.headers ?? {}, options.method ?? 'GET', options.body ?? null);
    } catch(e) {
        try {
            return await fetch(url, options);
        } catch(error) {
            return null;
        }
    }
}
