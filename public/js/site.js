/**
 * Maya Flora storefront.
 *
 * A small hand-rolled SPA: history routing, a localStorage basket that is
 * always re-priced by the server, and progressive first-party analytics.
 */
import { bouquetSVG } from './bouquet.js';
import { icon, iconOrText } from './icons.js';
import { t, lang, setLang, locale, LANGS } from './i18n.js';

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  settings: {},
  categories: [],
  faqs: [],
  testimonials: [],
  stats: {},
  cart: [],
  coupon: '',
  pricing: null
};

/* ------------------------------------------------------------------ */
/* Currency: prices are stored and charged in the shop's currency;     */
/* visitors abroad see an estimate in their own.                       */
/* ------------------------------------------------------------------ */

const EURO = 'AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES';
const COUNTRY_CURRENCY = {
  ...Object.fromEntries(EURO.split(' ').map((c) => [c, 'EUR'])),
  DK: 'DKK', NP: 'NPR', IN: 'INR', US: 'USD', GB: 'GBP', SE: 'SEK', NO: 'NOK', IS: 'ISK',
  CH: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', TR: 'TRY', CA: 'CAD',
  AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', HK: 'HKD', SG: 'SGD', MY: 'MYR', TH: 'THB',
  ID: 'IDR', PH: 'PHP', VN: 'VND', KR: 'KRW', PK: 'PKR', BD: 'BDT', LK: 'LKR', BT: 'BTN',
  AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', IL: 'ILS', ZA: 'ZAR', NG: 'NGN', KE: 'KES',
  EG: 'EGP', BR: 'BRL', MX: 'MXN'
};
// Without a geo header (e.g. running locally) the computer's time zone is the best hint.
const TZ_COUNTRY = {
  'Asia/Kathmandu': 'NP', 'Asia/Katmandu': 'NP', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN',
  'Europe/Copenhagen': 'DK', 'Asia/Thimphu': 'BT', 'Asia/Dhaka': 'BD', 'Asia/Karachi': 'PK',
  'Asia/Colombo': 'LK', 'Asia/Dubai': 'AE', 'Europe/London': 'GB', 'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO', 'Australia/Sydney': 'AU', 'Asia/Tokyo': 'JP', 'Asia/Singapore': 'SG'
};
const CURRENCY_KEY = 'mf_currency';

/** { base, code, rate } — rate is 1 when showing the shop's own currency. */
const fx = { base: 'USD', code: 'USD', rate: 1, rates: null };

function guessCountry() {
  if (state.visitor_country) return state.visitor_country;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
  } catch {}
  const region = (navigator.language || '').split('-')[1];
  return region ? region.toUpperCase() : '';
}

function setCurrency(code, remember = false) {
  const ok = code === fx.base || (fx.rates && fx.rates[code] > 0);
  fx.code = ok ? code : fx.base;
  fx.rate = fx.code === fx.base ? 1 : fx.rates[fx.code];
  if (remember) { try { localStorage.setItem(CURRENCY_KEY, fx.code); } catch {} }
}

function initCurrency(ratesData) {
  fx.base = state.settings.currency_code || 'USD';
  fx.rates = ratesData?.base === fx.base ? ratesData.rates : null;
  let saved = '';
  try { saved = localStorage.getItem(CURRENCY_KEY) || ''; } catch {}
  setCurrency(saved || COUNTRY_CURRENCY[guessCountry()] || fx.base);
}

/** Amount in the shop's own currency, exactly as it will be charged. */
const baseMoney = (n) =>
  `${state.settings.currency || '$'}${Number(n || 0).toLocaleString(locale(), {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  })}`;

const money = (n) => {
  if (fx.code === fx.base) return baseMoney(n);
  const v = Number(n || 0) * fx.rate;
  try {
    return new Intl.NumberFormat(locale(), {
      style: 'currency', currency: fx.code, currencyDisplay: 'narrowSymbol',
      // Large-unit currencies (NPR, INR, JPY…) read better without paise/cents.
      minimumFractionDigits: fx.rate >= 10 ? 0 : 2, maximumFractionDigits: fx.rate >= 10 ? 0 : 2
    }).format(v);
  } catch {
    return `${fx.code} ${v.toFixed(2)}`;
  }
};

/** Shown at checkout when prices are converted, so nobody is surprised by the charge. */
const chargeNote = (total) => fx.code === fx.base ? '' :
  `<p class="muted fx-note">${t('Prices in {code} are estimates. You will be charged {amount}.', {
    code: esc(fx.code), amount: `<strong>${baseMoney(total)} ${esc(fx.base)}</strong>` })}</p>`;

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    ...options
  });
  const isJSON = (res.headers.get('content-type') || '').includes('json');
  const data = isJSON ? await res.json() : null;
  if (!res.ok) throw new Error(t(data?.error) || t('Request failed ({status})', { status: res.status }));
  // Server messages are written in English; show them in the visitor's language.
  if (data && typeof data.message === 'string') data.message = t(data.message);
  return data;
}

let toastTimer;
function toast(message, kind = '') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function track(type, extra = {}) {
  navigator.sendBeacon?.('/api/track', new Blob(
    [JSON.stringify({ type, path: location.pathname, referrer: document.referrer, ...extra })],
    { type: 'application/json' }
  ));
}

// The bouquet is always drawn on a 240pt canvas; the viewBox scales it to
// whatever the slot needs, so a 68px cart thumb keeps its petals.
const ART = 240;

const bouquet = (p) =>
  `<svg viewBox="0 0 ${ART} ${ART}" role="img" aria-label="${esc(p.name)}">${
    bouquetSVG(p.seed, p.palette, p.bloom_count, ART, ART)}</svg>`;

/* ------------------------------------------------------------------ */
/* Photos: served resized                                              */
/* ------------------------------------------------------------------ */

/*
 * Uploaded photos are straight off a phone, 3–4 MB each. Vercel's image
 * service hands out a resized WebP/AVIF copy instead, a few dozen KB at card
 * size. Widths must be ones listed under "images.sizes" in vercel.json.
 */
const IMG_WIDTHS = [96, 160, 320, 480, 640, 960, 1280, 1920];
const OPTIMISABLE = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;
const canOptimise = (url) =>
  OPTIMISABLE.test(url) && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
