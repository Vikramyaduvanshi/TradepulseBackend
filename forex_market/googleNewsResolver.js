// googleNewsResolver.js
const cheerio = require("cheerio");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// news.google.com/rss/articles/<ID>?oc=5  ->  <ID>
function getArticleId(link) {
  try {
    const u = new URL(link);
    if (u.hostname !== "news.google.com") return null;
    const parts = u.pathname.split("/");
    const i = parts.findIndex((p) => p === "articles" || p === "read");
    return i >= 0 ? parts[i + 1] : null;
  } catch {
    return null;
  }
}

// Purane format ke links me asli URL ID ke andar hi base64 me hota hai
function decodeOldFormat(id) {
  let s = Buffer.from(id.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1");
  if (s.startsWith("\x08\x13\x22")) s = s.slice(3);
  if (s.endsWith("\xd2\x01\x00")) s = s.slice(0, -3);
  const len = s.charCodeAt(0);
  s = len >= 0x80 ? s.slice(2, len + 1) : s.slice(1, len + 1);
  return s;
}

// Naye format ke links (jaise tumhara) ke liye Google ke endpoint se poochna padta hai
async function decodeViaGoogle(id) {
  const page = await fetch(`https://news.google.com/articles/${id}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15000),
  });
  const $ = cheerio.load(await page.text());
  const div = $("c-wiz > div").first();
  const signature = div.attr("data-n-a-sg");
  const timestamp = div.attr("data-n-a-ts");
  if (!signature || !timestamp) return null;

  const inner =
    `["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],` +
    `"X","X",1,[1,1,1],1,1,null,0,0,null,0],"${id}",${timestamp},"${signature}"]`;
  const fReq = JSON.stringify([[["Fbv4je", inner]]]);

  const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": UA,
    },
    body: "f.req=" + encodeURIComponent(fReq),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;

  const text = await res.text();
  const parsed = JSON.parse(text.split("\n\n")[1]);
  const data = JSON.parse(parsed[0][2]);
  return data[1];
}

const cache = new Map(); // same link dobara resolve na ho

/**
 * Google News redirect link se asli article URL nikalta hai.
 * Normal URL ho to wahi return karta hai. Resolve na ho to null.
 */
async function resolveGoogleNewsUrl(link) {
  const id = getArticleId(link);
  if (!id) return link; // already a normal URL
  if (cache.has(id)) return cache.get(id);

  let result = null;

  try {
    const old = decodeOldFormat(id);
    if (/^https?:\/\//.test(old)) result = old;
  } catch {}

  if (!result) {
    try {
      const url = await decodeViaGoogle(id);
      if (url && /^https?:\/\//.test(url)) result = url;
    } catch (e) {
      console.log("Google News resolve error:", e.message);
    }
  }

  if (result) cache.set(id, result);
  return result;
}

module.exports = { resolveGoogleNewsUrl };