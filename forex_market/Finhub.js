require("dotenv").config();
const axios = require("axios");
const { getNewsContent } = require("./newscontent");

const API_KEY = process.env.FINNHUB_KEY// key ab .env se aayegi (neeche note dekho)
const MAX_AGE_HOURS = 24;

// keyword: weight (kitna market-moving hai, 1-5)
const KEYWORDS = {
  fomc: 5, fed: 3, powell: 4, ecb: 4, lagarde: 4, boj: 4, boe: 4,
  rba: 3, rbi: 3, snb: 3,
  "rate hike": 5, "rate hikes": 5, "rate cut": 5, "rate cuts": 5,
  "interest rate": 4, "interest rates": 4,
  inflation: 4, cpi: 5, ppi: 3, nfp: 5, payrolls: 5,
  unemployment: 3, gdp: 4, recession: 4,
  hawkish: 4, dovish: 4,
  dollar: 3, usd: 2, eur: 2, gbp: 2, jpy: 2, dxy: 4, currency: 2,
  intervene: 4, intervenes: 4, intervention: 4,
  "treasury yields": 4, "bond yields": 4,
  gold: 3, oil: 3, crude: 3, brent: 3, wti: 3, opec: 4,
  war: 3, iran: 3, ukraine: 3, geopolitics: 3,
  tariff: 3, tariffs: 3, sanctions: 3,
  "risk-off": 4, "safe haven": 4,
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const PATTERNS = Object.entries(KEYWORDS).map(([word, weight]) => ({
  word,
  weight,
  regex: new RegExp(`\\b${escapeRegex(word)}\\b`, "i"),
}));

// Sentiment phrases
const USD_BULL = ["hawkish", "rate hike", "rate hikes", "hot inflation", "strong payrolls", "dollar rises", "dollar gains"];
const USD_BEAR = ["dovish", "rate cut", "rate cuts", "weak payrolls", "dollar falls", "dollar slips"];
const RISK_OFF = ["war", "iran", "ukraine", "geopolitics", "sanctions", "recession", "safe haven", "risk-off"];

const countHits = (text, phrases) =>
  phrases.filter((p) => new RegExp(`\\b${escapeRegex(p)}\\b`, "i").test(text)).length;

function getSentiment(text) {
  const bull = countHits(text, USD_BULL);
  const bear = countHits(text, USD_BEAR);
  const risk = countHits(text, RISK_OFF);

  if (!bull && !bear && !risk) return "Neutral";
  if (bull && bear) return "Mixed";

  const parts = [];
  if (bull) parts.push("USD Bullish");
  if (bear) parts.push("USD Bearish");
  if (risk) parts.push("Risk-Off");
  return parts.join(" + ");
}

// ==========================================
// FETCH NEWS
// ==========================================
async function fetchCategory(category) {
  const res = await axios.get("https://finnhub.io/api/v1/news", {
    params: { category, token: API_KEY },
    timeout: 10000,
  });
  return Array.isArray(res.data) ? res.data : [];
}

async function fetchData() {
  const categories = ["general", "forex"];

  const results = await Promise.allSettled(categories.map(fetchCategory));

  const all = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      all.push(...r.value);
    } else {
      console.log(`❌ FETCH ERROR (${categories[i]}):`, r.reason?.response?.status, r.reason?.message);
    }
  });

  return all;
}

// ==========================================
// CLEAN + FILTER + SCORE
// ==========================================
async function cleanData(arr) { // async lagaya, kyunki andar await use ho raha hai
  const uniqueNews = [];
  const seen = new Set();
  const cutoff = Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000;

  for (const val of arr) {
    if (!val.headline) continue; // summary khaali ho sakta hai

    const publishedAt = new Date(val.datetime * 1000);
    if (publishedAt.getTime() < cutoff) continue;

    // Duplicates
    const cleanTitle = val.headline.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    if (seen.has(cleanTitle)) continue;
    seen.add(cleanTitle);

    const headline = val.headline;
    const summary = val.summary || "";
    const fullText = `${headline} ${summary}`;

    // Keyword match + weighted score (headline mein match ho to double)
    const matchedKeywords = [];
    let impactScore = 0;

    for (const { word, weight, regex } of PATTERNS) {
      if (regex.test(headline)) {
        matchedKeywords.push(word);
        impactScore += weight * 2;
      } else if (regex.test(summary)) {
        matchedKeywords.push(word);
        impactScore += weight;
      }
    }

    if (matchedKeywords.length === 0) continue;

    let impactLevel = "LOW";
    if (impactScore >= 15) impactLevel = "HIGH";
    else if (impactScore >= 8) impactLevel = "MEDIUM";

    let item = { headline, url: val.url, publishedAt };
    let {content} = await getNewsContent(item); // item pass kiya (pehle khaali call tha)

    uniqueNews.push({
      title: headline,
      summary,
      source: val.source,
      url: val.url,
      image: val.image,
      publishedAt,
      matchedKeywords,
      impactScore,
      impactLevel,
      sentiment: getSentiment(fullText),
      description: content,
      content: "",
    });
  }

  // Pehle impact, barabar ho to latest pehle
  uniqueNews.sort(
    (a, b) => b.impactScore - a.impactScore || b.publishedAt - a.publishedAt
  );

  return uniqueNews;
}

// ==========================================
// MAIN ENGINE
// ==========================================
async function finhubMAIN() {
  const rawData = await fetchData();
  const cleanedNews = await cleanData(rawData);

  // console.log("RAW:", rawData.length, "| CLEANED:", cleanedNews.length);
  // console.log(JSON.stringify(cleanedNews.slice(0, 2), null, 2));
  return cleanedNews.slice(0,7)
}

module.exports = { finhubMAIN };
// finhubMAIN();
// Direct chalane par test output