const resized = (url, w) => `/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;

/** Typical rendered width of each photo slot, for the browser to pick a size. */
const SLOT = {
  card: '(max-width: 720px) 50vw, 290px',
  tile: '240px',
  thumb: '80px',
  page: '(max-width: 900px) 100vw, 560px',
  quick: '(max-width: 720px) 100vw, 430px',
  hero: '(max-width: 900px) 90vw, 520px'
};

/**
 * An <img> for an uploaded photo. `data-orig` keeps the full-size address so
 * a failed resize falls back to it (see the error listener below).
 */
function photo(url, { alt = '', slot = 'card', lazy = true, extra = '' } = {}) {
  if (!url) return '';
  const attrs = `alt="${esc(alt)}" decoding="async" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} ${extra}`;
  if (!canOptimise(url)) return `<img src="${esc(url)}" ${attrs}>`;
  const srcset = IMG_WIDTHS.filter((w) => w <= 1920).map((w) => `${resized(url, w)} ${w}w`).join(', ');
  return `<img src="${resized(url, 640)}" srcset="${srcset}" sizes="${SLOT[slot] || SLOT.card}"
    data-orig="${esc(url)}" ${attrs}>`;
}

// If the image service cannot deliver (for example when testing a copy of the
// site outside Vercel), show the original file rather than a broken picture.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName !== 'IMG' || !img.dataset.orig || img.dataset.fellBack) return;
  img.dataset.fellBack = '1';
  // Handled: other listeners (the hero drops broken slides) only hear about it
  // if the original file fails too.
  e.stopPropagation();
  img.removeAttribute('srcset');
  img.src = img.dataset.orig;
}, true);

const productArt = (p, slot = 'card', lazy = true) =>
  p.image_url ? photo(p.image_url, { alt: p.name, slot, lazy }) : bouquet(p);

const stars = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));

/* ------------------------------------------------------------------ */
/* Basket                                                              */
/* ------------------------------------------------------------------ */

const CART_KEY = 'fb_cart_v1';

function loadCart() {
  try { state.cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch { state.cart = []; }
  try { state.coupon = localStorage.getItem('fb_coupon') || ''; } catch { state.coupon = ''; }
}

function saveCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    localStorage.setItem('fb_coupon', state.coupon);
  } catch { /* private mode: the basket simply won't persist */ }
  const count = state.cart.reduce((s, i) => s + i.qty, 0);
  const badge = $('#cartCount');
  badge.textContent = count;
  badge.hidden = count === 0;
}

function addToCart(product, qty = 1) {
  const line = state.cart.find((i) => i.id === product.id);
  if (line) line.qty = Math.min(99, line.qty + qty);
  else state.cart.push({ id: product.id, qty, name: product.name, price: product.price,
    palette: product.palette, seed: product.seed, bloom_count: product.bloom_count,
    slug: product.slug, image_url: product.image_url });
  saveCart();
  track('add_to_cart', { product_id: product.id });
  toast(t('Added "{name}" to your basket', { name: product.name }));
  refreshCart();
}

function setQty(id, qty) {
  const line = state.cart.find((i) => i.id === id);
  if (!line) return;
  if (qty <= 0) state.cart = state.cart.filter((i) => i.id !== id);
  else line.qty = Math.min(99, qty);
  saveCart();
  refreshCart();
}

async function priceCart() {
  if (!state.cart.length) { state.pricing = null; return null; }
  try {
    state.pricing = await api('/api/cart/price', {
      method: 'POST',
      body: JSON.stringify({ items: state.cart.map((i) => ({ id: i.id, qty: i.qty })), coupon: state.coupon })
    });
    // Reconcile anything the server rejected (sold out, price changed).
    for (const line of state.pricing.lines) {
      const local = state.cart.find((i) => i.id === line.product_id);
      if (local) {
        local.qty = line.qty;
        local.price = line.unit_price;
        // The basket may predate the product's photo (or a photo change), so
        // always take the current one from the server.
        local.image_url = line.image_url || '';
        local.name = line.name;
      }
    }
    const keep = new Set(state.pricing.lines.map((l) => l.product_id));
    state.cart = state.cart.filter((i) => keep.has(i.id));
    saveCart();
    if (state.pricing.problems?.length) toast(t(state.pricing.problems[0]), 'error');
    return state.pricing;
  } catch (err) {
    toast(err.message, 'error');
    return null;
  }
}

async function refreshCart() {
  const body = $('#cartBody');
  const foot = $('#cartFoot');

  if (!state.cart.length) {
    body.innerHTML = `<div class="empty-state">
      <div class="e-ico">${icon('basket', { size: 42, stroke: 1.4 })}</div>
      <p>${t('Your basket is empty.')}</p>
      <p style="margin-top:14px"><a href="/shop" data-link class="btn btn-primary btn-sm">${t('Browse bouquets')}</a></p>
    </div>`;
    foot.hidden = true;
    return;
  }

  const paintLines = () => {
    body.innerHTML = state.cart.map((i) => `
      <div class="cart-item">
        <div class="thumb">${productArt(i, 'thumb')}</div>
        <div class="ci-body">
          <div class="ci-name">${esc(i.name)}</div>
          <div class="ci-price">${t('{price} each', { price: money(i.price) })}</div>
          <div class="ci-actions">
            <div class="mini-qty">
              <button data-qty="${i.id}" data-delta="-1" aria-label="${t('Decrease')}">−</button>
              <span>${i.qty}</span>
              <button data-qty="${i.id}" data-delta="1" aria-label="${t('Increase')}">+</button>
            </div>
            <button class="link-danger" data-remove="${i.id}">${t('Remove')}</button>
          </div>
        </div>
        <div style="font-weight:800">${money(i.price * i.qty)}</div>
      </div>`).join('');
  };
  paintLines();

  const p = await priceCart();
  if (!p) { foot.hidden = true; return; }
  // Pricing brings current photos, names and quantities; repaint with them.
  if (!state.cart.length) return refreshCart();
  paintLines();

  foot.hidden = false;
  foot.innerHTML = `
    <div class="coupon-row">
      <input id="couponInput" placeholder="${t('Discount code')}" value="${esc(state.coupon)}">
      <button class="btn btn-outline btn-sm" id="couponApply">${t('Apply')}</button>
    </div>
    ${p.coupon_error ? `<div class="form-err" style="margin-bottom:10px">${esc(t(p.coupon_error))}</div>` : ''}
    ${totalsRows(p)}
    ${p.shipping > 0 && p.free_shipping_over > 0
      ? `<div class="line-row muted" style="font-size:12.5px"><span>${t('Spend {amount} more for free shipping',
          { amount: money(p.free_shipping_over - p.subtotal) })}</span><span></span></div>` : ''}
    <div class="line-row total"><span>${t('Total')}</span><span>${money(p.total)}</span></div>
    ${chargeNote(p.total)}
    <a href="/checkout" data-link class="btn btn-primary btn-block">${t('Go to checkout')}</a>`;
}

/** Subtotal, discount and shipping rows, shared by the basket and checkout. */
function totalsRows(p) {
  return `
    <div class="line-row"><span>${t('Subtotal')}</span><span>${money(p.subtotal)}</span></div>
    ${p.discount > 0 ? `<div class="line-row" style="color:var(--sage-deep)"><span>${
      t('Discount {code}', { code: esc(p.coupon?.code || '') })}</span><span>−${money(p.discount)}</span></div>` : ''}
    <div class="line-row"><span>${t('Shipping')}</span><span>${p.shipping === 0 ? t('Free') : money(p.shipping)}</span></div>`;
}

const openCart = () => { $('#cartDrawer').classList.add('open'); $('#scrim').classList.add('show'); refreshCart(); };
const closeCart = () => { $('#cartDrawer').classList.remove('open'); $('#scrim').classList.remove('show'); };

/* ------------------------------------------------------------------ */
/* Page: home                                                          */
/* ------------------------------------------------------------------ */

function skeletonGrid(n = 4) {
  return `<div class="grid">${Array.from({ length: n }, () =>
    `<div class="skel"><div class="skel-box"></div><div class="skel-line"></div><div class="skel-line short"></div></div>`
  ).join('')}</div>`;
}

async function pageHome() {
  const s = state.settings;
  const heroArt = bouquetSVG(7, 'rose', 5, 400, 400);
  // Phones hide the hero photo (CSS); a lazy image that is never shown is
  // never downloaded, so only big screens fetch it straight away.
  const phone = window.matchMedia('(max-width: 720px)').matches;

  $('#app').innerHTML = `
    <section class="hero">
      <div>
        <span class="eyebrow">${t('Handmade · Never wilts')}</span>
        <h1>${esc(t(s.hero_title))}</h1>
        <div class="btn-row">
          <a href="/shop" data-link class="btn btn-primary">${t('Shop bouquets')}</a>
          <a href="/shop?category=diy-kits" data-link class="btn btn-outline">${t('Try a DIY kit')}</a>
        </div>
      </div>
      <div class="hero-art">
        <div class="hero-blob"></div>
        ${state.hero_slides?.length ? `
          <div class="hero-slider" id="heroSlider" tabindex="0"
               aria-roledescription="carousel" aria-label="${t('Bouquet photos')}">
            ${state.hero_slides.map((sl, i) => `
              <figure class="hero-slide ${i === 0 ? 'on' : ''}" data-slide="${i}"
                      aria-hidden="${i === 0 ? 'false' : 'true'}">
                ${photo(sl.image_url, { alt: sl.caption || t('Handmade bouquet'), slot: 'hero', lazy: i > 0 || phone })}
                ${sl.caption ? `<figcaption>${esc(sl.caption)}</figcaption>` : ''}
              </figure>`).join('')}
            ${state.hero_slides.length > 1 ? `
              <div class="hero-dots" role="tablist" aria-label="${t('Choose a photo')}">
                ${state.hero_slides.map((_, i) => `
                  <button role="tab" data-dot="${i}" class="${i === 0 ? 'on' : ''}"
                          aria-selected="${i === 0}" aria-label="${t('Photo {n}', { n: i + 1 })}"></button>`).join('')}
              </div>` : ''}
          </div>`
        : `<svg viewBox="0 0 400 400" aria-hidden="true">${heroArt}</svg>`}
      </div>
    </section>

    <section class="occasions">
      <div class="chip-scroll">
        ${state.categories.map((c) => `
          <a href="/shop?category=${encodeURIComponent(c.slug)}" data-link class="chip">
            <span class="chip-ico" style="background:${esc(c.color)}">${
              iconOrText(c.icon, { size: 16 })}</span>${esc(t(c.name))}
          </a>`).join('')}
      </div>
    </section>

    <section class="gallery-section">
      <div class="section-head gallery-head">
        <div>
          <h2>${t('Straight from the worktable')}</h2>
          <p>${t('Every bouquet we have made lately. Tap one to buy it.')}</p>
        </div>
        <div class="gallery-controls">
          <button class="icon-btn" id="galleryPrev" aria-label="${t('Scroll left')}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button class="icon-btn" id="galleryNext" aria-label="${t('Scroll right')}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div class="gallery-strip" id="galleryStrip" tabindex="0"
           aria-label="${t('Bouquet photos. Scroll or drag to browse.')}"></div>
    </section>

    <section class="section" id="shop">
      <div class="section-head">
        <div>
          <h2>${t('Best-loved bouquets')}</h2>
        </div>
        <a href="/shop" data-link class="see-all">${t('Shop all bouquets →')}</a>
      </div>
      <div id="featuredGrid">${skeletonGrid(4)}</div>
    </section>

    <section class="section cv">
      <div class="why">
        <div class="why-item">
          <div class="why-ico" style="background:#DCF0D8;color:#1B6B23">${icon('handmade', { size: 24 })}</div>
          <h3>${t('Twisted with care')}</h3>
          <p>${t('No factories, no moulds. Every petal is looped by hand by our small team, so no two bouquets are ever quite the same.')}</p>
        </div>
        <div class="why-item">
          <div class="why-ico" style="background:#DCEAD8;color:#4E7343">${icon('leaf', { size: 24 })}</div>
          <h3>${esc(t('Allergy-free & pet-safe'))}</h3>
          <p>${esc(t("No pollen, no water, no wilting leaves on the floor. Just soft, fuzzy colour that's safe around kids and curious pets."))}</p>
        </div>
        <div class="why-item">
          <div class="why-ico" style="background:#F6E3C0;color:#8A6320">${icon('infinity', { size: 24 })}</div>
          <h3>${t('Built to outlast the moment')}</h3>
          <p>${t('A real bouquet fades in a week. Yours will still be on the shelf next year, and the year after that.')}</p>
        </div>
      </div>
    </section>

    <section class="section cv">
      <div class="promo">
        <div>
          <h2>${t('Prefer to twist your own?')}</h2>
          <p>${t('Our DIY kits come with pre-cut pipe cleaners, a printed pattern card, and everything you need to shape your first bouquet in an evening. No experience needed.')}</p>
          <a href="/shop?category=diy-kits" data-link class="btn btn-primary">${t('Shop DIY kits')}</a>
        </div>
        <svg viewBox="0 0 400 280" style="width:100%;max-width:420px;justify-self:center" aria-hidden="true">${
          bouquetSVG(21, 'sage', 4, 400, 280)}</svg>
      </div>
    </section>

    <section class="section cv">
      <div class="section-head">
        <div><h2>${t('What our flower-people say')}</h2><p>${t('Real words from real inboxes.')}</p></div>
      </div>
      <div class="testi-grid">
        ${state.testimonials.slice(0, 3).map((r) => {
          const initials = r.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
          const colors = ['#2E9B3E', '#A8D3A0', '#1B6B23', '#6DBB72'];
          return `<div class="testi-card">
            <div class="stars">${stars(r.rating)}</div>
            <p>"${esc(r.body)}"</p>
            <div class="testi-who">
              <div class="avatar" style="background:${colors[r.name.length % colors.length]}">${esc(initials)}</div>
              <div><div class="name">${esc(r.name)}</div><div class="loc">${esc(r.location || '')}</div></div>
            </div>
          </div>`;
        }).join('') || `<p class="muted">${t('No reviews yet. Yours could be the first.')}</p>`}
      </div>
    </section>

    <section class="section cv" id="faq">
      <div class="section-head" style="justify-content:center;text-align:center;flex-direction:column;align-items:center">
        <h2>${t('Questions, answered')}</h2>
        <p>${esc(t("Can't find what you need? {link} and we'll reply within a day.")).replace('{link}',
          `<a href="/contact" data-link style="color:var(--rose-deep);font-weight:700;text-decoration:underline">${t('Message us')}</a>`)}</p>
      </div>
      <div class="faq-wrap">
        ${state.faqs.map((f) => `
          <div class="faq-item">
            <button class="faq-q" aria-expanded="false"><span>${esc(t(f.question))}</span><span class="plus">+</span></button>
            <div class="faq-a"><div class="faq-a-inner">${esc(t(f.answer))}</div></div>
          </div>`).join('')}
      </div>
    </section>

    <section class="section cv">
      <div class="newsletter">
        <h2>${t('Get first look at new blooms')}</h2>
        <p>${t('Occasional emails about new colours, restocks, and gift-day reminders. No spam, ever.')}</p>
        <form class="nl-form" id="nlForm">
          <input type="email" placeholder="${t('you@example.com')}" required aria-label="${t('Email address')}">
          <button type="submit" class="btn btn-primary">${t('Subscribe')}</button>
        </form>
        <div class="nl-msg" id="nlMsg"></div>
      </div>
    </section>`;

  mountHeroSlider();
  wireFAQ();
  wireNewsletter();

  // One request feeds both the strip and the featured grid. Boot already
  // started it alongside the shop settings, so it is usually here by now.
  const pending = earlyProducts;
  earlyProducts = null;
  const { products: everything } = await (pending || api(HOME_PRODUCTS));
  mountGallery(everything);

  const featured = everything.filter((p) => p.featured);
  const list = (featured.length ? featured : everything).slice(0, 8);
  $('#featuredGrid').innerHTML = list.length
    ? `<div class="grid">${list.map(productCard).join('')}</div>`
    : `<div class="empty-state"><div class="e-ico">${icon('flower', { size: 42, stroke: 1.4 })}</div>
       <p>${t('No bouquets yet. Add your first one in the admin panel.')}</p></div>`;
}

/** Fetched at boot for the home page, in parallel with the shop settings. */
const HOME_PRODUCTS = '/api/products?limit=40&sort=newest';
let earlyProducts = null;

/* ------------------------------------------------------------------ */
/* Hero slideshow                                                      */
/* ------------------------------------------------------------------ */

/** Cleared when the home page is torn down, so no timer outlives its markup. */
let heroStop = null;

/**
 * Crossfade the hero photos on a timer the shop owner sets in the admin panel.
 *
 * Only one photo is ever "on"; the rest sit underneath at opacity 0, so the
 * transition costs nothing but a compositor pass and there is no layout shift.
 */
/**
 * Call `fn(+1)` on a left swipe and `fn(-1)` on a right swipe. A clearly
 * horizontal move only, so vertical page scrolling is left alone. A swipe
 * also cancels the click that follows it, so swiping a card photo does not
 * open the product.
 */
function onSwipe(el, fn) {
  let x0 = null, y0 = 0, swiped = false;
  el.addEventListener('touchstart', (e) => {
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; swiped = false;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swiped = true;
      fn(dx < 0 ? 1 : -1);
    }
  });
  el.addEventListener('click', (e) => {
    if (swiped) { e.preventDefault(); e.stopPropagation(); swiped = false; }
  }, true);
}

function mountHeroSlider() {
  const root = $('#heroSlider');
  if (!root) return;

  let slides = $$('.hero-slide', root);
  let dots = $$('[data-dot]', root);

  const seconds = Math.min(120, Math.max(2, Number(state.settings.hero_interval) || 10));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let index = 0;
  let timer = null;

  /*
   * A photo whose file is missing would leave an empty circle with a caption
   * floating in it. Drop that slide; with none left, show the drawn bouquet.
   */
  const drop = (fig) => {
    const i = slides.indexOf(fig);
    if (i < 0) return;
    slides.splice(i, 1)[0].remove();
    dots.splice(i, 1)[0]?.remove();
    if (!slides.length) {
      stop();
      root.outerHTML = `<svg viewBox="0 0 400 400" aria-hidden="true">${bouquetSVG(7, 'rose', 5, 400, 400)}</svg>`;
      return;
    }
    if (slides.length < 2) { stop(); root.querySelector('.hero-dots')?.remove(); }
    show(index >= i ? index - 1 : index);
  };
  for (const fig of slides) {
    const img = fig.querySelector('img');
    if (img.complete && img.naturalWidth === 0) queueMicrotask(() => drop(fig));
    else img.addEventListener('error', () => drop(fig), { once: true });
    // Find broken files now, not when their turn comes. Not on phones, where
    // the slideshow is hidden and its photos should not download at all.
    if (!window.matchMedia('(max-width: 720px)').matches) img.loading = 'eager';
  }

  const show = (next) => {
    if (!slides.length) return;
    index = (next + slides.length) % slides.length;
    slides.forEach((s, i) => {
      s.classList.toggle('on', i === index);
      s.setAttribute('aria-hidden', i === index ? 'false' : 'true');
    });
    dots.forEach((d, i) => {
      d.classList.toggle('on', i === index);
      d.setAttribute('aria-selected', String(i === index));
    });
  };

  const start = () => {
    if (reduced || slides.length < 2) return;
    stop();
    timer = setInterval(() => show(index + 1), seconds * 1000);
  };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };

  // Restart the clock after a manual change, so the reader gets a full interval
  // to look at the photo they just chose.
  const goto = (i) => { show(i); start(); };

  root.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dot]');
    if (d) goto(dots.indexOf(d));
  });

  // Mouse hover pauses; a finger "hovering" would stop it for good on phones.
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') stop(); });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') start(); });
  onSwipe(root, (dir) => goto(index + dir));
  root.addEventListener('focusin', stop);
  root.addEventListener('focusout', start);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goto(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goto(index - 1); }
  });

  // Pause while the tab is hidden — a background timer just burns battery.
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);

  start();
  heroStop = () => {
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/* ------------------------------------------------------------------ */
/* Home gallery — a slow, continuous photo strip                       */
/* ------------------------------------------------------------------ */

/** Stops the running animation frame when the home page is torn down. */
let galleryStop = null;

/**
 * Fill the strip and drift it sideways forever.
 *
 * The list is rendered twice so the scroll position can wrap without a visible
 * jump. It drifts by nudging `scrollLeft` rather than animating a transform,
 * which keeps the strip a genuinely scrollable element — swipe, trackpad and
 * drag all still work, and the drift simply steps aside while they do.
 */
function mountGallery(products) {
  const strip = $('#galleryStrip');
  if (!strip) return;



  const tile = (p, i) => `
    <button class="gtile" data-quick="${esc(p.slug)}" aria-label="${esc(p.name)}, ${money(p.price)}"
            ${i >= products.length ? 'tabindex="-1" aria-hidden="true"' : ''}>
      <span class="gtile-art">${productArt(p, 'tile')}</span>
      <span class="gtile-info">
        <span class="gtile-name">${esc(p.name)}</span>
        <span class="gtile-price">${money(p.price)}</span>
      </span>
      ${p.in_stock ? '' : `<span class="gtile-out">${t('Sold out')}</span>`}
    </button>`;

  // A showcase of one or two photos is just the grid below it repeated, so the
  // whole section waits until there is enough to actually show off.
  const section = strip.closest('.gallery-section');
  if (products.length < 3) {
    if (section) section.hidden = true;
    return;
  }
  if (section) section.hidden = false;

  // A few bouquets would leave most of the row empty and the strip standing
  // still. Repeat them until one pass is wider than the screen, so there is
  // always a full, gently drifting row. The pass is then rendered twice: the
  // second copy is the runway the first wraps into without a visible jump.
  const TILE = window.matchMedia('(max-width: 720px)').matches ? 202 : 250; // tile + gap
  const reps = Math.max(1, Math.ceil((strip.clientWidth + TILE) / (products.length * TILE)));
  const pass = Array.from({ length: reps }, () => products).flat();
  const loops = true;

  strip.innerHTML = [...pass, ...pass].map(tile).join('');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reduced;
  let raf = null;
  let last = 0;
  const SPEED = 22; // px per second: slow enough to read a label in passing

  const half = () => (loops ? strip.scrollWidth / 2 : 0);

  // The drift is tracked as a float here rather than read back from
  // `scrollLeft`: at this speed each frame moves well under a pixel, and the
  // browser rounds `scrollLeft`, so accumulating in the DOM loses every step
  // and the strip never moves.
  let pos = strip.scrollLeft;

  const step = (now) => {
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1; // a backgrounded tab must not lurch on return

    const h = half();
    if (h > 0) {
      // While paused the reader owns the scroll position, so follow it; that
      // keeps the wrap working for swipes, drags and the arrow buttons too.
      if (paused) pos = strip.scrollLeft;
      else pos += SPEED * dt;

      if (pos >= h) pos -= h;
      else if (pos < 0) pos += h;

      // Only write when it actually differs, so a smooth arrow scroll is not
      // cancelled by an assignment every frame.
      if (Math.abs(pos - strip.scrollLeft) > 0.5) strip.scrollLeft = pos;
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);

  // No point animating a strip nobody can see: stop the frame loop while it
  // is scrolled out of view, and pick up again when it returns.
  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !raf) { last = 0; raf = requestAnimationFrame(step); }
      else if (!entry.isIntersecting && raf) { cancelAnimationFrame(raf); raf = null; }
    });
    io.observe(strip);
  }

  const hold = () => { paused = true; };
  const release = () => {
    if (reduced) return;
    last = 0;              // drop the stale frame timestamp
    pos = strip.scrollLeft; // pick up wherever the reader left it
    paused = false;
  };
  strip.addEventListener('pointerenter', hold);
  strip.addEventListener('pointerleave', release);
  strip.addEventListener('focusin', hold);
  strip.addEventListener('focusout', release);
  strip.addEventListener('touchstart', hold, { passive: true });
  strip.addEventListener('touchend', () => setTimeout(release, 2500), { passive: true });

  /* --- drag to scrub --- */
  let dragging = false;
  let startX = 0;
  let startScroll = 0;
  let moved = 0;

  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return; // native touch scrolling is better
    dragging = true;
    moved = 0;
    startX = e.clientX;
    startScroll = strip.scrollLeft;
    strip.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    strip.scrollLeft = startScroll - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    strip.classList.remove('dragging');
    // A drag must not also register as a click on the tile underneath.
    if (moved > 6) strip.dataset.suppressClick = '1';
    setTimeout(() => { delete strip.dataset.suppressClick; }, 0);
  });

  const nudge = (dir) => {
    paused = true;
    strip.scrollBy({ left: dir * Math.min(520, strip.clientWidth * 0.8), behavior: 'smooth' });
    setTimeout(release, 2500);
  };
  const controls = $('.gallery-controls');
  if (controls) controls.hidden = !loops;
  $('#galleryPrev')?.addEventListener('click', () => nudge(-1));
  $('#galleryNext')?.addEventListener('click', () => nudge(1));

  galleryStop = () => { io?.disconnect(); if (raf) cancelAnimationFrame(raf); raf = null; };
}

/* ------------------------------------------------------------------ */
/* Quick buy                                                           */
/* ------------------------------------------------------------------ */

const closeQuickView = () => {
  $('#qvScrim').classList.remove('show');
  document.body.style.overflow = '';
};

async function openQuickView(slug) {
  const scrim = $('#qvScrim');
  const box = $('#qv');
  box.innerHTML = `<div class="qv-loading">${t('Loading…')}</div>`;
  scrim.classList.add('show');
  document.body.style.overflow = 'hidden';

  let p;
  try {
    p = (await api('/api/products/' + encodeURIComponent(slug))).product;
  } catch (err) {
    box.innerHTML = `<div class="qv-loading">${esc(err.message)}</div>`;
    return;
  }

  track('product_view', { product_id: p.id });
  let qty = 1;

  box.innerHTML = `
    <button class="qv-close" id="qvClose" aria-label="${t('Close')}">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>
    <div class="qv-media">${productArt(p, 'quick', false)}</div>
    <div class="qv-body">
      ${p.badge ? `<span class="eyebrow">${esc(t(p.badge))}</span>` : ''}
      <h3 id="qvName">${esc(p.name)}</h3>
      <div class="qv-meta">
        <span>${stars(p.rating)} ${Number(p.rating).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
        <span>${t('{n} sold', { n: p.sold })}</span>
        <span>${p.in_stock ? t('{n} in stock', { n: p.stock }) : t('Out of stock')}</span>
      </div>
      <div class="qv-price">
        <span class="price">${money(p.price)}</span>
        ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span>` : ''}
      </div>
      <p class="qv-desc">${esc(p.description)}</p>
      <div class="qv-actions">
        <div class="qty">
          <button id="qvMinus" aria-label="${t('Decrease quantity')}">−</button>
          <span id="qvQty">1</span>
          <button id="qvPlus" aria-label="${t('Increase quantity')}">+</button>
        </div>
        <button class="btn btn-outline" id="qvAdd" ${p.in_stock ? '' : 'disabled'}>${t('Add to basket')}</button>
        <button class="btn btn-primary" id="qvBuy" ${p.in_stock ? '' : 'disabled'}>
          ${p.in_stock ? t('Buy now') : t('Sold out')}</button>
      </div>
      <a href="/product/${esc(p.slug)}" data-link class="qv-more">${t('See full details →')}</a>
    </div>`;

  const setQ = (v) => { qty = Math.max(1, Math.min(p.stock || 1, v)); $('#qvQty').textContent = qty; };
  $('#qvMinus').onclick = () => setQ(qty - 1);
  $('#qvPlus').onclick = () => setQ(qty + 1);
  $('#qvClose').onclick = closeQuickView;

  $('#qvAdd').onclick = () => {
    addToCart(p, qty);
    closeQuickView();
    openCart();
  };
  $('#qvBuy').onclick = () => {
    addToCart(p, qty);
    closeQuickView();
    navigate('/checkout');
  };
}

