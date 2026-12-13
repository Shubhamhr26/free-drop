// Runs on GitHub Actions. Fetches free games, merges manual.json, writes games.json.
import { readFile, writeFile } from 'node:fs/promises';

const COUNTRY = (process.env.COUNTRY || 'US').toUpperCase(); // change in the workflow file if needed
const LOCALE = 'en-US';
const EPIC_PAGE = `https://store.epicgames.com/${LOCALE}/free-games`;

async function getJSON(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'free-drop-bot/1.0' } });
  if (!r.ok) throw new Error(`${url} returned ${r.status}`);
  return r.json();
}
async function readJSON(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

// Epic: public weekly free games feed
async function epic() {
  const url = `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=${LOCALE}&country=${COUNTRY}&allowCountries=${COUNTRY}`;
  const data = await getJSON(url);
  const items = data?.data?.Catalog?.searchStore?.elements ?? [];
  const now = Date.now();
  const out = [];
  for (const el of items) {
    const offers = (el.promotions?.promotionalOffers ?? []).flatMap(p => p.promotionalOffers ?? []);
    const live = offers.find(o =>
      o.discountSetting?.discountPercentage === 0 &&
      new Date(o.startDate).getTime() <= now && new Date(o.endDate).getTime() > now);
    if (!live) continue;
    const slug = (el.productSlug || el.urlSlug || el.offerMappings?.[0]?.pageSlug || el.catalogNs?.mappings?.[0]?.pageSlug || '').replace(/\/home$/, '');
    out.push({
      t: el.title, s: 'Epic', k: 'keep', e: new Date(live.endDate).toISOString(),
      n: 'Free to keep on the Epic Games Store until the offer ends.',
      u: slug ? `https://store.epicgames.com/${LOCALE}/p/${slug}` : EPIC_PAGE, auto: true
    });
  }
  return out;
}

// Steam: games discounted 100 percent (free to keep). Steam has no official giveaway feed.
async function steam() {
  const d = await getJSON(`https://store.steampowered.com/api/featuredcategories?cc=${COUNTRY.toLowerCase()}&l=english`);
  return (d?.specials?.items ?? [])
    .filter(i => i.discount_percent === 100 && i.final_price === 0 && i.discount_expiration)
    .map(i => ({
      t: i.name, s: 'Steam', k: 'keep', e: new Date(i.discount_expiration * 1000).toISOString(),
      n: '100 percent off on Steam for a limited time. Claim it to keep it.',
      u: `https://store.steampowered.com/app/${i.id}`, auto: true
    }));
}

const prev = await readJSON('games.json', { games: [] });
const manual = await readJSON('manual.json', []);
let games = [];

for (const [name, fn] of [['Epic', epic], ['Steam', steam]]) {
  try {
    const got = await fn();
    console.log(`${name}: ${got.length} free game(s)`);
    games.push(...got);
  } catch (err) {
    console.warn(`${name} failed (${err.message}). Keeping previous ${name} entries.`);
    games.push(...(prev.games || []).filter(g => g.s === name && g.auto));
  }
}
games.push(...manual);

const now = Date.now();
const seen = new Set();
games = games
  .filter(g => new Date(g.e).getTime() > now)
  .filter(g => { const key = g.s + '|' + g.t; if (seen.has(key)) return false; seen.add(key); return true; })
  .sort((a, b) => new Date(a.e) - new Date(b.e));

await writeFile('games.json', JSON.stringify({ updated: new Date().toISOString(), games }, null, 2) + '\n');
console.log(`Wrote games.json with ${games.length} game(s).`);
