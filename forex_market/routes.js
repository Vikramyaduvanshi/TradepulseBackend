let express = require("express")
const { scrapePage } = require("./scrape");
const Authmiddleware = require("../middleware/Authmiddleware")
const { Finalanalysedforex, Usermodel } = require("../modal/modal");
const modelFunction = require("./analysed.mdel");
const checkLimit = require("../modal/checklimit");


let Forexrouter = express.Router()

Forexrouter.get("/full_market_analysed", async (req, res) => {

  try {
    let getalldata = await Finalanalysedforex.findOne()
    res.json({ message: "data fetched successfully", getalldata })
  } catch (e) {
    res.json({ message: e.message, success: true })
  }


})
const TTL_MS = 12 * 60 * 60 * 1000; // 12 ghante
const MAX_ENTRIES = 200;            // Render RAM ke liye; zyada hue to sabse purani hat jayegi
const MIN_DESC_LENGTH = 50;         // isse chhota description ho to page scrape hoga

const analysedstore = new Map(); // "newsId|language" -> { value, exp }
const inflight = new Map();      // "newsId|language" -> Promise (ek saath same request par ek hi kaam)

// main() se status code ke saath error bhejne ke liye (res main me available nahi hota)
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function formatRetryTime(date) {
  if (!date) return "some time";
  return new Date(date).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getCached(key) {
  const hit = analysedstore.get(key);
  if (!hit) return null;
  if (hit.exp <= Date.now()) {
    analysedstore.delete(key); // expire ho gaya
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  analysedstore.delete(key); // same key dobara set ho to bekaar me kisi aur ko evict na kare
  if (analysedstore.size >= MAX_ENTRIES) {
    analysedstore.delete(analysedstore.keys().next().value); // sabse purani hatao
  }
  analysedstore.set(key, { value, exp: Date.now() + TTL_MS });
}

// Isi news ka kisi aur language me result hai? (purana "language badli" wala case)
function hasOtherLanguage(newsId, language) {
  const prefix = `${newsId}|`;
  const own = `${prefix}${language}`;
  const now = Date.now();
  for (const [k, v] of analysedstore) {
    if (k.startsWith(prefix) && k !== own && v.exp > now) return true;
  }
  return false;
}

async function main(url, language, description, newsId, email) {
  const id = newsId || url;
  const key = `${id}|${language}`;

  // 1) Same news + same language: seedha cache se (limit consume nahi hoti)
  const hit = getCached(key);
  if (hit) return hit;

  // 2) User check (email na ho to findOne({email: undefined}) kisi bhi user ko match kar sakta hai)
  const user = email
    ? await Usermodel.findOne({ email }).select("_id").lean()
    : null;
  if (!user) throw new HttpError(404, "User not found");

  // 3) Limit check
  if (!(await checkLimit(user._id))) {
    const u = await Usermodel.findById(user._id).select("limit.blockedUntil").lean();
    const blockedUntil = u?.limit?.blockedUntil;
    throw new HttpError(
      429,
      `Limit has crossed, please try again after ${formatRetryTime(blockedUntil)}`,
      { retryAfter: blockedUntil }
    );
  }

  // 4) Same key par kaam chal raha hai to usi ka wait karo
  if (inflight.has(key)) return inflight.get(key);

  const p = (async () => {
    let newsanalysed;

    if (hasOtherLanguage(id, language) || description?.length >= MIN_DESC_LENGTH) {
      // Dusri language me analysis ho chuka hai ya description kaafi hai: scrape ki zarurat nahi
      newsanalysed = await modelFunction(description, language);
    } else {
      // Bilkul nayi news aur chhota description: scrape karo
      const scraped = await scrapePage(url, { stealth: true });
      if (scraped.success) {
        newsanalysed = await modelFunction(scraped, language);
      }
    }

    if (newsanalysed) setCached(key, newsanalysed);
    return newsanalysed;
  })().finally(() => inflight.delete(key));

  inflight.set(key, p);
  return p;
}

Forexrouter.post("/analysed_news", async (req, res) => {
  try {
    const { url, language, description, email, newsId } = req.body;
    console.log(url, language, email, newsId, "analysed forex news");

    const data = await main(url, language, description, newsId, email);
    res.json({ success: true, data });
  } catch (e) {
    const body = { success: false, message: e.message, ...e.extra };
    // 404/429 ko apna status code, baaki errors pehle jaise 200 + success:false
    if (e.status) res.status(e.status).json(body);
    else res.json(body);
  }
});



module.exports = Forexrouter
