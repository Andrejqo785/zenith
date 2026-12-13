/* ============================================================
   ZENITH — view builders
   Pure HTML strings; the app layer owns state and actions.
   ============================================================ */

import {
  UPGRADES, ACHIEVEMENTS, TRAILS, COMETS, SKIES, COSMETIC_GROUPS,
  COSMETICS_BY_KEY, DAILY_MODIFIERS, DAILY_MILESTONES, GUIDE_STEPS,
  levelInfo, titleForLevel, missionsFor, TITLES, titleUnlocked, activeTitle,
  COLLECTIONS, collectionState,
} from './data.js';
import { CONFIG } from './config.js';
import {
  fmt, compact, icon, escapeHtml as esc, formatDate, formatDuration,
  dateKey, yesterdayKey, weekKey, clamp, RNG, dailyNumber,
} from './util.js';

export const ownedKey = (group, id) => `${group}:${id}`;

export function isOwned(save, key) {
  return save.owned.includes(key);
}

export function dustChip(amount, cls = '') {
  return `<span class="cost ${cls}">${icon('dust')}<b>${fmt(amount)}</b></span>`;
}

export function prismChip(amount, cls = '') {
  return `<span class="cost cost-prism ${cls}">${icon('gem')}<b>${fmt(amount)}</b></span>`;
}

export function rewardChips(reward, cls = '') {
  if (!reward) return '';
  const bits = [];
  if (reward.dust) bits.push(dustChip(reward.dust, cls));
  if (reward.prisms) bits.push(prismChip(reward.prisms, cls));
  if (reward.cosmetic) {
    const c = COSMETICS_BY_KEY.get(reward.cosmetic);
    bits.push(`<span class="cost cost-cosmetic ${cls}">${icon('sparkles')}<b>${esc(c?.name || 'Cosmetic')}</b></span>`);
  }
  return bits.join('');
}

export function money(amount) {
  const symbol = CONFIG.premium?.symbol || '$';
  return `${symbol}${Number(amount || 0).toFixed(2)}`;
}

export function rarityClass(rarity = '') {
  const r = rarity.toLowerCase();
  if (r.includes('mythic')) return 'rarity-mythic';
  if (r.includes('epic')) return 'rarity-epic';
  if (r.includes('rare')) return 'rarity-rare';
  if (r.includes('common')) return 'rarity-common';
  return 'rarity-starter';
}

export function streakValue(save) {
  const last = save.stats.lastDailyDate;
  if (!last) return 0;
  const today = dateKey();
  if (last === today) return save.stats.dailyStreak;
  if (last === yesterdayKey(today)) return save.stats.dailyStreak;
  return 0;
}

/** Deterministic daily sky seed — identical for every player on Earth. */
export function dailySeed(key = dateKey()) {
  return `zenith-daily-${key}`;
}

export function dailyModifierForDate(key = dateKey()) {
  const rng = new RNG(`${dailySeed(key)}-weather`);
  return rng.pick(DAILY_MODIFIERS);
}

/* ------------------------------------------------------------------ */
/* Observatory                                                         */
/* ------------------------------------------------------------------ */

function upgradePips(lvl, max) {
  let out = '<span class="pips" aria-hidden="true">';
  for (let i = 0; i < max; i++) out += `<i class="${i < lvl ? 'on' : ''}"></i>`;
  return out + '</span>';
}

function upgradeCard(u, lvl, save) {
  const maxed = lvl >= u.max;
  const cost = maxed ? null : u.costs[lvl];
  const canAfford = cost != null && save.currencies.dust >= cost;
  const nextEffect = maxed ? u.effect(lvl) : u.effect(lvl + 1);
  return `
  <article class="upgrade-card ${maxed ? 'is-max' : ''}">
    <div class="upgrade-top">
      <span class="upgrade-icon">${icon(u.icon)}</span>
      ${upgradePips(lvl, u.max)}
    </div>
    <div class="upgrade-tag">${esc(u.tag)}</div>
    <h3>${esc(u.name)}</h3>
    <p>${esc(u.desc)}</p>
    <div class="upgrade-effect"><span>Now</span><b>${esc(u.effect(lvl))}</b></div>
    ${maxed ? `<div class="upgrade-next is-done">${icon('check')} Fully attuned</div>` : `<div class="upgrade-next"><span>Next</span><b>${esc(nextEffect)}</b></div>`}
    <button class="btn ${canAfford ? 'btn-primary' : 'btn-quiet'} btn-sm w-full" data-action="upgrade" data-id="${u.id}" ${maxed ? 'disabled' : ''}>
      ${maxed ? 'Complete' : `${dustChip(cost)}<span>Attune</span>`}
    </button>
  </article>`;
}

function achievementProgress(a, save) {
  const lvl = levelInfo(save.xp).level;
  const map = {
    runs: save.stats.runs,
    bestHeight: save.stats.bestHeight,
    totalStars: save.stats.totalStars,
    totalPerfects: save.stats.totalPerfects,
    constellations: save.stats.constellations,
    bestStreak: save.stats.bestStreak,
    level: lvl,
    owned: save.owned.length,
    prismsFound: save.stats.prismsFound,
    zenSeconds: save.stats.zenSeconds,
  };
  return { value: map[a.metric] || 0, target: a.target };
}

function achievementCard(a, save) {
  const done = save.achievements.includes(a.id);
  const { value, target } = achievementProgress(a, save);
  const pct = clamp(value / target, 0, 1) * 100;
  return `
  <article class="achievement ${done ? 'is-done' : ''}">
    <span class="ach-icon">${done ? icon('check') : icon(a.icon)}</span>
    <div class="ach-copy">
      <div class="ach-head"><h4>${esc(a.name)}</h4>${done ? '<span class="ach-done">Earned</span>' : ''}</div>
      <p>${esc(a.desc)}</p>
      <div class="ach-progress"><span style="width:${pct}%"></span></div>
      <div class="ach-foot"><span>${fmt(Math.min(value, target))} / ${fmt(target)}</span>${rewardChips(a.reward)}</div>
    </div>
  </article>`;
}

function historyRow(h) {
  const modeName = h.mode === 'daily' ? 'Daily' : h.mode === 'zen' ? 'Zen' : 'Free';
  return `<li><span class="hist-dot hist-${h.mode}"></span><div><strong>${fmt(h.height)} m</strong><em>${modeName} · ${formatDate(h.date)}</em></div><span class="hist-score">${compact(h.score)}</span></li>`;
}