/* ------------------------------------------------------------------ */
/* Page: shop                                                          */
/* ------------------------------------------------------------------ */

/* Card photo: one image, or a sliding strip when the product has several. */
function cardArt(p) {
  const imgs = p.images || [];
  if (imgs.length < 2) return productArt(p);
  return `<div class="cm-track" data-count="${imgs.length}">
      ${imgs.map((url, i) => photo(url, { alt: i ? '' : p.name })).join('')}
    </div>
    <div class="cm-dots" aria-hidden="true">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>`;
}

/* Hovering a card steps through its photos every 2 seconds; leaving resets it. */
const CARD_SLIDE_MS = 2000;
function cardSlide(media, i) {
  const track = media.querySelector('.cm-track');
  track.style.transform = `translateX(-${i * 100}%)`;
  media.querySelectorAll('.cm-dots i').forEach((d, n) => d.classList.toggle('on', n === i));
  media.dataset.slide = i;
}
const cardCount = (media) => Number(media.querySelector('.cm-track').dataset.count);
const cardStep = (media, dir) =>
  cardSlide(media, (Number(media.dataset.slide || 0) + dir + cardCount(media)) % cardCount(media));
function cardPlay(media, now = true) {
  clearInterval(media._slideTimer);
  if (now) cardStep(media, 1);
  media._slideTimer = setInterval(() => {
    if (!media.isConnected) return clearInterval(media._slideTimer);
    cardStep(media, 1);
  }, CARD_SLIDE_MS);
}
const cardStop = (media) => clearInterval(media._slideTimer);
const slidingMedia = (el) => {
  const media = el?.closest?.('.card-media');
  return media?.querySelector('.cm-track') ? media : null;
};

