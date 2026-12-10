/* ==========================================================================
   GenZ Adda — Vercel Serverless Live RSS News API (/api/live-news)
   Zero external npm dependencies; fetches live India & Global RSS feeds.
   ========================================================================== */

const FEEDS = {
  en: [
    { url: "https://www.thehindu.com/news/national/feeder/default.rss", section: "politics", region: "india", src: "The Hindu", top: true, limit: 4 },
    { url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", section: "politics", region: "india", src: "Hindustan Times", top: true, limit: 3 },
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml", section: "world", region: "global", src: "BBC World", top: true, limit: 3 },
    { url: "https://indianexpress.com/section/world/feed/", section: "world", region: "global", src: "Indian Express", top: false, limit: 2 },
    { url: "https://indianexpress.com/section/sports/feed/", section: "sports", region: "india", src: "Indian Express Sports", top: false, limit: 3 },
    { url: "https://www.thehindu.com/sport/feeder/default.rss", section: "sports", region: "india", src: "The Hindu Sport", top: false, limit: 2 },
    { url: "https://indianexpress.com/section/business/feed/", section: "business", region: "india", src: "IE Business", top: false, limit: 2 },
    { url: "https://www.thehindu.com/business/feeder/default.rss", section: "business", region: "india", src: "The Hindu Business", top: false, limit: 2 },
    { url: "https://indianexpress.com/section/technology/feed/", section: "tech", region: "global", src: "IE Tech", top: false, limit: 2 },
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", section: "tech", region: "global", src: "BBC Tech", top: false, limit: 2 },
    { url: "https://indianexpress.com/section/entertainment/feed/", section: "entertainment", region: "india", src: "IE Entertainment", top: false, limit: 4 }
  ],
  hi: [
    { url: "https://feeds.bbci.co.uk/hindi/rss.xml", section: "politics", region: "india", src: "BBC Hindi", top: true, limit: 5 },
    { url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=hi&gl=IN&ceid=IN:hi", section: "world", region: "global", src: "Google News World", top: true, limit: 4 },
    { url: "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=hi&gl=IN&ceid=IN:hi", section: "sports", region: "india", src: "Google News Sports", top: false, limit: 4 },
    { url: "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=hi&gl=IN&ceid=IN:hi", section: "business", region: "india", src: "Google News Business", top: false, limit: 4 },
    { url: "https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=hi&gl=IN&ceid=IN:hi", section: "tech", region: "global", src: "Google News Tech", top: false, limit: 3 },
    { url: "https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=hi&gl=IN&ceid=IN:hi", section: "entertainment", region: "india", src: "Google News Entertainment", top: false, limit: 3 }
  ]
};

function decodeEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function cleanText(raw) {
  const decoded = decodeEntities(raw);
  return decoded.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function getTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = re.exec(block);
  return m ? m[1] : "";
}

function extractImageUrl(itemXml) {
  const mediaMatch = /<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i.exec(itemXml);
  if (mediaMatch) {
    const u = decodeEntities(mediaMatch[1]).trim().replace("/standard/240/", "/standard/640/");
    if (/^https?:\/\//i.test(u)) return u;
  }
  const encMatch = /<enclosure[^>]+url=["']([^"']+)["']/i.exec(itemXml);
  if (encMatch) {
    const u = decodeEntities(encMatch[1]).trim();
    if (/^https?:\/\//i.test(u)) return u;
  }
  const rawDesc = decodeEntities(getTag(itemXml, "description"));
  const imgMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(rawDesc);
  if (imgMatch) {
    const u = decodeEntities(imgMatch[1]).trim();
    if (/^https?:\/\//i.test(u)) return u;
  }
  return "";
}

function formatTimeAgo(pubStr) {
  const ts = Date.parse(pubStr);
  if (Number.isNaN(ts)) return "Latest";
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

async function fetchFeed(feed) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(feed.url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; GenZAdda/1.0)" }
    });
    clearTimeout(timer);
    if (!resp.ok) return [];

    const xml = await resp.text();
    const items = [];
    const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemRe.exec(xml)) !== null && items.length < feed.limit) {
      const block = match[1];
      let title = cleanText(getTag(block, "title"));
      if (!title) continue;

      let sourceName = cleanText(getTag(block, "source")) || feed.src;
      const tailMatch = /^(.+?)\s+-\s+([^-]{2,45})$/.exec(title);
      if (tailMatch) {
        title = tailMatch[1].trim();
        if (!getTag(block, "source")) sourceName = tailMatch[2].trim();
      }

      let desc = cleanText(getTag(block, "description"));
      if (desc.length > 240) desc = desc.slice(0, 237) + "...";

      const link = cleanText(getTag(block, "link"));
      const pubDate = cleanText(getTag(block, "pubDate"));
      const image = extractImageUrl(block);

      items.push({
        title,
        summary: desc || title,
        link,
        image,
        source: sourceName,
        section: feed.section,
        region: feed.region,
        isTopHeading: feed.top,
        published: pubDate,
        timeAgo: formatTimeAgo(pubDate)
      });
    }
    return items;
  } catch (_err) {
    return [];
  }
}

module.exports = async function handler(req, res) {
  const lang = req.query && req.query.lang === "hi" ? "hi" : "en";
  const feedList = FEEDS[lang];

  const results = await Promise.allSettled(feedList.map(fetchFeed));
  const items = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      items.push(...r.value);
    }
  }

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");
  res.status(200).json({
    lang,
    updatedAt: new Date().toISOString(),
    count: items.length,
    items
  });
};