export function labView(save, opts = {}) {
  const li = levelInfo(save.xp);
  const recent = (save.history || []).slice(0, 6);
  const title = activeTitle(save);
  const nextTitle = li.level >= 75 ? null : titleForLevel(Math.min(75, li.level + 1));
  const totalUpgrades = UPGRADES.reduce((n, u) => n + (save.upgrades[u.id] || 0), 0);
  const maxUpgrades = UPGRADES.reduce((n, u) => n + u.max, 0);
  const dailyMissions = missionsFor('daily', save.missions?.daily?.date || dateKey());
  const weeklyMissions = missionsFor('weekly', save.missions?.weekly?.week || weekKey());
  const missionReady = (kind, list) => list.filter((m) => (save.missions?.[kind]?.progress?.[m.id] || 0) >= m.target).length;

  return `
  <div class="page-head lab-head">
    <div>
      <span class="mini-label">The Observatory</span>
      <h1 class="page-title">Shape your <span class="gradient-text">ascent.</span></h1>
      <p class="page-sub">Permanent attunements, earned light and the record of everywhere you have been.</p>
    </div>
    <div class="page-actions">
      <button class="btn btn-ghost btn-sm" data-action="inventory">${icon('bag')} Inventory</button>
      <button class="btn btn-primary btn-sm" data-action="profile">${icon('users')} Your profile</button>
      <span class="level-badge level-badge-lg">${icon('level')} Lv ${li.level} · ${esc(title.name)}</span>
    </div>
  </div>

  <div class="lab-grid">
    <div class="lab-main">
      <section class="section-block glass panel">
        <div class="section-head">
          <div><span class="mini-label">Missions</span><h2>Small reasons to return</h2></div>
          <div class="section-note">${missionReady('daily', dailyMissions)} daily · ${missionReady('weekly', weeklyMissions)} weekly ready</div>
        </div>
        <div class="mission-teaser-grid">
          <button class="mission-teaser" data-action="missions" data-kind="daily">
            <span class="mission-teaser-icon">${icon('sun')}</span>
            <div><strong>Daily missions</strong><span>${missionReady('daily', dailyMissions)} of ${dailyMissions.length} ready to claim</span></div>
            ${icon('arrow-right')}
          </button>
          <button class="mission-teaser" data-action="missions" data-kind="weekly">
            <span class="mission-teaser-icon">${icon('trophy')}</span>
            <div><strong>Weekly missions</strong><span>${missionReady('weekly', weeklyMissions)} of ${weeklyMissions.length} ready to claim</span></div>
            ${icon('arrow-right')}
          </button>
        </div>
      </section>

      <section class="section-block glass panel">
        <div class="section-head">
          <div><span class="mini-label">Attunements</span><h2>Seven ways to climb</h2></div>
          <div class="section-note">${totalUpgrades} / ${maxUpgrades} attuned</div>
        </div>
        <div class="upgrade-grid">
          ${UPGRADES.map((u) => upgradeCard(u, save.upgrades[u.id] || 0, save)).join('')}
        </div>
      </section>

      <section class="section-block glass panel">
        <div class="section-head">
          <div><span class="mini-label">Achievements</span><h2>Small lights along the way</h2></div>
          <div class="section-note">${save.achievements.length} / ${ACHIEVEMENTS.length} earned</div>
        </div>
        <div class="achievement-grid">
          ${ACHIEVEMENTS.map((a) => achievementCard(a, save)).join('')}
        </div>
      </section>
    </div>

    <aside class="lab-side">
      <section class="panel glass profile-panel">
        <div class="profile-top">
          <div class="level-ring" style="--pct:${Math.round(li.pct * 100)}"><span>${li.level}</span><em>level</em></div>
          <div>
            <span class="mini-label">${esc(save.profile.name)}</span>
            <h2 class="profile-title">${esc(title.name)}</h2>
            <p class="profile-sub">${nextTitle ? `Next: ${esc(nextTitle)}` : 'The highest light.'}</p>
          </div>
        </div>
        <div class="xp-block">
          <div class="progress-label"><span>${compact(li.into)} / ${compact(li.need)} XP</span><span>${Math.round(li.pct * 100)}%</span></div>
          <div class="progress"><span style="width:${Math.round(li.pct * 100)}%"></span></div>
          <p class="fine-print">Each run adds XP. Level rewards arrive automatically.</p>
        </div>
        <div class="profile-stats">
          <div><span>Best climb</span><strong>${fmt(save.stats.bestHeight)} m</strong></div>
          <div><span>Runs</span><strong>${fmt(save.stats.runs)}</strong></div>
          <div><span>Stars held</span><strong>${fmt(save.stats.totalStars)}</strong></div>
          <div><span>Perfect arcs</span><strong>${fmt(save.stats.totalPerfects)}</strong></div>
          <div><span>Constellations</span><strong>${fmt(save.stats.constellations)}</strong></div>
          <div><span>Prisms found</span><strong>${fmt(save.stats.prismsFound)}</strong></div>
        </div>
        <div class="profile-panel-actions">
          <button class="btn btn-ghost btn-sm" data-action="profile">${icon('users')} Edit profile & titles</button>
          <button class="btn btn-ghost btn-sm" data-action="open-ranks">${icon('trophy')} Boards</button>
        </div>
      </section>

      <section class="panel glass records-panel">
        <div class="section-head"><div><span class="mini-label">Records</span><h3>Your skies</h3></div></div>
        <ul class="record-list">
          <li><span class="rec-icon">${icon('mountain')}</span><div><strong>Free Climb</strong><em>${save.records.free.date ? formatDate(save.records.free.date) : 'No ascent yet'}</em></div><b>${fmt(save.records.free.height)} m</b></li>
          <li><span class="rec-icon rec-sun">${icon('sun')}</span><div><strong>Daily Ascent</strong><em>${save.records.daily.date ? formatDate(save.records.daily.date) : 'No ascent yet'}</em></div><b>${fmt(save.records.daily.height)} m</b></li>
          <li><span class="rec-icon rec-leaf">${icon('leaf')}</span><div><strong>Zen Drift</strong><em>${formatDuration(save.stats.zenSeconds)} in stillness</em></div><b>${fmt(save.records.zen.height)} m</b></li>
        </ul>
      </section>

      <section class="panel glass history-panel">
        <div class="section-head"><div><span class="mini-label">Recent</span><h3>Flight log</h3></div></div>
        ${recent.length ? `<ul class="history-list">${recent.map(historyRow).join('')}</ul>` : `<div class="empty-note">${icon('sparkles')}<p>Your first ascent is waiting. The sky keeps a page for it.</p><button class="btn btn-primary btn-sm" data-action="quickplay">Begin</button></div>`}
      </section>
    </aside>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export function featuredCosmetic(key = dateKey()) {
  const pool = [
    ...TRAILS.filter((t) => t.price > 0 && t.currency !== 'prism' && t.source !== 'premium'),
    ...COMETS.filter((c) => c.price > 0 && c.currency !== 'prism' && c.source !== 'premium'),
    ...SKIES.filter((s) => s.price > 0 && s.currency !== 'prism' && s.source !== 'premium'),
  ];
  if (!pool.length) return null;
  const rng = new RNG(`zenith-featured-${key}`);
  const item = rng.pick(pool);
  const group = TRAILS.includes(item) ? 'trail' : COMETS.includes(item) ? 'comet' : 'sky';
  return {
    item,
    group,
    key: `${group}:${item.id}`,
    discount: 0.15,
    price: Math.max(1, Math.round(item.price * 0.85)),
  };
}

function cosmeticCard(item, group, save, dailyFind = null) {
  const key = ownedKey(group, item.id);
  const owned = isOwned(save, key);
  const equipped = save.equipped[group] === item.id;
  const currency = item.currency === 'prism' ? 'prism' : 'dust';
  const premium = Number(item.premiumPrice) > 0;
  const achievementOnly = item.source === 'achievement' && !owned;
  const onSale = dailyFind?.key === key && !premium && !achievementOnly && !owned;
  const price = onSale ? dailyFind.price : item.price;
  let actionLabel;
  if (equipped) actionLabel = `${icon('check')} Equipped`;
  else if (owned) actionLabel = 'Equip';
  else if (premium) actionLabel = `${icon('crown')} ${money(item.premiumPrice)}`;
  else if (achievementOnly) actionLabel = `${icon('lock')} Achievement`;
  else actionLabel = `${currency === 'prism' ? icon('gem') : icon('dust')} ${fmt(price)}`;
  const disabled = equipped || achievementOnly;
  const action = premium && !owned ? 'premium-checkout' : 'cosmetic';
  const dataAttr = premium && !owned ? `data-sku="${key}"` : `data-key="${key}"`;
  const btnClass = premium && !owned ? 'btn-gold' : equipped ? 'btn-quiet' : owned ? 'btn-ghost' : 'btn-primary';
  const tag = premium
    ? `<span class="source-tag source-premium">${icon('crown')} Premium</span>`
    : achievementOnly
      ? `<span class="source-tag">${icon('lock')} Achievement</span>`
      : '';
  return `
  <article class="cos-card ${equipped ? 'is-equipped' : ''} ${owned ? 'is-owned' : ''} ${premium ? 'is-premium' : ''} ${onSale ? 'is-on-sale' : ''} ${rarityClass(item.rarity)}" data-cos-key="${key}">
    <div class="cos-art">
      <canvas class="cos-preview" data-cosprev="${key}" width="360" height="190" aria-hidden="true"></canvas>
      <span class="rarity-tag">${esc(item.rarity)}</span>
      ${onSale ? `<span class="sale-tag">${icon('sun')} −15% today</span>` : ''}
      ${equipped ? `<span class="equipped-tag">${icon('check')} Worn</span>` : tag}
    </div>
    <div class="cos-copy">
      <div class="cos-title"><h3>${esc(item.name)}</h3><span class="cos-group">${esc(group === 'trail' ? 'Trail' : group === 'comet' ? 'Comet' : 'Sky')}</span></div>
      <button class="btn ${btnClass} btn-sm" data-action="${action}" ${dataAttr} ${disabled ? 'disabled' : ''}>${actionLabel}</button>
    </div>
  </article>`;
}

function bundleCard(bundle, save) {
  const items = bundle.items.map((key) => COSMETICS_BY_KEY.get(key)).filter(Boolean);
  const ownedCount = bundle.items.filter((key) => save.owned.includes(key)).length;
  const complete = ownedCount === items.length;
  const partial = ownedCount > 0 && !complete;
  const saving = Math.max(0, Number(bundle.compareAt) - Number(bundle.price));
  return `
  <article class="bundle-card glass ${complete ? 'is-complete' : ''}">
    <div class="bundle-top">
      <span class="bundle-label">${icon('crown')} Bundle</span>
      ${saving > 0 ? `<span class="bundle-save">Save ${money(saving)}</span>` : ''}
    </div>
    <h3>${esc(bundle.name)}</h3>
    <p class="bundle-tagline">${esc(bundle.tagline)}</p>
    <ul class="bundle-items">
      ${items.map((item) => `<li class="${save.owned.includes(item.key) ? 'is-owned' : ''}">${icon(save.owned.includes(item.key) ? 'check' : 'sparkles')}<span>${esc(item.name)}</span></li>`).join('')}
    </ul>
    <div class="bundle-price"><strong>${money(bundle.price)}</strong><s>${money(bundle.compareAt)}</s></div>
    ${complete
      ? `<span class="bundle-complete">${icon('check')} Collection complete</span>`
      : partial
        ? `<p class="bundle-partial">You already own ${ownedCount} of ${items.length}. Buy the remaining pieces individually to avoid paying twice.</p>`
        : `<button class="btn btn-gold w-full" data-action="premium-checkout" data-sku="bundle:${esc(bundle.id)}">${icon('bag')} Buy the bundle</button>`}
    <p class="fine-print">One-time purchase · cosmetic only</p>
  </article>`;
}

export function storeView(save, opts = {}) {
  const group = opts.group || 'trail';
  const meta = COSMETIC_GROUPS.find((g) => g.id === group) || COSMETIC_GROUPS[0];
  const items = meta.items;
  const featured = TRAILS.find((t) => t.id === 'aurora');
  const dailyFind = featuredCosmetic();
  const bundles = CONFIG.premium?.bundles || [];
  const checkoutNote = !CONFIG.premium?.enabled
    ? 'Premium checkout is closed right now. Nothing can be charged.'
    : opts.checkoutReady === false
      ? 'Secure checkout is not connected on this deployment yet. The buy buttons will explain — nothing can be charged.'
      : '';
  return `
  <div class="page-head">
    <div>
      <span class="mini-label">The Midnight Store</span>
      <h1 class="page-title">Wear a little <span class="gradient-text">sky.</span></h1>
      <p class="page-sub">Trails, comets and whole horizons. Most are earned in play. Three mythic pieces are premium cosmetics.</p>
    </div>
    <div class="page-actions store-balance">
      <span class="balance-chip">${icon('dust')}<b>${fmt(save.currencies.dust)}</b><em>stardust</em></span>
      <span class="balance-chip balance-prism">${icon('gem')}<b>${fmt(save.currencies.prisms)}</b><em>prisms</em></span>
      <button class="btn btn-ghost btn-sm" data-action="inventory">${icon('bag')} Inventory</button>
    </div>
  </div>

  <div class="store-toolbar">
    <div class="segmented" role="tablist" aria-label="Cosmetic type">
      ${COSMETIC_GROUPS.map((g) => `<button role="tab" aria-selected="${g.id === group}" class="seg ${g.id === group ? 'is-active' : ''}" data-action="store-tab" data-group="${g.id}">${icon(g.icon === 'trail' ? 'sparkles' : g.icon === 'comet' ? 'meteor' : 'eclipse')} ${esc(g.label)}</button>`).join('')}
    </div>
    <p class="store-hint">${icon('info')} Purchase once, keep forever. Equip from any card.</p>
  </div>

  ${dailyFind ? `<p class="daily-find">${icon('sun')} <span>Today’s find</span> <strong>${esc(dailyFind.item.name)}</strong> — ${icon('dust')} ${fmt(dailyFind.price)} <em>−15% until midnight</em> <button class="text-link" data-action="store-tab" data-group="${dailyFind.group}">View ${esc(dailyFind.group === 'trail' ? 'trails' : dailyFind.group === 'comet' ? 'comets' : 'skies')} ${icon('arrow-right')}</button></p>` : ''}

  <div class="cos-grid">
    ${items.map((item) => cosmeticCard(item, group, save, dailyFind)).join('')}
  </div>

  <section class="premium-block" aria-labelledby="premium-title">
    <div class="premium-head">
      <div>
        <span class="mini-label">The Celestial Collection</span>
        <h2 id="premium-title">Mythic pieces, honestly sold.</h2>
        <p>Three mythic looks, sold on their own or together. They change only how the sky looks — never physics, score or rewards.</p>
      </div>
      <span class="premium-mark">${icon('crown')} Premium</span>
    </div>
    ${checkoutNote ? `<p class="premium-notice">${icon('info')} ${esc(checkoutNote)}</p>` : ''}
    <div class="bundle-grid">
      ${bundles.map((bundle) => bundleCard(bundle, save)).join('')}
    </div>
    <p class="fine-print premium-fine">Purchases are handled by our payment provider and verified with the provider before anything is unlocked. Prices are one-time and shown in ${esc(CONFIG.premium?.currency || 'USD')}. Purchases attach to your Sky ID and travel with your save code.</p>
  </section>

  <div class="store-lower">
    <article class="panel glass store-note">
      <span class="mini-label">A fair economy</span>
      <h3>${icon('heart')} Made to be played, not paid.</h3>
      <p>Stardust is earned by climbing. Prisms appear rarely in the sky, through achievements and level rewards. Premium cosmetics are optional and cosmetic only — there is no way to buy an advantage.</p>
      <button class="text-link" data-action="howto">How the sky works ${icon('arrow-right')}</button>
    </article>
    <article class="panel glass store-note">
      <span class="mini-label">Premium, not pressure</span>
      <h3>${icon('crown')} Three pieces. No loot boxes.</h3>
      <p>Every premium cosmetic is shown with its exact price. Nothing is randomised, nothing expires, and no purchase changes a run. The rest of the store is earned with dust and prisms found in play.</p>
      <a class="text-link" href="terms.html#payments">Read the payment terms ${icon('external')}</a>
    </article>
  </div>

  <aside class="house-banner glass" aria-label="From the Observatory">
    <span class="ad-label">From the Observatory</span>
    <div class="house-banner-copy">${icon('sparkles')}<p><strong>Curator’s note</strong> — the Aurora Ribbon is ${fmt(featured?.price || 0)} stardust. It hums when you climb. <span>No timer, no pressure.</span></p></div>
    <button class="btn btn-quiet btn-sm" data-action="featured">Preview</button>
  </aside>`;
}

/* ------------------------------------------------------------------ */
/* Daily briefing                                                      */
/* ------------------------------------------------------------------ */

function attemptDots(used, total) {
  let out = '<span class="attempt-dots">';
  for (let i = 0; i < total; i++) out += `<i class="${i < total - used ? 'is-live' : ''}"></i>`;
  return out + '</span>';
}

export function dailyView(save, opts = {}) {
  const mod = dailyModifierForDate();
  const used = save.daily.attempts || 0;
  const left = Math.max(0, CONFIG.dailyAttempts - used);
  const best = save.daily.bestHeight || 0;
  const n = dailyNumber();
  const streak = streakValue(save);
  const playedToday = save.stats.lastDailyDate === dateKey();
  const milestones = DAILY_MILESTONES.map((m, i) => {
    const claimed = save.daily.claimed.includes(i);
    const reached = best >= m.height;
    return `
      <li class="milestone-row ${claimed ? 'is-claimed' : ''} ${reached ? 'is-reached' : ''}">
        <span class="milestone-marker">${claimed ? icon('check') : reached ? icon('gift') : icon('lock')}</span>
        <div class="milestone-copy">
          <strong>${fmt(m.height)} m</strong>
          <span>${esc(m.label)}</span>
          ${rewardChips(m.reward)}
        </div>
        <button class="btn btn-quiet btn-xs" data-action="claim-milestone" data-index="${i}" ${claimed || !reached ? 'disabled' : ''}>${claimed ? 'Claimed' : reached ? 'Claim' : 'Not yet'}</button>
      </li>`;
  }).join('');
  return `
  <div class="modal-head daily-modal-head">
    <span class="mini-label">Daily Ascent · No. ${n}</span>
    <h2 id="modal-title">One sky, everyone.</h2>
    <p>Today’s stars are the same for every player on Earth. Three attempts. One quiet competition with the whole sky.</p>
  </div>

  <div class="daily-brief">
    <div class="modifier-card modifier-card-lg">
      <span class="modifier-icon">${icon(mod.icon)}</span>
      <div>
        <em class="mini-label">Today’s weather</em>
        <strong>${esc(mod.name)}</strong>
        <p>${esc(mod.desc)}</p>
        <span class="modifier-tag">${esc(mod.tag)}</span>
      </div>
    </div>
    <div class="daily-brief-side">
      <div class="daily-brief-stat"><span>Attempts left</span><strong>${left} <em>/ ${CONFIG.dailyAttempts}</em></strong>${attemptDots(used, CONFIG.dailyAttempts)}</div>
      <div class="daily-brief-stat"><span>Best today</span><strong>${best ? `${fmt(best)} m` : '—'}</strong></div>
      <div class="daily-brief-stat"><span>Streak</span><strong>${streak} ${icon('flame')}</strong></div>
    </div>
  </div>

  <div class="daily-milestone-block">
    <div class="section-head"><div><span class="mini-label">Daily milestones</span><h3>Small markers in today’s sky</h3></div><span class="section-note">${save.daily.claimed.length} / ${DAILY_MILESTONES.length} claimed</span></div>
    <ul class="milestone-list">${milestones}</ul>
  </div>

  <div class="daily-actions">
    ${left > 0
      ? `<button class="btn btn-primary btn-lg w-full" data-action="start-daily">${icon('sun')} Enter today’s sky <span class="btn-note">${left} attempt${left === 1 ? '' : 's'} left</span></button>`
      : `<button class="btn btn-primary btn-lg w-full" disabled>${icon('clock')} Sky complete</button>
         <p class="fine-print">A new sky arrives in <strong data-bind="dailyCountdown">${esc(opts.countdown || '—')}</strong>. Streak keeps only if you returned today.</p>`}
    <div class="daily-secondary-actions">
      <button class="btn btn-ghost btn-sm" data-action="share-daily" ${best ? '' : 'disabled'}>${icon('share')} Share result</button>
      <button class="btn btn-ghost btn-sm" data-nav="lab">${icon('flask')} The Observatory</button>
      ${playedToday ? `<span class="daily-kept">${icon('check')} Today’s streak is kept</span>` : ''}
    </div>
  </div>
  <p class="fine-print daily-fine">The sky resets at midnight, your local time. Miss a day and the streak begins again — gently. No penalty, no lost rewards.</p>`;
}

/* ------------------------------------------------------------------ */
/* Run result                                                          */
/* ------------------------------------------------------------------ */

export function resultView(o) {
  const r = o.result;
  const modeName = r.mode === 'daily' ? 'Daily Ascent' : r.mode === 'zen' ? 'Zen Drift' : 'Free Climb';
  const title = o.isBest ? 'A new highest light.' : r.reason === 'fell' ? 'The sky let go.' : r.reason === 'faded' ? 'The last light dimmed.' : r.reason === 'quit' ? 'A quiet descent.' : r.zenEnd ? 'A drift well kept.' : 'The ascent ends.';
  const reasonCopy = o.canRevive
    ? 'There is still light in you. Return to the sky, or end the run and keep what you have gathered.'
    : o.isBest
      ? 'You have never been this high. The sky has made a note of it.'
      : 'Every star you held is still singing. The next ascent begins where you are.';
  return `
  <div class="result-modal">
    <div class="result-kicker">${icon(r.mode === 'daily' ? 'sun' : r.mode === 'zen' ? 'leaf' : 'mountain')} ${esc(modeName)}${r.modifier ? ` · ${esc(r.modifier)}` : ''}</div>
    <h2 id="modal-title" class="result-title">${title}</h2>
    <p class="result-sub">${reasonCopy}</p>

    <div class="result-hero">
      <div class="result-height"><strong>${fmt(r.height)}</strong><span>metres</span></div>
      <div class="result-score"><span>Score</span><strong>${fmt(r.score)}</strong>${o.isBest ? '<em class="best-pill">' + icon('star') + ' Best</em>' : ''}</div>
    </div>

    <div class="result-stats">
      <div>${icon('star')}<strong>${fmt(r.catches)}</strong><span>stars</span></div>
      <div>${icon('metronome')}<strong>${fmt(r.perfects)}</strong><span>perfect arcs</span></div>
      <div>${icon('constellation')}<strong>${fmt(r.constellations)}</strong><span>constellations</span></div>
      <div>${icon('flame')}<strong>×${(1 + (r.maxCombo || 0) * 0.1).toFixed(1)}</strong><span>best multiplier</span></div>
    </div>

    ${o.canRevive ? '' : `
    <div class="result-rewards">
      <div class="result-reward">${icon('dust')}<strong>+${fmt(o.dustAward ?? r.dust)}</strong><span>stardust</span></div>
      <div class="result-reward">${icon('gem')}<strong>+${fmt(o.prismAward ?? r.prisms)}</strong><span>prisms</span></div>
      <div class="result-reward">${icon('level')}<strong>+${fmt(o.xp || 0)}</strong><span>XP</span></div>
    </div>
    ${o.levelUps?.length ? `<div class="result-levelups">${o.levelUps.map((l) => `<span>${icon('sparkles')} Level ${l.level} · ${esc(l.title)} ${rewardChips(l.reward)}</span>`).join('')}</div>` : ''}
    ${o.achievements?.length ? `<div class="result-achievements">${o.achievements.map((a) => `<span>${icon('sparkles')} Achievement · ${esc(a.name)} ${rewardChips(a.reward)}</span>`).join('')}</div>` : ''}
    ${o.missionsReady?.length ? `<div class="result-missions">${o.missionsReady.map((entry) => `<span>${icon('gift')} ${esc(entry.mission.name)} · ${entry.kind === 'weekly' ? 'weekly' : 'daily'} mission ready <button class="text-link" data-action="missions" data-kind="${entry.kind}">Claim ${icon('arrow-right')}</button></span>`).join('')}</div>` : ''}
    ${o.challenge ? `<div class="result-challenge ${o.challenge.won ? 'is-won' : ''}">${icon(o.challenge.won ? 'trophy' : 'compass')} <span>${o.challenge.won ? 'Challenge beaten' : 'Challenge attempted'} · ${esc(o.challenge.name)} reached <strong>${fmt(o.challenge.height)} m</strong>${o.challenge.won ? ' — you passed them.' : '.'}</span></div>` : ''}
    ${o.cloudRank ? `<div class="result-rank">${icon('trophy')} <span>${o.cloudRank.daily ? `Daily board #${fmt(o.cloudRank.daily.rank)} of ${fmt(o.cloudRank.daily.total)}` : `Weekly board #${fmt(o.cloudRank.weekly?.rank || 0)} of ${fmt(o.cloudRank.weekly?.total || 0)}`}</span><button class="text-link" data-action="open-ranks" data-board="${o.cloudRank.daily ? 'daily' : 'weekly'}">See the boards ${icon('arrow-right')}</button></div>` : ''}
    ${o.dailyBest ? `<div class="result-daily">${icon('sun')} Daily best today: <strong>${fmt(o.dailyBest)} m</strong>${o.dailyAttemptsLeft === 0 ? ' · All three attempts used' : ''}<button class="text-link" data-action="daily">Claim daily milestones ${icon('arrow-right')}</button></div>` : ''}
    `}

    <div class="result-actions">
      ${o.canRevive ? `
        <button class="btn btn-primary btn-lg w-full" data-action="revive">${icon('sunrise')} Return to the sky</button>
        <button class="btn btn-ghost w-full" data-action="end-run">End the ascent and keep my light</button>
      ` : `
        <div class="result-primary-row">
          <button class="btn btn-primary btn-lg" data-action="retry-run">${icon('retry')} ${r.mode === 'daily' && o.dailyAttemptsLeft === 0 ? 'Free Climb' : 'Again'}</button>
          ${o.canDouble ? `<button class="btn btn-gold btn-lg" data-action="double-dust">${icon('dust')} Double dust <em>${o.doubleAd ? '+5s' : ''}</em></button>` : ''}
        </div>
        <div class="result-secondary-row">
          <button class="btn btn-ghost btn-sm" data-action="share-result">${icon('share')} Share</button>
          <button class="btn btn-ghost btn-sm" data-action="create-challenge">${icon('users')} Challenge a friend</button>
          <button class="btn btn-ghost btn-sm" data-action="open-ranks" data-board="${r.mode === 'daily' ? 'daily' : 'weekly'}">${icon('trophy')} Boards</button>
          <button class="btn btn-ghost btn-sm" data-action="home">${icon('home')} Home</button>
          ${r.mode === 'daily' ? `<button class="btn btn-ghost btn-sm" data-action="daily">${icon('sun')} Daily</button>` : ''}
        </div>
      `}
    </div>
    <p class="result-foot">${r.mode === 'zen' ? 'Zen rewards are halved, and nothing can hurt you here.' : r.reason === 'quit' ? 'You kept every mote gathered on the way.' : 'Dust and prisms were gathered during the ascent.'}${o.doubled ? ' A second share of dust has been added.' : ''}</p>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Share                                                               */
/* ------------------------------------------------------------------ */

export function shareView(o) {
  return `
  <div class="modal-head">
    <span class="mini-label">A postcard from the sky</span>
    <h2 id="modal-title">Tell someone to look up.</h2>
    <p>Your result, ready to share. No tracking link, no pressure — just a small beautiful sky.</p>
  </div>
  <div class="share-canvas-wrap">
    <canvas id="share-canvas" width="1200" height="630" aria-label="Share card preview"></canvas>
  </div>
  <div class="share-caption">
    <div><span class="mini-label">Caption</span><p id="share-caption-text">${esc(o.caption || '')}</p></div>
    <button class="icon-btn" data-action="copy-caption" aria-label="Copy caption">${icon('copy')}</button>
  </div>
  <div class="share-actions">
    <button class="btn btn-primary" data-action="native-share">${icon('share')} Share</button>
    <button class="btn btn-ghost" data-action="download-share">${icon('download')} Save card</button>
    <button class="btn btn-ghost" data-action="copy-link">${icon('copy')} Copy link</button>
  </div>
  <p class="fine-print">Card saved as a PNG. Share anywhere you like.</p>`;
}

/* ------------------------------------------------------------------ */
/* How to play                                                         */
/* ------------------------------------------------------------------ */

export function howtoView(save) {
  const steps = GUIDE_STEPS.map((s) => {
    const iconName = s.icon === 'arrowUp' ? 'arrow-up' : s.icon;
    return `<li><span class="guide-num">${s.n}</span><span class="guide-icon">${icon(iconName)}</span><div><strong>${esc(s.title)}</strong><p>${esc(s.body)}</p></div></li>`;
  }).join('');
  return `
  <div class="modal-head">
    <span class="mini-label">The flight manual</span>
    <h2 id="modal-title">Three moves, one sky.</h2>
    <p>ZENITH asks for one finger or one key. Everything else is listening.</p>
  </div>
  <ol class="guide-list">${steps}</ol>
  <div class="guide-columns">
    <div class="guide-panel">
      <span class="mini-label">Controls</span>
      <ul class="control-list">
        <li><span>${icon('mouse')}</span><div><strong>Hold / release</strong><em>Anywhere on the sky</em></div></li>
        <li><span>${icon('keyboard')}</span><div><strong>Space</strong><em>Hold to catch, release to fly</em></div></li>
        <li><span>${icon('pause')}</span><div><strong>Pause</strong><em>Esc or the pause button</em></div></li>
      </ul>
    </div>
    <div class="guide-panel">
      <span class="mini-label">Reading the sky</span>
      <ul class="legend-list">
        <li><i class="lg lg-star"></i><span><strong>Star</strong> — hold to tether. Gold stars give extra dust.</span></li>
        <li><i class="lg lg-gold"></i><span><strong>Gold arc</strong> — a perfect release. Builds your multiplier.</span></li>
        <li><i class="lg lg-umbra"></i><span><strong>Umbra</strong> — costs one light. Keep your distance.</span></li>
        <li><i class="lg lg-feather"></i><span><strong>Feather</strong> — tap empty air to spend one and hop.</span></li>
      </ul>
    </div>
  </div>
  <div class="guide-score">
    <div class="section-head"><div><span class="mini-label">The arithmetic of light</span><h3>What builds a score</h3></div></div>
    <div class="score-grid">
      <div><span>Height</span><strong>1 point / metre</strong></div>
      <div><span>Star caught</span><strong>+15</strong></div>
      <div><span>Perfect arc</span><strong>+25</strong></div>
      <div><span>Constellation</span><strong>+250</strong></div>
      <div><span>Five-star chain</span><strong>Consecutive catches</strong></div>
      <div><span>Daily modifier</span><strong>Score can rise</strong></div>
    </div>
  </div>
  <div class="guide-note">${icon('headphones')}<p><strong>Sound is part of the game.</strong> Every star is a note in a generated chord. Headphones turn the ascent into a small private concert.</p></div>
  <div class="modal-foot-actions">
    <button class="btn btn-primary" data-action="quickplay">${icon('play')} Begin the ascent</button>
    <a class="btn btn-ghost" href="guide.html">Full flight manual ${icon('external')}</a>
  </div>
  <p class="fine-print">Progress saves automatically on this device. You can back it up in Settings.</p>`;
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const switchRow = (id, label, note, on) => `
  <label class="setting-row">
    <div><strong>${label}</strong><span>${note}</span></div>
    <input type="checkbox" class="switch" data-setting="${id}" ${on ? 'checked' : ''}>
    <i class="switch-ui" aria-hidden="true"></i>
  </label>`;

export function settingsView(save) {
  const soundOff = !!save.flags.soundOff;
  return `
  <div class="modal-head">
    <span class="mini-label">Settings</span>
    <h2 id="modal-title">Make the sky yours.</h2>
    <p>Your save stays on this device. With community boards on, finished runs are submitted to the shared boards; no account or email is needed.</p>
  </div>

  <section class="settings-group">
    <div class="settings-title">${icon('volume')} Sound</div>
    <div class="setting-slider">
      <label for="set-music"><span>Music</span><em>${Math.round(save.settings.music * 100)}%</em></label>
      <input id="set-music" type="range" min="0" max="100" step="1" value="${Math.round(save.settings.music * 100)}" data-setting="music" data-percent="true">
    </div>
    <div class="setting-slider">
      <label for="set-sfx"><span>Effects</span><em>${Math.round(save.settings.sfx * 100)}%</em></label>
      <input id="set-sfx" type="range" min="0" max="100" step="1" value="${Math.round(save.settings.sfx * 100)}" data-setting="sfx" data-percent="true">
    </div>
    ${switchRow('sound', 'All sound', 'A silent sky is allowed.', !soundOff)}
    <p class="fine-print">The music is generated live by the game. It never repeats exactly.</p>
  </section>

  <section class="settings-group">
    <div class="settings-title">${icon('eye')} Comfort</div>
    ${switchRow('reducedMotion', 'Gentle motion', 'Fewer particles, no screen shake.', save.settings.reducedMotion)}
    ${switchRow('highContrast', 'High contrast', 'Brighter edges and clearer text.', save.settings.highContrast)}
    ${switchRow('hints', 'Guided arcs', 'Show the dotted trajectory and flight hints. Off after the first flight.', save.settings.hints === true)}
    ${switchRow('haptics', 'Touch feedback', 'A small pulse when a star catches.', save.settings.haptics !== false)}
  </section>

  <section class="settings-group">
    <div class="settings-title">${icon('users')} Community</div>
    ${switchRow('community', 'Community boards', 'Submit finished runs to the shared daily, weekly and all-time boards.', save.settings.community !== false)}
    ${switchRow('ghost', 'Daily ghost', 'Show the best verified daily run as a faint comet to chase.', save.settings.ghost !== false)}
    <div class="setting-row">
      <div><strong>Your Sky ID</strong><span>${save.cloud?.id ? esc(save.cloud.id) : 'Created with your first finished run.'}</span></div>
      <button class="btn btn-quiet btn-xs" data-action="profile">${icon('users')} Profile</button>
    </div>
    <p class="fine-print">Community is optional. With it off, nothing is submitted. Runs are sanity-checked server-side, but because the game runs in your browser a board entry is a submitted result, not a cryptographic proof.</p>
    ${save.cloud?.id ? `<div class="setting-row">
      <div><strong>Board history</strong><span>Remove your submitted scores and challenges from the community server.</span></div>
      <button class="btn btn-quiet btn-xs" data-action="erase-community">${icon('trash')} Erase</button>
    </div>` : ''}
  </section>

  <section class="settings-group">
    <div class="settings-title">${icon('flask')} Save data</div>
    <div class="setting-row setting-row-buttons">
      <div><strong>Transfer your sky</strong><span>Move progress to another browser or keep a backup.</span></div>
    </div>
    <div class="save-buttons">
      <button class="btn btn-ghost btn-sm" data-action="export-save">${icon('copy')} Copy code</button>
      <button class="btn btn-ghost btn-sm" data-action="download-save">${icon('download')} Download</button>
      <button class="btn btn-ghost btn-sm" data-action="toggle-import">${icon('upload')} Import</button>
    </div>
    <div class="save-import" id="save-import" hidden>
      <label for="save-import-text" class="mini-label">Paste a ZEN1 save code</label>
      <textarea id="save-import-text" rows="4" placeholder="ZEN1...." spellcheck="false"></textarea>
      <div class="save-import-row">
        <label class="btn btn-ghost btn-sm file-btn">${icon('upload')} Choose file<input type="file" id="save-file" accept=".txt,.json,text/plain" hidden></label>
        <button class="btn btn-primary btn-sm" data-action="import-save">Restore</button>
      </div>
      <p class="fine-print danger-note">Restoring replaces this device’s progress. Export first.</p>
    </div>
    <button class="danger-link" data-action="reset-save">Start over completely…</button>
  </section>

  <section class="settings-group">
    <div class="settings-title">${icon('shield')} Privacy & ads</div>
    <div class="setting-row">
      <div><strong>Sponsor moments</strong><span>${save.settings.consent === 'ads' ? 'Allowed. This funds the sky.' : save.settings.consent === 'essential' ? 'Essential only. No ads are shown.' : 'Not chosen yet.'}</span></div>
      <button class="btn btn-quiet btn-xs" data-action="ad-prefs">Change</button>
    </div>
    <p class="fine-print">We use local storage for progress. Ad partners are never loaded unless you allow sponsor moments. <a href="privacy.html">Privacy policy</a>.</p>
  </section>

  <div class="settings-foot">
    <span>ZENITH v1.2.0</span>
    <span>Made of starlight and vanilla JavaScript.</span>
    <a href="guide.html">Flight manual ${icon('external')}</a>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Wallet, confirm, misc                                               */
/* ------------------------------------------------------------------ */

export function walletView(save) {
  return `
  <div class="modal-head">
    <span class="mini-label">Your purse of light</span>
    <h2 id="modal-title">Light you have earned.</h2>
    <p>Stardust and prisms are found in the sky. Neither can be bought with money.</p>
  </div>
  <div class="wallet-cards">
    <div class="wallet-card wallet-dust">${icon('dust')}<div><span>Stardust</span><strong>${fmt(save.currencies.dust)}</strong></div><em>Earned from motes, stars and runs.</em></div>
    <div class="wallet-card wallet-prism">${icon('gem')}<div><span>Prisms</span><strong>${fmt(save.currencies.prisms)}</strong></div><em>Found rarely in the sky and through achievements.</em></div>
  </div>
  <div class="wallet-ways">
    <h3>Ways to gather</h3>
    <ul class="info-list">
      <li>${icon('star')}<div><strong>Climb</strong><span>Every mote and gold star adds dust. Prisms glimmer higher up.</span></div></li>
      <li>${icon('sun')}<div><strong>Daily milestones</strong><span>Three markers, three rewards, every day.</span></div></li>
      <li>${icon('level')}<div><strong>Level rewards</strong><span>Every third level carries a prism, alongside dust.</span></div></li>
      <li>${icon('trophy')}<div><strong>Achievements</strong><span>Fifteen small lights, some carrying prisms.</span></div></li>
    </ul>
  </div>
  <div class="wallet-actions">
    <button class="btn btn-primary" data-nav="store">${icon('bag')} Visit the store</button>
    <button class="btn btn-ghost" data-action="store-premium">${icon('crown')} Premium collection</button>
  </div>
  <p class="fine-print">A few mythic cosmetics are sold directly for money, but they never change physics, score or rewards. <a href="terms.html#payments">Terms</a> · <a href="privacy.html">Privacy</a></p>`;
}

export function confirmView(o) {
  return `
  <div class="modal-head">
    <span class="mini-label">${esc(o.kicker || 'A small decision')}</span>
    <h2 id="modal-title">${esc(o.title || 'Are you sure?')}</h2>
    <p>${o.body || ''}</p>
  </div>
  <div class="confirm-actions">
    <button class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" data-action="${esc(o.confirmAction || 'confirm-yes')}">${esc(o.confirmLabel || 'Yes')}</button>
    <button class="btn btn-ghost" data-action="confirm-no">${esc(o.cancelLabel || 'Not yet')}</button>
  </div>`;
}

export function houseAdView(kind = 'premium') {
  const ads = {
    premium: {
      label: 'At the Midnight Store',
      icon: 'crown',
      title: 'The Celestial Collection',
      copy: 'Prismatic, Halo and Celestia — three mythic looks, sold on their own or together. Cosmetic only.',
      cta: 'See the collection',
      action: 'store-premium',
    },
    store: {
      label: 'At the Midnight Store',
      icon: 'sparkles',
      title: 'Aurora Ribbon',
      copy: 'A trail of northern light that follows your climb. Earn the dust, wear the sky.',
      cta: 'Visit the store',
      action: 'nav-store',
    },
    manual: {
      label: 'Flight manual',
      icon: 'book',
      title: 'One finger. One sky.',
      copy: 'Hold to tether, release on the gold arc. The full manual is short, beautiful, and free.',
      cta: 'Read the manual',
      action: 'open-guide',
    },
  };
  const ad = ads[kind] || ads.premium;
  return `
  <span class="ad-label">${esc(ad.label)}</span>
  <div class="house-ad-body">
    <span class="house-ad-icon">${icon(ad.icon)}</span>
    <div><h3>${esc(ad.title)}</h3><p>${esc(ad.copy)}</p></div>
  </div>
  <button class="btn btn-primary w-full" data-action="${ad.action}">${esc(ad.cta)} ${icon('arrow-right')}</button>
  <p class="fine-print">A house message for ZENITH. No tracking, no third party.</p>`;
}

/* ================================================================== */
/* Missions                                                           */
/* ================================================================== */

function missionKey(save, kind) {
  return kind === 'weekly'
    ? save.missions?.weekly?.week || weekKey()
    : save.missions?.daily?.date || dateKey();
}

export function missionProgress(save, kind, mission) {
  return Math.max(0, Number(save.missions?.[kind]?.progress?.[mission.id]) || 0);
}

export function missionRow(save, kind, mission, compactMode = false) {
  const value = missionProgress(save, kind, mission);
  const claimed = save.missions?.[kind]?.claimed?.includes(mission.id) || false;
  const ready = value >= mission.target;
  const pct = clamp(value / mission.target, 0, 1) * 100;
  const shownValue = mission.scale ? Math.floor(value / mission.scale) : Math.floor(Math.min(value, mission.target));
  const shownTarget = mission.displayTarget;
  const unit = mission.scale ? mission.unit : mission.unit;
  return `
  <li class="mission-row ${ready ? 'is-ready' : ''} ${claimed ? 'is-claimed' : ''} ${compactMode ? 'is-compact' : ''}">
    <span class="mission-icon">${icon(mission.icon)}</span>
    <div class="mission-copy">
      <div class="mission-head">
        <strong>${esc(mission.name)}</strong>
        <span class="mission-count">${fmt(shownValue)} / ${fmt(shownTarget)} <em>${esc(unit)}</em></span>
      </div>
      <p>${esc(mission.desc.replace('{n}', fmt(shownTarget)))}</p>
      <div class="mission-progress"><span style="width:${pct}%"></span></div>
    </div>
    <div class="mission-side">
      ${rewardChips(mission.reward)}
      <button class="btn ${ready && !claimed ? 'btn-primary' : 'btn-quiet'} btn-xs" data-action="claim-mission" data-kind="${kind}" data-id="${mission.id}" ${!ready || claimed ? 'disabled' : ''}>
        ${claimed ? `${icon('check')} Claimed` : ready ? 'Claim' : `${Math.round(pct)}%`}
      </button>
    </div>
  </li>`;
}

export function missionsView(save, opts = {}) {
  const kind = opts.kind === 'weekly' ? 'weekly' : 'daily';
  const key = missionKey(save, kind);
  const missions = missionsFor(kind, key);
  const ready = missions.filter((m) => missionProgress(save, kind, m) >= m.target && !save.missions?.[kind]?.claimed?.includes(m.id));
  const claimed = save.missions?.[kind]?.claimed?.length || 0;
  const resets = kind === 'daily'
    ? `Resets at midnight · ${esc(formatDate(key))}`
    : `Resets Monday · ${esc(key.replace('-W', ' · week '))}`;
  return `
  <div class="modal-head">
    <span class="mini-label">Missions</span>
    <h2 id="modal-title">Reasons to look up again.</h2>
    <p>Three optional goals each day and each week. They reward play, never payment, and never expire mid-run.</p>
  </div>
  <div class="mission-toolbar">
    <div class="segmented" role="tablist" aria-label="Mission period">
      <button role="tab" aria-selected="${kind === 'daily'}" class="seg ${kind === 'daily' ? 'is-active' : ''}" data-action="missions-tab" data-kind="daily">${icon('sun')} Daily</button>
      <button role="tab" aria-selected="${kind === 'weekly'}" class="seg ${kind === 'weekly' ? 'is-active' : ''}" data-action="missions-tab" data-kind="weekly">${icon('trophy')} Weekly</button>
    </div>
    <span class="mission-reset">${icon('clock')} ${resets}</span>
  </div>
  <div class="mission-summary">
    <div><span>Ready to claim</span><strong>${ready.length} / ${missions.length}</strong></div>
    <div><span>Claimed</span><strong>${claimed} / ${missions.length}</strong></div>
    <div><span>Reward for all three</span><strong>${kind === 'weekly' ? '900 dust · 3 prisms' : '180 dust'}</strong></div>
  </div>
  <ul class="mission-list">
    ${missions.map((m) => missionRow(save, kind, m)).join('')}
  </ul>
  <div class="modal-foot-actions">
    ${ready.length ? `<button class="btn btn-primary" data-action="claim-all-missions" data-kind="${kind}">${icon('gift')} Claim all ready</button>` : ''}
    <button class="btn btn-ghost" data-action="open-ranks">${icon('trophy')} See the boards</button>
  </div>
  <p class="fine-print">Mission progress is part of your local save. Claims add stardust and prisms; nothing here can be bought.</p>`;
}

/* ================================================================== */
/* Community boards                                                    */
/* ================================================================== */

function rankModeLabel(mode) {
  return mode === 'daily' ? 'Daily' : mode === 'zen' ? 'Zen' : 'Free';
}

function titleName(id) {
  return TITLES.find((title) => title.id === id)?.name || TITLES.find((title) => title.name === id)?.name || 'Drifter';
}

function rankRow(entry, save, meId) {
  const isMe = entry.id && entry.id === meId;
  const medal = entry.rank === 1 ? 'rank-first' : entry.rank === 2 ? 'rank-second' : entry.rank === 3 ? 'rank-third' : '';
  return `
  <li class="rank-row ${isMe ? 'is-me' : ''} ${medal}">
    <span class="rank-num">${entry.rank <= 3 ? icon('trophy') : `#${entry.rank}`}</span>
    <div class="rank-who">
      <strong>${esc(entry.name)}${isMe ? ' <em class="you-tag">you</em>' : ''}</strong>
      <span>${esc(titleName(entry.title))} · ${rankModeLabel(entry.mode)}</span>
    </div>
    <span class="rank-height">${fmt(entry.height)} <em>m</em></span>
    <span class="rank-score">${fmt(entry.score)}</span>
  </li>`;
}

function localRecords(save) {
  const rows = ['free', 'daily', 'zen'].map((mode) => {
    const record = save.records[mode] || { score: 0, height: 0 };
    return `<li><span>${mode === 'free' ? 'Free Climb' : mode === 'daily' ? 'Daily Ascent' : 'Zen Drift'}</span><strong>${fmt(record.height)} m</strong><em>${fmt(record.score)} score</em></li>`;
  }).join('');
  return `<ul class="local-record-list">${rows}</ul>`;
}

export function ranksView(save, opts = {}) {
  const board = ['daily', 'weekly', 'alltime'].includes(opts.board) ? opts.board : 'daily';
  const friends = !!opts.friends;
  const status = opts.status || 'loading';
  const entries = opts.entries || [];
  const me = opts.me || null;
  const mine = save.cloud?.id;
  const date = opts.date || dateKey();
  const labels = {
    daily: `Today · ${formatDate(date)}`,
    weekly: `This week · ${esc(opts.week || weekKey())}`,
    alltime: 'Every ascent, all time',
  };
  const boardCopy = friends
    ? 'Only you and the rivals you have added. Nothing is shared with them automatically.'
    : board === 'daily'
      ? 'The same seeded sky for everyone. One best run per player per day.'
      : board === 'weekly'
        ? 'Your best run this week, across Free Climb and Daily Ascent.'
        : 'Your best run ever, across Free Climb and Daily Ascent.';
  return `
  <div class="page-head ranks-head">
    <div>
      <span class="mini-label">Community boards</span>
      <h1 class="page-title">The sky keeps <span class="gradient-text">score.</span></h1>
      <p class="page-sub">Real submitted runs on a shared board. Daily runs use one identical seed; the server sanity-checks every score. Local-only scores are never shown as global.</p>
    </div>
    <div class="page-actions">
      <button class="btn btn-ghost btn-sm" data-action="add-rival">${icon('users')} Add rival</button>
      <button class="btn btn-primary btn-sm" data-action="quickplay">${icon('play')} Climb</button>
    </div>
  </div>

  <div class="ranks-toolbar">
    <div class="segmented" role="tablist" aria-label="Board period">
      <button role="tab" aria-selected="${board === 'daily'}" class="seg ${board === 'daily' ? 'is-active' : ''}" data-action="ranks-tab" data-board="daily">Today</button>
      <button role="tab" aria-selected="${board === 'weekly'}" class="seg ${board === 'weekly' ? 'is-active' : ''}" data-action="ranks-tab" data-board="weekly">This week</button>
      <button role="tab" aria-selected="${board === 'alltime'}" class="seg ${board === 'alltime' ? 'is-active' : ''}" data-action="ranks-tab" data-board="alltime">All time</button>
    </div>
    <button class="btn ${friends ? 'btn-primary' : 'btn-ghost'} btn-sm ranks-friends-btn" data-action="ranks-friends" aria-pressed="${friends}">${icon('users')} Rivals only</button>
    <span class="ranks-board-label">${icon('compass')} ${labels[board]}</span>
  </div>

  <div class="ranks-layout">
    <section class="panel glass ranks-panel" aria-live="polite">
      <div class="ranks-panel-head">
        <div><span class="mini-label">${friends ? 'Rivals' : 'Global'}</span><h2>${esc(board === 'daily' ? 'Today’s ascent' : board === 'weekly' ? 'This week’s light' : 'The highest lights')}</h2><p>${boardCopy}</p></div>
        <span class="status-pill ${status === 'offline' ? 'status-warm' : status === 'loading' ? 'status-neutral' : ''}">${status === 'ready' ? 'Live' : status === 'offline' ? 'Offline' : 'Loading'}</span>
      </div>
      ${status === 'loading' ? `
        <ul class="rank-list rank-skeleton">${Array.from({ length: 6 }).map((_, i) => `<li class="rank-row"><span class="rank-num">#${i + 1}</span><div class="rank-who"><strong></strong><span></span></div><span class="rank-height"></span><span class="rank-score"></span></li>`).join('')}</ul>
      ` : status === 'offline' ? `
        <div class="ranks-offline">
          <span class="offline-icon">${icon('wave')}</span>
          <h3>${opts.error === 'community_off' ? 'Community boards are off.' : 'Community boards are offline.'}</h3>
          <p>${opts.error === 'community_off'
            ? 'You chose to keep community features off. Nothing is being uploaded, and no local score is shown as a global one.'
            : 'This copy of ZENITH cannot reach its community server, so it is not showing a global board. Nothing local is being dressed up as global.'}</p>
          <p class="fine-print">Your own records on this device are below.${opts.error === 'community_off' ? ' You can turn community back on in Settings → Privacy & ads.' : ' On zenithic.app the live board is connected.'}</p>
          ${localRecords(save)}
          <button class="btn btn-ghost btn-sm" data-action="${opts.error === 'community_off' ? 'settings' : 'ranks-refresh'}">${icon(opts.error === 'community_off' ? 'settings' : 'refresh')} ${opts.error === 'community_off' ? 'Open settings' : 'Try again'}</button>
        </div>
      ` : entries.length ? `
        <ul class="rank-list">${entries.map((entry) => rankRow(entry, save, mine)).join('')}</ul>
      ` : `
        <div class="ranks-empty">
          <span>${icon(friends ? 'users' : 'trophy')}</span>
          <h3>${friends ? 'No rivals yet.' : 'No runs on this board yet.'}</h3>
          <p>${friends ? 'Add a friend’s Sky ID and their best runs will appear here beside yours.' : 'Be the first light on this board. Any finished run enters automatically.'}</p>
          <button class="btn btn-primary btn-sm" data-action="${friends ? 'add-rival' : 'quickplay'}">${friends ? `${icon('plus')} Add a rival` : `${icon('play')} Climb first`}</button>
        </div>
      `}
      <p class="ranks-note">${icon('shield')} Runs are sanity-checked server-side. Because the game runs in your browser, a board entry is a submitted result, not a cryptographic proof of play. Daily boards use the same seed for everyone.</p>
    </section>

    <aside class="ranks-side">
      <section class="panel glass ranks-me">
        <span class="mini-label">Your standing</span>
        ${me
          ? `<div class="ranks-me-rank">#${fmt(me.rank)}</div><p>of ${fmt(me.total)} on this board</p><div class="ranks-me-stats"><span>${fmt(me.height)} m</span><span>${fmt(me.score)} score</span></div>`
          : `<div class="ranks-me-empty">${icon('star')}<p>${save.cloud?.id ? 'No run on this board yet. Finish one to enter.' : 'Your Sky ID is created with your first finished run.'}</p></div>`}
        <button class="btn btn-ghost btn-sm w-full" data-action="profile">${icon('users')} Profile & Sky ID</button>
      </section>

      <section class="panel glass ranks-id">
        <span class="mini-label">Your Sky ID</span>
        <p class="sky-id-value">${save.cloud?.id ? esc(save.cloud.id) : 'Not created yet'}</p>
        ${save.cloud?.id ? `<button class="btn btn-ghost btn-sm w-full" data-action="copy-sky-code">${icon('copy')} Copy Sky ID</button>` : `<p class="fine-print">It is a random code, not an email address. Share it only with people you want on your rivals list.</p>`}
        <p class="fine-print">Rivals: ${(save.friends || []).length} · stored on this device · no notifications.</p>
        <button class="btn btn-quiet btn-sm w-full" data-action="add-rival">${icon('plus')} Add a rival</button>
      </section>

      <section class="panel glass ranks-fair">
        <span class="mini-label">Fair play</span>
        <ul class="info-list">
          <li>${icon('sun')}<div><strong>One shared daily sky</strong><span>Everyone climbs the same seed and weather.</span></div></li>
          <li>${icon('shield')}<div><strong>No paid scores</strong><span>Cosmetics never change physics or score.</span></div></li>
          <li>${icon('eye')}<div><strong>Optional</strong><span>Turn community boards off in Settings → Privacy & ads.</span></div></li>
        </ul>
      </section>
    </aside>
  </div>`;
}

export function rivalView(save) {
  const friends = save.friends || [];
  return `
  <div class="modal-head">
    <span class="mini-label">Rivals</span>
    <h2 id="modal-title">Add a little company.</h2>
    <p>Ask a friend for their Sky ID — a short code shown in their profile. The community server checks that the ID exists before it is added.</p>
  </div>
  <div class="rival-add">
    <label class="mini-label" for="rival-code">Friend’s Sky ID</label>
    <div class="rival-add-row">
      <input id="rival-code" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="10" placeholder="e.g. 4f2a91c0de">
      <button class="btn btn-primary" data-action="add-rival-confirm">${icon('plus')} Add</button>
    </div>
    <p class="fine-print">Ten letters or numbers. The rivals list stays on this device. Adding a rival does not notify them or share your runs with them.</p>
  </div>
  <div class="rival-list-block">
    <div class="section-head"><div><span class="mini-label">Your rivals</span><h3>${friends.length} added</h3></div></div>
    ${friends.length
      ? `<ul class="rival-list">${friends.map((id) => `<li><span class="rival-id">${esc(id)}</span><button class="icon-btn" data-action="remove-rival" data-id="${esc(id)}" aria-label="Remove rival ${esc(id)}">${icon('close')}</button></li>`).join('')}</ul>`
      : '<p class="empty-note">No rivals yet. The sky is wide; add someone.</p>'}
  </div>
  <div class="modal-foot-actions">
    <button class="btn btn-ghost" data-action="open-ranks">${icon('trophy')} Back to the boards</button>
  </div>`;
}

/* ================================================================== */
/* Profile, titles, collections, inventory                            */
/* ================================================================== */

export function profileView(save, opts = {}) {
  const li = levelInfo(save.xp);
  const title = activeTitle(save);
  const cloud = save.cloud;
  const inventoryCount = (save.owned || []).length;
  const collectionCards = COLLECTIONS.map((collection) => {
    const state = collectionState(save, collection);
    const pct = state.total ? Math.round((state.owned / state.total) * 100) : 0;
    return `
    <article class="collection-card ${state.complete ? 'is-complete' : ''}">
      <div class="collection-head"><span class="collection-icon">${icon(collection.group === 'trail' ? 'sparkles' : collection.group === 'comet' ? 'meteor' : 'eclipse')}</span><div><strong>${esc(collection.name)}</strong><span>${state.owned} / ${state.total} owned</span></div><em>${pct}%</em></div>
      <p>${esc(collection.desc)}</p>
      <div class="collection-progress"><span style="width:${pct}%"></span></div>
      <div class="collection-foot">
        ${rewardChips(collection.reward)}
        ${state.claimed
          ? `<span class="collection-done">${icon('check')} Claimed</span>`
          : state.complete
            ? `<button class="btn btn-primary btn-xs" data-action="claim-collection" data-id="${collection.id}">${icon('gift')} Claim</button>`
            : `<span class="fine-print">${state.total - state.owned} to find</span>`}
      </div>
    </article>`;
  }).join('');
  const titleCards = TITLES.map((t) => {
    const unlocked = titleUnlocked(save, t);
    const active = title.id === t.id;
    return `<button class="title-chip ${active ? 'is-active' : ''} ${unlocked ? 'is-unlocked' : 'is-locked'}" data-action="select-title" data-id="${t.id}" ${unlocked ? '' : 'disabled'} aria-pressed="${active}">
      <strong>${esc(t.name)}</strong>
      <span>${unlocked ? (active ? 'Wearing' : 'Wear') : esc(t.desc)}</span>
    </button>`;
  }).join('');
  return `
  <div class="modal-head profile-modal-head">
    <span class="mini-label">Your profile</span>
    <h2 id="modal-title">${esc(save.profile.name)}</h2>
    <p>${esc(title.name)} · Level ${li.level}. Everything here is earned or chosen — never bought with an advantage.</p>
  </div>

  <div class="profile-modal-grid">
    <section class="profile-identity panel glass">
      <div class="profile-avatar">${icon('comet')}<span>Lv ${li.level}</span></div>
      <div class="profile-name-block">
        <label class="mini-label" for="profile-name">Display name</label>
        <div class="profile-name-row">
          <input id="profile-name" type="text" maxlength="18" autocomplete="nickname" spellcheck="false" value="${esc(save.profile.name)}">
          <button class="btn btn-primary btn-sm" data-action="save-profile">Save</button>
        </div>
        <p class="fine-print">Shown on community boards. 2–18 characters. You can change it any time.</p>
      </div>
      <div class="profile-xp">
        <div class="progress-label"><span>${compact(li.into)} / ${compact(li.need)} XP</span><span>${Math.round(li.pct * 100)}%</span></div>
        <div class="progress"><span style="width:${Math.round(li.pct * 100)}%"></span></div>
      </div>
      <div class="profile-skyid">
        <span class="mini-label">Sky ID</span>
        <code>${cloud?.id ? esc(cloud.id) : 'Created with your first finished run'}</code>
        <div class="profile-skyid-actions">
          ${cloud?.id ? `<button class="btn btn-ghost btn-xs" data-action="copy-sky-code">${icon('copy')} Copy</button>` : ''}
          <button class="btn btn-ghost btn-xs" data-action="open-ranks">${icon('trophy')} Boards</button>
          <button class="btn btn-ghost btn-xs" data-action="sync-purchases">${icon('refresh')} Sync purchases</button>
        </div>
      </div>
    </section>

    <section class="profile-stats-panel panel glass">
      <span class="mini-label">The record</span>
      <div class="profile-stat-grid">
        <div><span>Best climb</span><strong>${fmt(save.stats.bestHeight)} m</strong></div>
        <div><span>Runs</span><strong>${fmt(save.stats.runs)}</strong></div>
        <div><span>Stars</span><strong>${fmt(save.stats.totalStars)}</strong></div>
        <div><span>Perfects</span><strong>${fmt(save.stats.totalPerfects)}</strong></div>
        <div><span>Constellations</span><strong>${fmt(save.stats.constellations)}</strong></div>
        <div><span>Daily streak</span><strong>${fmt(save.stats.dailyStreak)}</strong></div>
      </div>
      <div class="profile-inventory-row">
        <div><span class="mini-label">Inventory</span><strong>${inventoryCount} pieces kept</strong></div>
        <button class="btn btn-ghost btn-sm" data-action="inventory">${icon('bag')} Open</button>
      </div>
    </section>
  </div>

  <section class="profile-section">
    <div class="section-head"><div><span class="mini-label">Titles</span><h3>How the sky knows you</h3></div><span class="section-note">${TITLES.filter((t) => titleUnlocked(save, t)).length} / ${TITLES.length} unlocked</span></div>
    <div class="title-grid">${titleCards}</div>
  </section>

  <section class="profile-section">
    <div class="section-head"><div><span class="mini-label">Collections</span><h3>The sets worth completing</h3></div><span class="section-note">${COLLECTIONS.filter((c) => collectionState(save, c).claimed).length} claimed</span></div>
    <div class="collection-grid">${collectionCards}</div>
    <p class="fine-print">Premium mythic pieces are optional and never required for a collection reward.</p>
  </section>

  <div class="modal-foot-actions">
    <button class="btn btn-ghost" data-action="missions" data-kind="weekly">${icon('trophy')} Weekly missions</button>
    <button class="btn btn-ghost" data-action="settings">${icon('settings')} Settings</button>
  </div>`;
}

export function inventoryView(save, opts = {}) {
  const group = opts.group || 'trail';
  const meta = COSMETIC_GROUPS.find((g) => g.id === group) || COSMETIC_GROUPS[0];
  const owned = meta.items.filter((item) => save.owned.includes(`${group}:${item.id}`));
  const equippedId = save.equipped[group];
  return `
  <div class="modal-head">
    <span class="mini-label">Inventory</span>
    <h2 id="modal-title">Everything you carry.</h2>
    <p>${save.owned.length} pieces kept across trails, comets and skies. Equip anything you own; nothing here was random.</p>
  </div>
  <div class="segmented inventory-tabs" role="tablist" aria-label="Inventory type">
    ${COSMETIC_GROUPS.map((g) => `<button role="tab" aria-selected="${g.id === group}" class="seg ${g.id === group ? 'is-active' : ''}" data-action="inventory-tab" data-group="${g.id}">${esc(g.label)} <em>${g.items.filter((i) => save.owned.includes(`${g.id}:${i.id}`)).length}</em></button>`).join('')}
  </div>
  <div class="inventory-grid">
    ${owned.length ? owned.map((item) => {
      const key = `${group}:${item.id}`;
      const equipped = equippedId === item.id;
      return `
      <article class="inventory-card ${equipped ? 'is-equipped' : ''} ${rarityClass(item.rarity)}">
        <div class="inventory-art"><canvas data-cosprev="${key}" width="260" height="120" aria-hidden="true"></canvas><span class="rarity-tag">${esc(item.rarity)}</span>${Number(item.premiumPrice) > 0 ? `<span class="source-tag source-premium">${icon('crown')} Premium</span>` : ''}</div>
        <div class="inventory-copy">
          <strong>${esc(item.name)}</strong>
          <button class="btn ${equipped ? 'btn-quiet' : 'btn-ghost'} btn-xs" data-action="cosmetic" data-key="${key}" ${equipped ? 'disabled' : ''}>${equipped ? `${icon('check')} Equipped` : 'Equip'}</button>
        </div>
      </article>`;
    }).join('') : `<div class="inventory-empty">${icon('bag')}<p>Nothing owned in this group yet. Find it in the Midnight Store or the sky.</p><button class="btn btn-primary btn-sm" data-action="nav-store">Visit the store</button></div>`}
  </div>
  <div class="modal-foot-actions">
    <button class="btn btn-ghost" data-action="nav-store">${icon('bag')} Midnight Store</button>
    <button class="btn btn-ghost" data-action="profile">${icon('users')} Profile</button>
  </div>`;
}

/* ================================================================== */
/* Purchase confirmation & challenges                                 */
/* ================================================================== */

export function purchaseView(o) {
  const product = o.product;
  const items = (product.items || []).map((key) => COSMETICS_BY_KEY.get(key)).filter(Boolean);
  return `
  <div class="modal-head purchase-head">
    <span class="mini-label">Secure checkout</span>
    <h2 id="modal-title">${esc(product.name)}</h2>
    <p>${product.kind === 'bundle' ? 'Three mythic pieces, one purchase.' : 'One mythic cosmetic, kept forever.'} Cosmetic only — never physics, score or rewards.</p>
  </div>
  <div class="purchase-grid">
    <div class="purchase-art-grid">
      ${items.map((item) => `<div class="purchase-art"><canvas data-cosprev="${item.key}" width="320" height="180" aria-hidden="true"></canvas><span>${esc(item.name)}</span><em>${esc(item.rarity)}</em></div>`).join('')}
    </div>
    <aside class="purchase-summary">
      <span class="mini-label">One-time purchase</span>
      <div class="purchase-price"><strong>${money(product.price)}</strong>${product.compareAt ? `<s>${money(product.compareAt)}</s>` : ''}</div>
      <ul class="purchase-list">
        ${items.map((item) => `<li>${icon('check')} ${esc(item.name)}</li>`).join('')}
        <li>${icon('check')} Kept on your Sky ID</li>
        <li>${icon('check')} No subscription</li>
        <li>${icon('check')} No gameplay advantage</li>
      </ul>
      ${o.ready
        ? `<button class="btn btn-gold w-full" data-action="purchase-confirm" data-sku="${esc(o.sku)}" autofocus>${icon('crown')} Continue to secure checkout</button>
           <p class="fine-print">You will finish payment in the provider's secure page. ZENITH never sees your card details. The item unlocks only after the provider confirms payment - return in this same browser so the verified purchase can reach this save.</p>`
        : `<button class="btn btn-quiet w-full" disabled>${icon('lock')} Checkout not connected</button>
           <p class="alias-notice">${icon('info')} ${esc(o.reason || 'Checkout is not connected in this build. Nothing can be charged.')}</p>`}
      <button class="btn btn-ghost btn-sm w-full" data-action="close-modal">Not now</button>
    </aside>
  </div>
  <p class="fine-print purchase-terms">By continuing you agree to the <a href="terms.html#payments" target="_blank" rel="noopener">payment terms</a>. Prices are in ${esc(CONFIG.premium?.currency || 'USD')}. Refunds follow the provider’s policy; this is a digital cosmetic delivered instantly after verification.</p>`;
}

export function challengeView(challenge) {
  return `
  <div class="modal-head challenge-head">
    <span class="mini-label">A challenge from the sky</span>
    <h2 id="modal-title">${esc(challenge.name)} climbed ${fmt(challenge.height)} m.</h2>
    <p>${esc(titleName(challenge.title))} set this run on a fixed seed. Beat the height or the score — the same stars will be waiting.</p>
  </div>
  <div class="challenge-vs">
    <div class="challenge-target">
      <span>Their height</span>
      <strong>${fmt(challenge.height)} <em>m</em></strong>
    </div>
    <div class="challenge-target">
      <span>Their score</span>
      <strong>${fmt(challenge.score)}</strong>
    </div>
    <div class="challenge-target">
      <span>Mode</span>
      <strong>${challenge.mode === 'daily' ? 'Daily' : 'Free'}</strong>
    </div>
  </div>
  <div class="challenge-note">${icon('compass')} <p>The same seed, the same stars. Challenge runs count for XP and missions, but not for community boards.</p></div>
  <div class="modal-foot-actions">
    <button class="btn btn-primary btn-lg" data-action="start-challenge">${icon('play')} Beat this run</button>
    <button class="btn btn-ghost" data-action="close-modal">Later</button>
  </div>
  <p class="fine-print">No account needed. The challenge link carries only the seed and the result, not your save.</p>`;
}
