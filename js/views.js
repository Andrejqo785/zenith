/* ============================================================
   ZENITH — view builders
   Pure HTML strings; the app layer owns state and actions.
   ============================================================ */

import {
  UPGRADES, ACHIEVEMENTS, TRAILS, COSMETIC_GROUPS,
  COSMETICS_BY_KEY, DAILY_MODIFIERS, DAILY_MILESTONES, GUIDE_STEPS,
  levelInfo, titleForLevel,
} from './data.js';
import { CONFIG } from './config.js';
import {
  fmt, compact, icon, escapeHtml as esc, formatDate, formatDuration,
  dateKey, yesterdayKey, clamp, RNG, dailyNumber,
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
  const nextTitle = li.level >= 75 ? null : titleForLevel(Math.min(75, li.level + 1));
  const totalUpgrades = UPGRADES.reduce((n, u) => n + (save.upgrades[u.id] || 0), 0);
  const maxUpgrades = UPGRADES.reduce((n, u) => n + u.max, 0);

  return `
  <div class="page-head lab-head">
    <div>
      <span class="mini-label">The Observatory</span>
      <h1 class="page-title">Shape your <span class="gradient-text">ascent.</span></h1>
      <p class="page-sub">Permanent attunements, earned light and the record of everywhere you have been.</p>
    </div>
    <div class="page-actions">
      <span class="level-badge level-badge-lg">${icon('level')} Lv ${li.level} · ${esc(titleForLevel(li.level))}</span>
    </div>
  </div>

  <div class="lab-grid">
    <div class="lab-main">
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
            <h2 class="profile-title">${esc(titleForLevel(li.level))}</h2>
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

function cosmeticCard(item, group, save) {
  const key = ownedKey(group, item.id);
  const owned = isOwned(save, key);
  const equipped = save.equipped[group] === item.id;
  const currency = item.currency === 'prism' ? 'prism' : 'dust';
  const premium = Number(item.premiumPrice) > 0;
  const achievementOnly = item.source === 'achievement' && !owned;
  let actionLabel;
  if (equipped) actionLabel = `${icon('check')} Equipped`;
  else if (owned) actionLabel = 'Equip';
  else if (premium) actionLabel = `${icon('crown')} ${money(item.premiumPrice)}`;
  else if (achievementOnly) actionLabel = `${icon('lock')} Achievement`;
  else actionLabel = `${currency === 'prism' ? icon('gem') : icon('dust')} ${fmt(item.price)}`;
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
  <article class="cos-card ${equipped ? 'is-equipped' : ''} ${owned ? 'is-owned' : ''} ${premium ? 'is-premium' : ''} ${rarityClass(item.rarity)}" data-cos-key="${key}">
    <div class="cos-art">
      <canvas class="cos-preview" data-cosprev="${key}" width="360" height="190" aria-hidden="true"></canvas>
      <span class="rarity-tag">${esc(item.rarity)}</span>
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
  const bundles = CONFIG.premium?.bundles || [];
  const productLinks = CONFIG.premium?.products || {};
  const productKeys = Object.keys(productLinks);
  const linked = productKeys.filter((key) => Boolean(productLinks[key])).length;
  const checkoutNote = !CONFIG.premium?.enabled
    ? 'Premium checkout is closed right now. Nothing can be charged.'
    : linked === 0
      ? 'Checkout is not connected yet. The buy buttons will explain — nothing can be charged.'
      : linked < productKeys.length
        ? 'Some pieces are not linked to checkout yet. A missing link never charges you.'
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
    </div>
  </div>

  <div class="store-toolbar">
    <div class="segmented" role="tablist" aria-label="Cosmetic type">
      ${COSMETIC_GROUPS.map((g) => `<button role="tab" aria-selected="${g.id === group}" class="seg ${g.id === group ? 'is-active' : ''}" data-action="store-tab" data-group="${g.id}">${icon(g.icon === 'trail' ? 'sparkles' : g.icon === 'comet' ? 'meteor' : 'eclipse')} ${esc(g.label)}</button>`).join('')}
    </div>
    <p class="store-hint">${icon('info')} Purchase once, keep forever. Equip from any card.</p>
  </div>

  <div class="cos-grid">
    ${items.map((item) => cosmeticCard(item, group, save)).join('')}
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
    <p class="fine-print premium-fine">Purchases are handled by our payment provider. Prices are one-time and shown in ${esc(CONFIG.premium?.currency || 'USD')}. A purchase unlocks on this browser and travels with your save code.</p>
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
    <p>Everything is stored on this device. No account, no cloud, no noise unless you ask for it.</p>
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
    ${switchRow('hints', 'Guided arcs', 'Show the dotted trajectory and flight hints.', save.settings.hints !== false)}
    ${switchRow('haptics', 'Touch feedback', 'A small pulse when a star catches.', save.settings.haptics !== false)}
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
    <span>ZENITH v1.1.0</span>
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