// Mouse: play while hovered, back to the cover on leave.
document.addEventListener('mouseover', (e) => {
  const media = slidingMedia(e.target);
  if (!media || media.contains(e.relatedTarget)) return;
  cardPlay(media);
});
document.addEventListener('mouseout', (e) => {
  const media = slidingMedia(e.target);
  if (!media || media.contains(e.relatedTarget)) return;
  cardStop(media);
  cardSlide(media, 0);
});

// Touch screens have no hover: swipe a card photo to change it, and cards
// that are mostly on screen play by themselves every 2 seconds.
let cardTouch = null;
document.addEventListener('touchstart', (e) => {
  const media = slidingMedia(e.target);
  cardTouch = media ? { media, x: e.touches[0].clientX, y: e.touches[0].clientY, swiped: false } : null;
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (!cardTouch) return;
  const dx = e.changedTouches[0].clientX - cardTouch.x;
  const dy = e.changedTouches[0].clientY - cardTouch.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    cardTouch.swiped = true;
    cardStep(cardTouch.media, dx < 0 ? 1 : -1);
    cardPlay(cardTouch.media, false); // full 2 s on the photo just chosen
  }
}, { passive: true });
document.addEventListener('click', (e) => {
  // A swipe must not also open the product page.
  if (cardTouch?.swiped && cardTouch.media.contains(e.target)) {
    e.preventDefault(); e.stopPropagation();
  }
  cardTouch = null;
}, true);

if (window.matchMedia('(hover: none)').matches && 'IntersectionObserver' in window &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (en.isIntersecting && en.intersectionRatio >= 0.6) cardPlay(en.target, false);
      else cardStop(en.target);
    }
  }, { threshold: [0, 0.6] });
  const watch = () => $$('.card-media').forEach((m) => {
    if (!m._watched && m.querySelector('.cm-track')) { m._watched = true; io.observe(m); }
  });
  new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
  watch();
}

