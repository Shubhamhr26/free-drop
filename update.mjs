// Free Drop: fetch live promotions, enrich artwork and regional prices.
// Node 20+, no dependencies. Run from the repository root.
import { readFile, writeFile } from 'node:fs/promises';
const COUNTRY = (process.env.COUNTRY || 'US').toUpperCase();
const LOCALE = 'en-US';
const EPIC_PAGE = `https://store.epicgames.com/${LOCALE}/free-games`;
const STEAM = 'https://store.steampowered.com';
const cc = COUNTRY.toLowerCase();
const region = { priceRegion: COUNTRY };
async function getJSON(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'free-drop-bot/2.0', accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
  return r.json();
}
async function readJSON(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
function https(value) { try { const u = new URL(value); return u.protocol === 'https:' ? u.href : undefined; } catch { return undefined; } }
function nonempty(v) { return typeof v === 'string' && v.trim() ? v.trim() : undefined; }
function amount(v, currency) {
  if (!Number.isSafeInteger(v) || v < 0 || !/^[A-Z]{3}$/.test(currency || '')) return undefined;
  try { return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(v / 100); }
  catch { return undefined; }
}
function epicMetadata(el) {
  const images = Array.isArray(el.keyImages) ? el.keyImages : [];
  let image;
  for (const type of ['OfferImageWide','DieselStoreFrontWide','Thumbnail','OfferImageTall','DieselStoreFrontTall','featuredMedia']) {
    image = images.filter(i => i.type === type).map(i => https(i.url)).find(Boolean);
    if (image) break;
  }
  const p = el.price?.totalPrice;
  const originalPrice = p?.originalPrice > 0 ? nonempty(p.fmtPrice?.originalPrice) : undefined;
  const currentPrice = Number.isFinite(p?.discountPrice) && p.discountPrice >= 0 ? nonempty(p.fmtPrice?.discountPrice) : undefined;
  return { image, originalPrice, currentPrice, currency: p?.currencyCode, ...region };
}
async function epic() {
  const data = await getJSON(`https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=${LOCALE}&country=${COUNTRY}&allowCountries=${COUNTRY}`);
  const items = data?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(items)) throw Error('Unexpected Epic response');
  const now = Date.now(), out = [];
  for (const el of items) {
    const offers = (el.promotions?.promotionalOffers ?? []).flatMap(p => p.promotionalOffers ?? []);
    const live = offers.find(o => o.discountSetting?.discountPercentage === 0 && Date.parse(o.startDate) <= now && Date.parse(o.endDate) > now);
    if (!live || !el.title) continue;
    // If the regional price explicitly disagrees with the free offer, do not advertise it.
    if (Number.isFinite(el.price?.totalPrice?.discountPrice) && el.price.totalPrice.discountPrice !== 0) continue;
    const slug = (el.productSlug || el.urlSlug || el.offerMappings?.[0]?.pageSlug || el.catalogNs?.mappings?.[0]?.pageSlug || '').replace(/\/home$/, '');
    out.push({ t: el.title, s: 'Epic', k: 'keep', e: new Date(live.endDate).toISOString(), n: 'Free to keep on the Epic Games Store until the offer ends.', u: slug ? `https://store.epicgames.com/${LOCALE}/p/${slug}` : EPIC_PAGE, auto: true, ...epicMetadata(el) });
  }
  return out;
}
function steamMetadata(i) {
  const currency = i.currency;
  return { image: https(i.large_capsule_image) || https(i.header_image), originalPrice: i.original_price > 0 ? amount(i.original_price, currency) : undefined, currentPrice: amount(i.final_price, currency), currency, ...region };
}
async function steam() {
  const d = await getJSON(`${STEAM}/api/featuredcategories?cc=${cc}&l=english`);
  if (!Array.isArray(d?.specials?.items)) throw Error('Unexpected Steam response');
  return d.specials.items.filter(i => i.discount_percent === 100 && i.final_price === 0 && i.original_price > 0 && Number(i.discount_expiration) * 1000 > Date.now() && Number.isSafeInteger(i.id) && (i.type === 0 || i.type === undefined))
    .map(i => ({ t: i.name, s: 'Steam', k: 'keep', e: new Date(i.discount_expiration * 1000).toISOString(), n: '100 percent off on Steam for a limited time. Claim it to keep it.', u: `${STEAM}/app/${i.id}`, appId: i.id, auto: true, ...steamMetadata(i) }));
}
function steamId(g) {
  const id = Number(g.appId || g.appid);
  if (Number.isSafeInteger(id) && id > 0) return id;
  try { const u = new URL(g.u); const m = u.hostname === 'store.steampowered.com' && u.pathname.match(/^\/app\/(\d+)(?:\/|$)/); return m ? Number(m[1]) : undefined; } catch { return undefined; }
}
function normalizedTitle(t) { return String(t ?? '').normalize('NFKC').toLowerCase().replace(/[™®]/g, '').replace(/[^\p{L}\p{N}]+/gu, ''); }
const detailsCache = new Map();
async function steamDetails(id) {
  if (!detailsCache.has(id)) detailsCache.set(id, getJSON(`${STEAM}/api/appdetails?appids=${id}&cc=${cc}&l=english`).then(r => r?.[id]?.success ? r[id].data : undefined));
  return detailsCache.get(id);
}
async function enrichSteam(g) {
  // Existing manual entries may link to a generic specials page. Resolve only an exact, unique title.
  let id = steamId(g);
  if (!id) {
    const search = await getJSON(`${STEAM}/api/storesearch/?term=${encodeURIComponent(g.t)}&cc=${cc}&l=english`);
    const hits = (search.items ?? []).filter(i => normalizedTitle(i.name) === normalizedTitle(g.t) && i.type === 'app' && Number.isSafeInteger(i.id));
    const ids = [...new Set(hits.map(i => i.id))];
    if (ids.length !== 1) return g;
    id = ids[0];
  }
  const d = await steamDetails(id);
  if (!d || (!steamId(g) && normalizedTitle(d.name) !== normalizedTitle(g.t))) return g;
  const p = d.price_overview;
  const result = { ...g, appId: id, u: `${STEAM}/app/${id}` };
  const image = https(d.header_image) || https(d.capsule_image);
  if (image && !result.image) result.image = image;
  // For free weekends, show the purchase price, not a misleading $0 ownership price.
  if (p) {
    const initial = p.initial > 0 ? nonempty(p.initial_formatted) || amount(p.initial, p.currency) : undefined;
    const final = amount(p.final, p.currency) ? nonempty(p.final_formatted) || amount(p.final, p.currency) : undefined;
    if (initial) result.originalPrice = initial;
    if (g.k === 'play' && final) result.purchasePrice = final;
    if (g.k === 'keep' && p.final === 0 && final) result.currentPrice = final;
    if (p.currency) result.currency = p.currency;
    result.priceRegion = COUNTRY;
  }
  return result;
}
const prev = await readJSON('games.json', { games: [] });
const manual = await readJSON('manual.json', []);
if (!Array.isArray(manual)) throw Error('manual.json must contain an array');
let games = [];
for (const [name, fn] of [['Epic', epic], ['Steam', steam]]) {
  try { const got = await fn(); console.log(`${name}: ${got.length} free game(s)`); games.push(...got); }
  catch (err) { console.warn(`${name} failed (${err.message}). Keeping previous ${name} entries.`); games.push(...(prev.games || []).filter(g => g.s === name && g.auto)); }
}
games.push(...manual);
const now = Date.now(), seen = new Set();
games = games.filter(g => g && typeof g.t === 'string' && Date.parse(g.e) > now)
  .filter(g => { const key = g.s + '|' + g.t; if (seen.has(key)) return false; seen.add(key); return true; })
  .sort((a,b) => Date.parse(a.e) - Date.parse(b.e));
// Additional Steam lookups are best-effort. Never drop a valid offer on metadata failure.
for (let i = 0; i < games.length; i++) {
  const g = games[i];
  if (g.s !== 'Steam' || (g.auto && g.image && g.originalPrice)) continue;
  try { games[i] = await enrichSteam(g); }
  catch (err) { console.warn(`Steam metadata unavailable for ${g.t}: ${err.message}`); }
}
await writeFile('games.json', JSON.stringify({ updated: new Date().toISOString(), games }, null, 2) + '\n');
console.log(`Wrote games.json with ${games.length} game(s).`);