function productCard(p) {
  const out = !p.in_stock;
  return `<article class="card">
    <a href="/product/${esc(p.slug)}" data-link class="card-media">
      ${out ? `<span class="badge stock-out">${t('Sold out')}</span>`
        : p.badge ? `<span class="badge">${esc(t(p.badge))}</span>` : ''}
      ${cardArt(p)}
      <button class="quick-add" data-add="${p.id}" data-slug="${esc(p.slug)}" ${out ? 'disabled' : ''}>
        ${out ? t('Out of stock') : t('+ Add to basket')}
      </button>
    </a>
    <div class="card-body">
      <a href="/product/${esc(p.slug)}" data-link class="name">${esc(p.name)}</a>
      <div class="meta-row">★ ${Number(p.rating).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · ${
        t('{n} sold', { n: p.sold })}${p.stock > 0 && p.stock <= 5 ? ` · ${t('only {n} left', { n: p.stock })}` : ''}</div>
      <div class="price-row">
        <span class="price">${money(p.price)}</span>
        ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span>` : ''}
      </div>
    </div>
  </article>`;
}

async function pageShop(params) {
  const category = params.get('category') || 'all';
  const sort = params.get('sort') || 'popular';
  const q = params.get('q') || '';

  $('#app').innerHTML = `
    <section class="section">
      <div class="crumbs"><a href="/" data-link>${t('Home')}</a> / ${t('Shop')}</div>
      <div class="section-head">
        <div>
          <h2>${category === 'all' ? t('Every bouquet') :
            esc(t(state.categories.find((c) => c.slug === category)?.name || 'Shop'))}</h2>
          <p>${t('Hand-twisted, made to order, and shipped in protective boxes.')}</p>
        </div>
      </div>

      <div class="chip-scroll" style="margin-bottom:20px">
        <a href="/shop" data-link class="chip ${category === 'all' ? 'active' : ''}">
          <span class="chip-ico" style="background:var(--cream-deep)">${icon('flower', { size: 16 })}</span>${t('All')}</a>
        ${state.categories.map((c) => `
          <a href="/shop?category=${encodeURIComponent(c.slug)}" data-link class="chip ${category === c.slug ? 'active' : ''}">
            <span class="chip-ico" style="background:${esc(c.color)}">${
              iconOrText(c.icon, { size: 16 })}</span>${esc(t(c.name))}</a>`).join('')}
      </div>

      <div class="filters">
        <div class="field">${icon('search', { size: 16 })}<input id="searchInput" placeholder="${t('Search bouquets…')}" value="${esc(q)}"></div>
        <div class="field">
          <select id="sortSelect">
            <option value="popular"${sort === 'popular' ? ' selected' : ''}>${t('Most popular')}</option>
            <option value="newest"${sort === 'newest' ? ' selected' : ''}>${t('Newest first')}</option>
            <option value="price_asc"${sort === 'price_asc' ? ' selected' : ''}>${t('Price: low to high')}</option>
            <option value="price_desc"${sort === 'price_desc' ? ' selected' : ''}>${t('Price: high to low')}</option>
            <option value="name"${sort === 'name' ? ' selected' : ''}>${t('Name A–Z')}</option>
          </select>
        </div>
        <span class="result-count" id="resultCount"></span>
      </div>

      <div id="shopGrid">${skeletonGrid(8)}</div>
    </section>`;

  const query = new URLSearchParams({ category, sort, limit: '60' });
  if (q) query.set('q', q);
  const { products, total } = await api('/api/products?' + query);

  $('#resultCount').textContent = t(total === 1 ? '{n} bouquet' : '{n} bouquets', { n: total });
  $('#shopGrid').innerHTML = products.length
    ? `<div class="grid">${products.map(productCard).join('')}</div>`
    : `<div class="empty-state"><div class="e-ico">${icon('emptySearch', { size: 42, stroke: 1.4 })}</div><p>${t('Nothing matches that yet.')}</p>
       <p style="margin-top:14px"><a href="/shop" data-link class="btn btn-outline btn-sm">${t('Clear filters')}</a></p></div>`;

  const applyFilters = () => {
    const next = new URLSearchParams();
    if (category !== 'all') next.set('category', category);
    const term = $('#searchInput').value.trim();
    if (term) { next.set('q', term); track('search', { path: '/shop' }); }
    const s = $('#sortSelect').value;
    if (s !== 'popular') next.set('sort', s);
    navigate('/shop' + (next.toString() ? '?' + next : ''));
  };

  let debounce;
  $('#searchInput').addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(applyFilters, 420);
  });
  $('#sortSelect').addEventListener('change', applyFilters);
}

/* ------------------------------------------------------------------ */
/* Page: product                                                       */
/* ------------------------------------------------------------------ */

// Badge and trust lines are free text from Settings; pick an icon by keyword.
const badgeIcon = (s) => /ship|deliver|post/i.test(s) ? 'products'
  : /pet|love|gift|heart/i.test(s) ? 'heart' : 'leaf';
const trustIcon = (s) => s === '{shipping}' || /ship|deliver|post/i.test(s) ? 'truck'
  : /return|refund|exchange/i.test(s) ? 'returns' : 'handmade';

/** The "{shipping}" placeholder, worked out from the shipping settings. */
function shippingOffer() {
  const s = state.settings;
  if (!(s.shipping_flat > 0)) return t('Free shipping');
  if (s.free_shipping_over > 0) return t('Free shipping over {amount}', { amount: money(s.free_shipping_over) });
  return t('Carefully packed');
}

async function pageProduct(slug) {
  $('#app').innerHTML = `<section class="section">${skeletonGrid(2)}</section>`;

  let data;
  try { data = await api('/api/products/' + encodeURIComponent(slug)); }
  catch { return pageNotFound(); }

  const p = data.product;
  track('product_view', { product_id: p.id });
  document.title = `${p.name} | ${state.settings.shop_name}`;
  const badges = state.settings.product_badges || [];
  const trust = state.settings.product_trust || [];

  $('#app').innerHTML = `
    <section class="section">
      <div class="crumbs">
        <a href="/" data-link>${t('Home')}</a> / <a href="/shop" data-link>${t('Shop')}</a>
        ${p.category ? ` / <a href="/shop?category=${esc(p.category_slug)}" data-link>${esc(t(p.category))}</a>` : ''}
      </div>

      <div class="pdp">
        <div class="pdp-gallery">
          <div class="pdp-media" id="pdpMain">${productArt(p, 'page', false)}</div>
          ${(p.images || []).length > 1 ? `<div class="pdp-thumbs" id="pdpThumbs">
            ${p.images.map((url, i) => `<button type="button" class="pdp-thumb ${i === 0 ? 'on' : ''}"
                data-src="${esc(url)}" aria-label="${t('Show photo {i} of {n}', { i: i + 1, n: p.images.length })}">
                ${photo(url, { slot: 'thumb' })}</button>`).join('')}
          </div>` : ''}
        </div>
        <div>
          ${p.badge ? `<span class="eyebrow">${esc(t(p.badge))}</span>` : ''}
          <h1>${esc(p.name)}</h1>
          <div class="pdp-meta">
            <span>${stars(p.rating)} ${Number(p.rating).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (${p.review_count})</span>
            <span>${t('{n} sold', { n: p.sold })}</span>
            <span>${p.in_stock ? t('{n} in stock', { n: p.stock }) : t('Out of stock')}</span>
          </div>
          <div class="pdp-price">
            <span class="price">${money(p.price)}</span>
            ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span>` : ''}
            ${p.old_price ? `<span class="pill" style="background:var(--rose-light)">${t('Save {amount}', { amount: money(p.old_price - p.price) })}</span>` : ''}
          </div>
          <p class="desc">${esc(p.description)}</p>

          ${badges.length ? `<div class="pill-row">
            ${badges.map((b) => `<span class="pill">${icon(badgeIcon(b), { size: 15 })} ${esc(t(b))}</span>`).join('')}
          </div>` : ''}

          <div class="btn-row" style="align-items:center">
            <div class="qty">
              <button id="qtyMinus" aria-label="${t('Decrease quantity')}">−</button>
              <span id="qtyVal">1</span>
              <button id="qtyPlus" aria-label="${t('Increase quantity')}">+</button>
            </div>
            <button class="btn btn-primary" id="addBtn" ${p.in_stock ? '' : 'disabled'}>
              ${p.in_stock ? t('Add to basket') : t('Sold out')}
            </button>
          </div>

          ${trust.length ? `<div class="trust-row">
            ${trust.map((line) => `<div class="trust"><div class="t-ico">${icon(trustIcon(line), { size: 20 })}</div>
              <div class="t-txt">${line === '{shipping}' ? shippingOffer() : esc(t(line))}</div></div>`).join('')}
          </div>` : ''}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2>${t('Reviews')}</h2><p>${
        t(p.review_count === 1 ? '{n} verified review.' : '{n} verified reviews.', { n: p.review_count })}</p></div></div>
      <div class="testi-grid">
        ${data.reviews.map((r) => `
          <div class="testi-card">
            <div class="stars">${stars(r.rating)}</div>
            <p>"${esc(r.body)}"</p>
            <div class="testi-who">
              <div class="avatar" style="background:var(--rose)">${esc(r.name.slice(0, 2))}</div>
              <div><div class="name">${esc(r.name)}</div><div class="loc">${esc(r.location || '')}</div></div>
            </div>
          </div>`).join('') || `<p class="muted">${t('No reviews yet. Be the first to write one.')}</p>`}
      </div>

      <div class="panel" style="max-width:640px;margin-top:28px">
        <h3>${t('Write a review')}</h3>
        <form id="reviewForm" class="form-grid">
          <div class="form-row"><label for="rvName">${t('Your name')}</label><input id="rvName" required maxlength="80"></div>
          <div class="form-row"><label for="rvLoc">${t('Where from')}</label><input id="rvLoc" placeholder="Aarhus, DK" maxlength="80"></div>
          <div class="form-row"><label for="rvRating">${t('Rating')}</label>
            <select id="rvRating">
              <option value="5">★★★★★ ${t('Loved it')}</option><option value="4">★★★★☆ ${t('Really good')}</option>
              <option value="3">★★★☆☆ ${t('Fine')}</option><option value="2">★★☆☆☆ ${t('Not for me')}</option>
              <option value="1">★☆☆☆☆ ${t('Disappointed')}</option>
            </select></div>
          <div class="form-row"><label for="rvEmail">${t('Email (kept private)')}</label><input id="rvEmail" type="email"></div>
          <div class="form-row full"><label for="rvBody">${t('Your review')}</label><textarea id="rvBody" required maxlength="1200"></textarea></div>
          <div class="form-row full"><button class="btn btn-primary" type="submit">${t('Submit review')}</button></div>
        </form>
      </div>
    </section>

    ${data.related.length ? `<section class="section cv">
      <div class="section-head"><div><h2>${t('You might also like')}</h2></div></div>
      <div class="grid">${data.related.map(productCard).join('')}</div>
    </section>` : ''}`;

  let qty = 1;
  const setQ = (v) => { qty = Math.max(1, Math.min(p.stock || 1, v)); $('#qtyVal').textContent = qty; };
  $('#pdpThumbs')?.addEventListener('click', (e) => {
    const thumb = e.target.closest('.pdp-thumb');
    if (!thumb) return;
    $('#pdpMain').innerHTML = photo(thumb.dataset.src, { alt: p.name, slot: 'page', lazy: false });
    $$('.pdp-thumb').forEach((b) => b.classList.toggle('on', b === thumb));
  });

  $('#qtyMinus').onclick = () => setQ(qty - 1);
  $('#qtyPlus').onclick = () => setQ(qty + 1);
  $('#addBtn').onclick = () => { addToCart(p, qty); openCart(); };

  $('#reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          product_id: p.id, name: $('#rvName').value, location: $('#rvLoc').value,
          email: $('#rvEmail').value, rating: $('#rvRating').value, body: $('#rvBody').value
        })
      });
      toast(r.message);
      e.target.reset();
    } catch (err) { toast(err.message, 'error'); }
  });
}

/* ------------------------------------------------------------------ */
/* Page: checkout                                                      */
/* ------------------------------------------------------------------ */

const PAYMENT_LABELS = {
  stripe: ['Card payment', 'Pay securely by card through Stripe'],
  cod: ['Cash on delivery', 'Pay the courier when your bouquet arrives'],
  bank: ['Bank transfer', 'We email you the account details right away'],
  card: ['Card on delivery', 'Card machine brought to your door']
};

/**
 * Under the fixed "Denmark" country: shoppers abroad are pointed to WhatsApp,
 * since shipping out of Denmark costs more than the shop's flat fee covers.
 * The number comes from the shop's phone setting.
 */
function shipAbroadNote() {
  const digits = String(state.settings.phone || '').replace(/\D/g, '');
  // A plain chat bubble; the WhatsApp name sits on the button itself.
  const chat = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>`;
  return `
    <div class="sa-ico">${icon('truck', { size: 20 })}</div>
    <div class="sa-body">
      <div class="sa-title">${t('We deliver within Denmark only')}</div>
      <p>${t('Buying from another country? Message us and we will arrange delivery with you.')}</p>
      ${digits.length >= 8 ? `<a class="sa-btn" href="https://wa.me/${digits}" target="_blank" rel="noopener">
        ${chat}<span>${t('Message us on WhatsApp')}</span></a>` : ''}
    </div>`;
}

/** The "Your order" box: items, subtotal, discount, shipping and total. */
function orderSummary(p, title = 'Your order') {
  return `
    <div class="panel order-summary">
      <h3>${esc(t(title))}</h3>
      ${(p.lines || []).map((l) => `
        <div class="cart-item">
          <div class="thumb">${productArt(l, 'thumb')}</div>
          <div class="ci-body">
            <div class="ci-name">${esc(l.name)}</div>
            <div class="ci-price">${l.qty} × ${money(l.unit_price)}</div>
          </div>
          <div style="font-weight:800;white-space:nowrap">${money(l.line_total)}</div>
        </div>`).join('')}
      <div style="margin-top:18px">
        ${totalsRows(p)}
        <div class="line-row total"><span>${t('Total')}</span><span>${money(p.total)}</span></div>
      </div>
    </div>`;
}

async function pageCheckout() {
  if (!state.cart.length) {
    $('#app').innerHTML = `<section class="section"><div class="empty-state">
      <div class="e-ico">${icon('basket', { size: 42, stroke: 1.4 })}</div><p>${t('Your basket is empty.')}</p>
      <p style="margin-top:14px"><a href="/shop" data-link class="btn btn-primary btn-sm">${t('Browse bouquets')}</a></p>
    </div></section>`;
    return;
  }

  track('begin_checkout');
  const p = (await priceCart()) || {};
  const methods = state.settings.payment_methods || ['stripe'];

  $('#app').innerHTML = `
    <section class="section">
      <div class="crumbs"><a href="/" data-link>${t('Home')}</a> / ${t('Checkout')}</div>
      <div class="section-head"><div><h2>${t('Checkout')}</h2><p>${t('We hand-make every order, so expect 2–4 days before it ships.')}</p></div></div>

      <div style="display:grid;gap:30px;align-items:start" class="checkout-grid">
        <form class="panel" id="checkoutForm">
          <h3>${t('Delivery details')}</h3>
          <div class="form-grid">
            <div class="form-row"><label for="coName">${t('Full name *')}</label><input id="coName" required maxlength="120" autocomplete="name"></div>
            <div class="form-row"><label for="coEmail">${t('Email *')}</label><input id="coEmail" type="email" required maxlength="160" autocomplete="email"></div>
            <div class="form-row full"><label for="coPhone">${t('Phone')}</label><input id="coPhone" maxlength="40" autocomplete="tel" inputmode="tel"></div>
            <div class="form-row full"><label for="coAddress">${t('Street address *')}</label><input id="coAddress" required maxlength="300" autocomplete="street-address"></div>
            <div class="form-row"><label for="coPost">${t('Postcode *')}</label><input id="coPost" required maxlength="4"
              inputmode="numeric" pattern="[0-9]{4}" placeholder="8000" title="${t('A Danish postcode has 4 digits.')}" autocomplete="postal-code"></div>
            <div class="form-row"><label for="coCity">${t('City *')}</label><input id="coCity" required maxlength="80" autocomplete="address-level2"></div>
            <div class="form-row full"><label for="coCountry">${t('Country')}</label>
              <!-- Delivery is inside Denmark only; abroad is arranged over WhatsApp. -->
              <select id="coCountry" disabled><option value="DK" selected>${t('Denmark')}</option></select>
              <div class="ship-abroad">${shipAbroadNote()}</div></div>
            <div class="form-row full"><label for="coNote">${t('Gift note or delivery instructions')}</label>
              <textarea id="coNote" maxlength="500" placeholder="${t('Anything we should know?')}"></textarea></div>
          </div>

          <h3 style="margin-top:28px">${t('How would you like to pay?')}</h3>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${methods.map((m, i) => `
              <label class="choice ${i === 0 ? 'selected' : ''}">
                <input type="radio" name="pay" value="${esc(m)}" ${i === 0 ? 'checked' : ''}>
                <span>
                  <span class="c-title">${esc(t(PAYMENT_LABELS[m]?.[0] || m))}</span><br>
                  <span class="c-sub">${esc(t(PAYMENT_LABELS[m]?.[1] || ''))}</span>
                </span>
              </label>`).join('')}
          </div>

          <div class="form-err" id="coError" style="margin-top:16px"></div>
          ${methods.includes('stripe') && !state.settings.stripe_ready
            ? `<p class="form-err" style="margin-top:16px">${t('Card payments are being set up. Checkout opens very soon.')}</p>` : ''}
          <button class="btn btn-primary btn-block" type="submit" id="placeBtn" style="margin-top:18px"
            ${methods.includes('stripe') && !state.settings.stripe_ready ? 'disabled' : ''}>
            ${methods.includes('stripe') ? t('Continue to payment') : t('Place order')} · ${money(p.total)}
          </button>
          ${chargeNote(p.total)}
          <p class="muted" style="font-size:12.5px;text-align:center;margin-top:12px">
            ${t('No card details are stored on this site.')}</p>
        </form>

        ${orderSummary(p)}
      </div>
    </section>`;

  $$('.choice').forEach((c) => c.addEventListener('click', () => {
    $$('.choice').forEach((x) => x.classList.remove('selected'));
    c.classList.add('selected');
  }));

  $('#checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#placeBtn');
    btn.disabled = true;
    btn.textContent = t('Placing your order…');
    $('#coError').textContent = '';

    try {
      const result = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          name: $('#coName').value, email: $('#coEmail').value, phone: $('#coPhone').value,
          address: $('#coAddress').value, city: $('#coCity').value, postcode: $('#coPost').value,
          country: 'Denmark', note: $('#coNote').value,
          payment_method: $('input[name=pay]:checked')?.value,
          coupon: state.coupon,
          items: state.cart.map((i) => ({ id: i.id, qty: i.qty }))
        })
      });
      sessionStorage.setItem('fb_last_order', JSON.stringify(result));
      if (result.checkout_url) {
        // Card payment: the basket is kept until Stripe confirms, so a shopper
        // who backs out of the payment page still has it.
        btn.textContent = t('Opening secure payment…');
        location.href = result.checkout_url;
        return;
      }
      state.cart = [];
      state.coupon = '';
      saveCart();
      navigate('/order/' + result.order_no);
    } catch (err) {
      $('#coError').textContent = err.message;
      btn.disabled = false;
      btn.textContent = `${methods.includes('stripe') ? t('Continue to payment') : t('Place order')} · ${money(p.total)}`;
    }
  });
}

async function pageOrderConfirmed(orderNo, params = new URLSearchParams()) {
  let info = {};
  try { info = JSON.parse(sessionStorage.getItem('fb_last_order')) || {}; } catch { /* ignore */ }

  // Back from Stripe without paying: release the order and return to checkout.
  if (params.get('cancelled')) {
    try {
      await api('/api/orders/cancel-payment', {
        method: 'POST', body: JSON.stringify({ order_no: orderNo, email: info.email || '' })
      });
    } catch { /* the order expires on its own anyway */ }
    sessionStorage.removeItem('fb_last_order');
    toast(t('Payment cancelled. Your basket is still here.'));
    navigate('/checkout', true);
    return;
  }

  // Back from Stripe after paying: confirm with the server before saying thanks.
  const sessionId = params.get('session_id');
  if (sessionId) {
    $('#app').innerHTML = `<section class="section"><div class="empty-state">
      <p>${t('Confirming your payment…')}</p></div></section>`;
    let paid = false;
    for (let attempt = 0; attempt < 4 && !paid; attempt++) {
      try {
        paid = (await api('/api/orders/confirm-payment', {
          method: 'POST', body: JSON.stringify({ order_no: orderNo, session_id: sessionId })
        })).paid;
      } catch { /* retry below */ }
      if (!paid) await new Promise((r) => setTimeout(r, 1500));
    }
    if (!paid) {
      $('#app').innerHTML = `<section class="section" style="max-width:680px"><div class="empty-state">
        <h2>${t("We're still waiting for the payment")}</h2>
        <p class="muted" style="margin-top:10px">${t('If your card was charged, your order {no} is safe. It will update in a minute. You can check it any time on the Track Order page.', { no: esc(orderNo) })}</p>
        <p style="margin-top:14px"><a href="/track" data-link class="btn btn-primary btn-sm">${t('Track order')}</a></p>
      </div></section>`;
      return;
    }
    state.cart = [];
    state.coupon = '';
    saveCart();
    history.replaceState({}, '', '/order/' + encodeURIComponent(orderNo));
  }

  $('#app').innerHTML = `
    <section class="section" style="max-width:680px">
      <div class="success-hero">
        <div class="tick">${icon('check', { size: 38, stroke: 2.6 })}</div>
        <h1 style="font-size:34px">${t('Thank you! Your bouquet is on its way')}</h1>
        <p class="muted" style="margin-top:12px">
          ${t("We've sent a confirmation to {email}. Keep this number safe:", { email: esc(info.email || t('your email')) })}</p>
        <div class="order-no-box">${esc(orderNo)}</div>
        ${info.total ? `<p class="muted">${t('Total {amount}', { amount: money(info.total) })} · ${
          esc(t(PAYMENT_LABELS[info.payment_method]?.[0] || info.payment_method || ''))}</p>` : ''}
      </div>
      ${info.order_no === orderNo && info.lines?.length
        ? `<div style="margin-top:30px">${orderSummary(info, 'What you ordered')}</div>` : ''}
      <div class="panel" style="margin-top:30px">
        <h3>${t('What happens next')}</h3>
        <div class="timeline">
          <div class="tl-item"><div class="tl-dot"></div><div>
            <div class="tl-title">${t('Order received')}</div>
            <div class="tl-meta">${t("We've got it. Nothing for you to do.")}</div></div></div>
          <div class="tl-item"><div class="tl-dot" style="background:var(--cream-deep);box-shadow:none"></div><div>
            <div class="tl-title">${t('Hand-twisted')}</div>
            <div class="tl-meta">${t('Your bouquet is made to order, usually in 2–4 days.')}</div></div></div>
          <div class="tl-item"><div class="tl-dot" style="background:var(--cream-deep);box-shadow:none"></div><div>
            <div class="tl-title">${t('On its way')}</div>
            <div class="tl-meta">${t("You'll get a note the moment it ships.")}</div></div></div>
        </div>
        <div class="btn-row" style="margin-top:24px">
          <a href="/track?order_no=${encodeURIComponent(orderNo)}" data-link class="btn btn-primary">${t('Track this order')}</a>
          <a href="/shop" data-link class="btn btn-outline">${t('Keep shopping')}</a>
        </div>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Page: track order                                                   */
/* ------------------------------------------------------------------ */

const STEPS = ['pending', 'confirmed', 'packing', 'shipped', 'delivered'];

function pageTrack(params) {
  const prefill = params.get('order_no') || '';

  $('#app').innerHTML = `
    <section class="section" style="max-width:720px">
      <div class="crumbs"><a href="/" data-link>${t('Home')}</a> / ${t('Track order')}</div>
      <div class="section-head"><div><h2>${t('Where is my bouquet?')}</h2>
        <p>${t('Enter the order number from your confirmation, plus the email you used.')}</p></div></div>
      <form class="panel" id="trackForm">
        <div class="form-grid">
          <div class="form-row"><label for="tkNo">${t('Order number')}</label>
            <input id="tkNo" placeholder="FB-10021" required value="${esc(prefill)}"></div>
          <div class="form-row"><label for="tkEmail">${t('Email')}</label>
            <input id="tkEmail" type="email" placeholder="${t('you@example.com')}" required autocomplete="email"></div>
        </div>
        <div class="form-err" id="tkError" style="margin-top:12px"></div>
        <button class="btn btn-primary" type="submit" style="margin-top:16px">${t('Find my order')}</button>
      </form>
      <div id="trackResult"></div>
    </section>`;

  $('#trackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#tkError').textContent = '';
    $('#trackResult').innerHTML = '';
    try {
      const d = await api(`/api/track-order?order_no=${encodeURIComponent($('#tkNo').value)}&email=${encodeURIComponent($('#tkEmail').value)}`);
      const o = d.order;
      const reached = STEPS.indexOf(o.status);

      $('#trackResult').innerHTML = `
        <div class="panel" style="margin-top:24px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
            <div><h3 style="margin:0">${esc(o.order_no)}</h3>
              <div class="muted" style="font-size:13.5px;margin-top:4px">
                ${t('Placed {date}', { date: new Date(o.created_at).toLocaleDateString(locale()) })}</div></div>
            <span class="status-tag st-${esc(o.status)}">${esc(t(o.status))}</span>
          </div>

          <div class="timeline" style="margin-top:24px">
            ${['cancelled', 'refunded'].includes(o.status)
              ? `<div class="tl-item"><div class="tl-dot" style="background:#96393C"></div><div>
                   <div class="tl-title">${esc(t(o.status))}</div>
                   <div class="tl-meta">${t('Get in touch if this looks wrong.')}</div></div></div>`
              : STEPS.map((s, i) => {
                const ev = d.timeline.find((e) => e.status === s);
                return `
                <div class="tl-item">
                  <div class="tl-dot" style="${i > reached ? 'background:var(--cream-deep);box-shadow:none' : ''}"></div>
                  <div><div class="tl-title">${esc(t(s))}</div>
                    <div class="tl-meta">${esc(ev?.created_at
                      ? new Date(ev.created_at).toLocaleString(locale())
                      : i > reached ? t('Not yet') : '')}</div></div>
                </div>`;
              }).join('')}
          </div>

          <div style="margin-top:24px;border-top:1px solid var(--line);padding-top:20px">
            ${d.items.map((i) => `<div class="line-row"><span>${i.qty} × ${esc(i.name)}</span><span>${money(i.line_total)}</span></div>`).join('')}
            <div class="line-row"><span>${t('Shipping')}</span><span>${o.shipping === 0 ? t('Free') : money(o.shipping)}</span></div>
            ${o.discount > 0 ? `<div class="line-row"><span>${t('Discount')}</span><span>−${money(o.discount)}</span></div>` : ''}
            <div class="line-row total"><span>${t('Total')}</span><span>${money(o.total)}</span></div>
            <div class="muted" style="font-size:13px">${t('Payment: {method}', {
              method: esc(t(PAYMENT_LABELS[o.payment_method]?.[0] || o.payment_method)) })} ·
              <span class="status-tag st-${esc(o.payment_status)}">${esc(t(o.payment_status))}</span></div>
          </div>

          <div style="margin-top:20px;font-size:14px;line-height:1.7" class="muted">
            <strong style="color:var(--mocha)">${t('Shipping to')}</strong><br>
            ${esc(o.ship_name)}<br>${esc(o.ship_address)}<br>
            ${esc(o.ship_postcode)} ${esc(o.ship_city)} ${esc(o.ship_country)}
          </div>
        </div>`;
    } catch (err) {
      $('#tkError').textContent = err.message;
    }
  });

  if (prefill) $('#tkEmail').focus();
}

/* ------------------------------------------------------------------ */
/* Page: contact                                                       */
/* ------------------------------------------------------------------ */

function pageContact() {
  const s = state.settings;
  $('#app').innerHTML = `
    <section class="section" style="max-width:900px">
      <div class="crumbs"><a href="/" data-link>${t('Home')}</a> / ${t('Contact')}</div>
      <div class="section-head"><div><h2>${t('Say hello')}</h2>
        <p>${t('Custom colours, bulk orders, or a question about an order? We read everything.')}</p></div></div>

      <div style="display:grid;gap:26px;align-items:start" class="checkout-grid">
        <form class="panel" id="contactForm">
          <div class="form-grid">
            <div class="form-row"><label for="cName">${t('Your name *')}</label><input id="cName" required maxlength="120" autocomplete="name"></div>
            <div class="form-row"><label for="cEmail">${t('Email *')}</label><input id="cEmail" type="email" required maxlength="160" autocomplete="email"></div>
            <div class="form-row full"><label for="cSubject">${t('Subject')}</label><input id="cSubject" maxlength="160"></div>
            <div class="form-row full"><label for="cBody">${t('Message *')}</label><textarea id="cBody" required maxlength="2000"></textarea></div>
          </div>
          <div class="form-err" id="cError" style="margin-top:12px"></div>
          <button class="btn btn-primary" type="submit" style="margin-top:16px">${t('Send message')}</button>
        </form>

        <div class="panel">
          <h3>${t('Other ways')}</h3>
          <div class="contact-line">${icon('mail', { size: 16 })} ${esc(s.email)}</div>
          <div class="contact-line">${icon('phone', { size: 16 })} ${esc(s.phone)}</div>
          <div class="contact-line">${icon('pin', { size: 16 })} ${esc(s.address)}</div>
          <div class="contact-line">${icon('clock', { size: 16 })} ${esc(s.hours)}</div>
          <p class="muted" style="font-size:14px;line-height:1.7;margin-top:18px">
            ${t('We answer messages within one working day. For order questions, include your order number so we can look it up straight away.')}</p>
        </div>
      </div>
    </section>`;

  $('#contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#cError').textContent = '';
    try {
      const r = await api('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: $('#cName').value, email: $('#cEmail').value,
          subject: $('#cSubject').value, message: $('#cBody').value
        })
      });
      toast(r.message);
      e.target.reset();
    } catch (err) { $('#cError').textContent = err.message; }
  });
}

function pageNotFound() {
  $('#app').innerHTML = `<section class="section"><div class="empty-state">
    <div class="e-ico">${icon('flower', { size: 42, stroke: 1.4 })}</div><h2>${t("We couldn't find that page")}</h2>
    <p style="margin-top:14px"><a href="/" data-link class="btn btn-primary btn-sm">${t('Back to the shop')}</a></p>
  </div></section>`;
}

/* ------------------------------------------------------------------ */
/* Shared wiring                                                       */
/* ------------------------------------------------------------------ */

function wireFAQ() {
  $$('.faq-item').forEach((item) => {
    const btn = $('.faq-q', item);
    const ans = $('.faq-a', item);
    btn.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      $$('.faq-item.open').forEach((o) => {
        o.classList.remove('open');
        $('.faq-a', o).style.maxHeight = null;
        $('.faq-q', o).setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('open');
        ans.style.maxHeight = ans.scrollHeight + 'px';
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
}

function wireNewsletter() {
  const form = $('#nlForm');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email: form.querySelector('input').value })
      });
      $('#nlMsg').textContent = r.message;
      form.reset();
    } catch (err) { $('#nlMsg').textContent = err.message; }
  });
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

function navigate(url, replace = false) {
  history[replace ? 'replaceState' : 'pushState']({}, '', url);
  render();
}

async function render() {
  const path = location.pathname;
  const params = new URLSearchParams(location.search);
  closeCart();
  closeQuickView();
  // The gallery's animation frame and the hero timer belong to the page that
  // created them.
  if (galleryStop) { galleryStop(); galleryStop = null; }
  if (heroStop) { heroStop(); heroStop = null; }
  $('#navLinks').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'instant' });

  $$('#navLinks a[data-route]').forEach((a) =>
    a.classList.toggle('active', a.dataset.route === path));

  document.title = `${state.settings.shop_name} | ${t(state.settings.tagline)}`;
  track('pageview');

  try {
    if (path === '/') await pageHome();
    else if (path === '/shop') await pageShop(params);
    else if (path.startsWith('/product/')) await pageProduct(path.slice(9));
    else if (path === '/checkout') await pageCheckout();
    else if (path.startsWith('/order/')) await pageOrderConfirmed(decodeURIComponent(path.slice(7)), params);
    else if (path === '/track') pageTrack(params);
    else if (path === '/contact') pageContact();
    else pageNotFound();
  } catch (err) {
    console.error(err);
    $('#app').innerHTML = `<section class="section"><div class="empty-state">
      <div class="e-ico">${icon('offline', { size: 42, stroke: 1.4 })}</div><h2>${t('Something went wrong')}</h2>
      <p class="muted" style="margin-top:8px">${esc(err.message)}</p>
      <p style="margin-top:14px"><button class="btn btn-outline btn-sm" onclick="location.reload()">${t('Try again')}</button></p>
    </div></section>`;
  }

  if (location.hash) {
    const target = document.querySelector(location.hash);
    if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
  }
}

/* ------------------------------------------------------------------ */
/* Chrome (header/footer) + global listeners                           */
/* ------------------------------------------------------------------ */

function paintCurrencyPicker() {
  const sel = $('#currencySel');
  if (!sel) return;
  const codes = [...new Set([fx.base, fx.code, 'DKK', 'EUR', 'USD', 'GBP', 'INR', 'NPR',
    ...Object.values(COUNTRY_CURRENCY)])]
    .filter((c) => c === fx.base || (fx.rates && fx.rates[c] > 0));
  sel.hidden = codes.length < 2;
  sel.innerHTML = codes.map((c) =>
    `<option value="${c}"${c === fx.code ? ' selected' : ''}>${c}</option>`).join('');
  sel.onchange = async () => {
    setCurrency(sel.value, true);
    await render();
    refreshCart();
  };
}

/**
 * The header and footer live in index.html. Elements carry their English text
 * in data-i18n (and labels in data-i18n-aria), so switching language can
 * always translate from the original rather than from the previous language.
 */
function translateStatic() {
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
}

function paintLanguagePicker() {
  for (const sel of $$('.lang-sel')) {
    // The header has room for "DA"; the phone menu spells the language out.
    const short = sel.classList.contains('lang-sel-bar');
    sel.innerHTML = Object.entries(LANGS).map(([code, name]) =>
      `<option value="${code}"${code === lang ? ' selected' : ''}>${short ? code.toUpperCase() : name}</option>`).join('');
    sel.onchange = async () => {
      setLang(sel.value);
      paintChrome();
      await render();
      refreshCart();
    };
  }
}

function paintChrome() {
  const s = state.settings;
  translateStatic();
  paintLanguagePicker();
  $('#announce').textContent = t(s.announcement || '');
  $('#announce').hidden = !s.announcement;
  $('#brandName').textContent = s.shop_name;
  paintCurrencyPicker();
  // Uploaded logo from Settings; the bundled placeholder otherwise.
  const logoImg = $('.logo-mark img');
  if (logoImg) {
    const url = s.logo_url || '/img/logo.svg';
    // The mark shows at about 40px, so ask for a small copy, not the upload.
    if (canOptimise(url)) {
      logoImg.dataset.orig = url;
      logoImg.src = resized(url, 96);
    } else logoImg.src = url;
  }
  $('#footBrand').textContent = s.shop_name;
  $('#footAbout').textContent = t(s.about);
  $('#footEmail').innerHTML = icon('mail', { size: 15 }) + ' ' + esc(s.email);
  $('#footAddr').innerHTML = icon('pin', { size: 15 }) + ' ' + esc(s.address);
  $('#footHours').innerHTML = icon('clock', { size: 15 }) + ' ' + esc(s.hours);
  $('#footCopy').textContent = t('© {year} {shop}. All bouquets handmade to order.',
    { year: new Date().getFullYear(), shop: s.shop_name }) + (s.cvr ? ` CVR-nr: ${s.cvr}` : '');

  const socials = ['instagram', 'facebook', 'tiktok', 'pinterest'];
  const configured = socials.filter((k) => s[k] && s[k] !== '#');
  $('#socialRow').innerHTML = (configured.length ? configured : socials)
    .map((k) => `<a href="${configured.length ? esc(s[k]) : '#'}"
      ${configured.length ? 'target="_blank" rel="noopener"' : ''}
      aria-label="${k}">${icon(k, { size: 17 })}</a>`).join('');
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#qvScrim') && !e.target.closest('#qv')) { closeQuickView(); return; }

  const tile = e.target.closest('[data-quick]');
  if (tile) {
    // A drag across the strip must not count as a tap on a tile.
    if ($('#galleryStrip')?.dataset.suppressClick) return;
    e.preventDefault();
    openQuickView(tile.dataset.quick);
    return;
  }

  // Quick-add sits inside the product link, so it has to be matched first —
  // otherwise the card's anchor swallows the click and navigates instead.
  const add = e.target.closest('[data-add]');
  if (add) {
    e.preventDefault();
    if (add.disabled) return;
    add.disabled = true;
    api('/api/products/' + encodeURIComponent(add.dataset.slug))
      .then((d) => addToCart(d.product, 1))
      .catch((err) => toast(err.message, 'error'))
      .finally(() => { add.disabled = false; });
    return;
  }

  const link = e.target.closest('a[data-link]');
  if (link && link.origin === location.origin) {
    e.preventDefault();
    navigate(link.getAttribute('href'));
    return;
  }

  const qtyBtn = e.target.closest('[data-qty]');
  if (qtyBtn) {
    const line = state.cart.find((i) => i.id === Number(qtyBtn.dataset.qty));
    if (line) setQty(line.id, line.qty + Number(qtyBtn.dataset.delta));
    return;
  }

  const rm = e.target.closest('[data-remove]');
  if (rm) { setQty(Number(rm.dataset.remove), 0); return; }

  if (e.target.closest('#couponApply')) {
    state.coupon = $('#couponInput').value.trim().toUpperCase();
    saveCart();
    refreshCart();
  }
});

$('#cartBtn').addEventListener('click', openCart);
$('#cartClose').addEventListener('click', closeCart);
$('#scrim').addEventListener('click', closeCart);
$('#menuToggle').addEventListener('click', () => {
  const nav = $('#navLinks');
  nav.classList.toggle('open');
  $('#menuToggle').setAttribute('aria-expanded', nav.classList.contains('open'));
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCart(); closeQuickView(); } });
window.addEventListener('popstate', render);

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

(async function boot() {
  loadCart();
  saveCart();
  translateStatic(); // header and footer in the right language before data arrives

  // The home page's products don't depend on the settings, so ask for both at
  // once instead of one after the other.
  if (location.pathname === '/') earlyProducts = api(HOME_PRODUCTS);
  earlyProducts?.catch(() => { /* pageHome retries and reports */ });

  try {
    // Rates are optional: if they fail, prices simply stay in the shop's currency.
    const [data, rates] = await Promise.all([
      api('/api/shop/bootstrap'),
      api('/api/shop/rates').catch(() => null)
    ]);
    Object.assign(state, data);
    initCurrency(rates);
  } catch {
    $('#app').innerHTML = `<section class="section"><div class="empty-state">
      <div class="e-ico">${icon('offline', { size: 42, stroke: 1.4 })}</div><h2>${t('The shop is offline')}</h2>
      <p class="muted">Start the server with <code>npm start</code> and refresh.</p></div></section>`;
    return;
  }
  paintChrome();
  await render();
  refreshCart();
})();
