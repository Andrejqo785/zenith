/* ============================================================
   ZENITH — interactions, economy, modals & monetization
   The app layer's verbs. Every handler is bound to App.prototype.
   ============================================================ */

import { save } from './save.js';
import { CONFIG, SITE } from './config.js';
import {
  UPGRADES, ACHIEVEMENTS, DAILY_MILESTONES,
  levelInfo, titleForLevel, levelUpReward, cosmeticByKey,
} from './data.js';
import {
  $, $$, fmt, compact, clamp, dateKey, yesterdayKey, dailyNumber,
  formatCountdown, msUntilMidnight, copyText, downloadBlob, vibrate,
} from './util.js';
import {
  dailyView, resultView, shareView, howtoView, settingsView, walletView,
  confirmView, dailyModifierForDate, dailySeed, streakValue,
} from './views.js';
import { drawShareCard } from './previews.js';

const AUDIO_TONES = { gold: 'sparkles', prism: 'gem', mint: 'check', rose: 'alert' };

export const actionMethods = {
  /* ================================================================== */
  /* shell: modals, toasts, consent, ads                                */
  /* ================================================================== */

  onAction(name, el) {
    const aliases = { 'how-to': 'howto' };
    const camel = aliases[name] || String(name).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const fn = actionMethods[camel] || actionMethods[name];
    if (typeof fn === 'function' && fn !== actionMethods.onAction) {
      fn.call(this, el);
    } else {
      console.warn('Unknown ZENITH action', name);
    }
  },

  openModal(html, opts = {}) {
    const root = this.dom?.modalRoot || $('#modal-root');
    const shell = this.dom?.modalShell || $('#modal-shell');
    const content = this.dom?.modalContent || $('#modal-content');
    if (!root || !shell || !content) return;
    this._focusBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    content.innerHTML = html;
    shell.classList.toggle('is-wide', !!opts.wide);
    root.hidden = false;
    this.modalName = opts.name || 'modal';
    document.body.classList.add('no-scroll');
    const close = shell.querySelector('.modal-x');
    if (close) close.hidden = opts.closeable === false;
    requestAnimationFrame(() => {
      const target =
        content.querySelector('[autofocus]') ||
        content.querySelector('button:not([disabled]):not([hidden]), a[href], input:not([type="hidden"]), textarea') ||
        close;
      target?.focus?.({ preventScroll: true });
    });
    this.audio?.ui?.();
  },

  closeModal() {
    if (!this.dom?.modalRoot || this.dom.modalRoot.hidden) return;

    if (this.modalName === 'share') {
      const back = this._shareReturn;
      this._shareReturn = null;
      this.hardCloseModal();
      if (back === 'result' && this.lastResult) {
        this.showResults(this.lastResult, this.runSummary);
      } else if (back === 'daily') {
        this.openDaily();
      } else if (this.gameActive) {
        this.leaveGame();
      }
      return;
    }

    if (this.modalName === 'result') {
      // Never discard an uncommitted ascent just because a veil or X was clicked.
      if (!this.runCommitted && this.pendingResult) {
        this.runSummary = this.commitRun(this.pendingResult);
        this.runCommitted = true;
        const extra = [];
        if (this.runSummary.levelUps?.length) extra.push(`Level ${this.runSummary.level}`);
        if (this.runSummary.achievements?.length) {
          extra.push(`${this.runSummary.achievements.length} achievement${this.runSummary.achievements.length === 1 ? '' : 's'}`);
        }
        this.toast(
          'Light kept',
          extra.length ? `${extra.join(' · ')} saved with your dust.` : 'Your dust and prisms were saved.',
          'gold'
        );
      }
      this.hardCloseModal();
      if (this.gameActive) this.leaveGame();
      return;
    }

    if (this.modalName === 'confirm') this._pendingConfirm = null;
    this.hardCloseModal();
    if (!this.gameActive) document.body.classList.remove('no-scroll');
    const previous = this._focusBeforeModal;
    this._focusBeforeModal = null;
    if (previous && previous.isConnected) previous.focus?.({ preventScroll: true });
  },

  hardCloseModal() {
    const root = this.dom?.modalRoot || $('#modal-root');
    const content = this.dom?.modalContent || $('#modal-content');
    const shell = this.dom?.modalShell || $('#modal-shell');
    if (root) root.hidden = true;
    if (content) content.innerHTML = '';
    if (shell) shell.classList.remove('is-wide');
    if (this.modalName === 'confirm') this._pendingConfirm = null;
    this.modalName = null;
    if (!this.gameActive && ($('#consent-layer')?.hidden ?? true)) {
      document.body.classList.remove('no-scroll');
    }
  },

  confirm(opts) {
    this._pendingConfirm = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    this.openModal(confirmView({
      kicker: opts.kicker,
      title: opts.title,
      body: opts.body,
      confirmLabel: opts.confirmLabel || 'Continue',
      cancelLabel: opts.cancelLabel || 'Not yet',
      confirmAction: 'confirm-yes',
      danger: opts.danger,
    }), { name: 'confirm' });
  },

  toast(title, detail = '', tone = 'gold') {
    const stack = this.dom?.toasts || $('#toasts');
    if (!stack) return;
    const node = document.createElement('div');
    node.className = `toast tone-${tone}`;
    node.setAttribute('role', 'status');
    node.innerHTML = `
      <span class="toast-ico"><svg class="ico" aria-hidden="true"><use href="#i-${AUDIO_TONES[tone] || 'sparkles'}"></use></svg></span>
      <span class="toast-copy"><strong></strong><span></span></span>`;
    node.querySelector('strong').textContent = title;
    node.querySelector('.toast-copy span').textContent = detail;
    stack.appendChild(node);
    while (stack.children.length > 4) stack.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('is-out');
      setTimeout(() => node.remove(), 320);
    }, 3700);
  },

  clearToasts() {
    const stack = this.dom?.toasts || $('#toasts');
    if (stack) stack.replaceChildren();
  },

  adsAllowed() {
    if (!CONFIG.ads.enabled) return false;
    if (!CONFIG.ads.consentRequired) return true;
    return this.save.data.settings.consent === 'ads';
  },

  openConsent(fromSettings = false) {
    const layer = this.dom?.consent || $('#consent-layer');
    if (!layer) return;
    this._consentFromSettings = fromSettings;
    layer.hidden = false;
    layer.innerHTML = `
      <div class="consent-card glass" role="dialog" aria-modal="true" aria-labelledby="consent-title">
        <div class="consent-head">
          <svg class="ico" aria-hidden="true"><use href="#i-shield"></use></svg>
          <div>
            <h2 id="consent-title">The sky, honestly funded.</h2>
            <p>ZENITH stays free through small sponsor moments and a few cosmetic-only premium pieces. You choose whether sponsor moments are allowed; the game is complete either way.</p>
          </div>
        </div>
        <ul class="consent-points">
          <li><svg class="ico" aria-hidden="true"><use href="#i-check"></use></svg><span><strong>Allow sponsor moments:</strong> a short house message may appear at result screens. Never during play.</span></li>
          <li><svg class="ico" aria-hidden="true"><use href="#i-check"></use></svg><span><strong>Essential only:</strong> no ads, no ad partners, no difference in the game or rewards.</span></li>
          <li><svg class="ico" aria-hidden="true"><use href="#i-check"></use></svg><span>Progress stays on this device. We never sell your data.</span></li>
        </ul>
        <div class="consent-actions">
          <button class="btn btn-primary" data-action="consent-ads">Allow sponsor moments</button>
          <button class="btn btn-ghost" data-action="consent-essential">Essential only</button>
        </div>
        <p class="consent-foot">You can change this at any time in Settings. <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></p>
      </div>`;
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => layer.querySelector('.consent-actions .btn')?.focus({ preventScroll: true }));
  },

  consentAds() {
    this.save.data.settings.consent = 'ads';
    this.save.changed();
    this.closeConsent();
    this.toast('Sponsor moments allowed', 'Thank you. A short message may appear after a run.', 'mint');
    this.initAdsenseSlots();
    this.refreshOpenSettings();
  },

  consentEssential() {
    this.save.data.settings.consent = 'essential';
    this.save.changed();
    this.closeConsent();
    this.toast('Essential only', 'No ads will be loaded. The sky is unchanged.', 'mint');
    this.refreshOpenSettings();
  },

  closeConsent() {
    const layer = this.dom?.consent || $('#consent-layer');
    if (layer) {
      layer.hidden = true;
      layer.innerHTML = '';
    }
    if (!this.gameActive && this.dom?.modalRoot?.hidden) document.body.classList.remove('no-scroll');
  },

  refreshOpenSettings() {
    if (this.modalName !== 'settings') return;
    const previous = this.modalName;
    const html = settingsView(this.save.data);
    this.openModal(html, { name: previous });
  },

  showRewardedAd(onComplete) {
    if (!this.adsAllowed()) {
      if (!this.save.data.settings.consent) {
        this.openConsent(this.modalName === 'settings');
      } else {
        this.toast('Sponsor moments are off', 'You can allow them in Settings → Privacy & ads.', 'rose');
      }
      return false;
    }
    const layer = this.dom?.adLayer || $('#ad-layer');
    const body = $('#ad-body');
    const actions = $('#ad-actions');
    if (!layer || !body || !actions) return false;
    const seconds = Math.max(1, Number(CONFIG.ads.rewardedSeconds) || 5);
    let remaining = seconds;
    layer.hidden = false;
    const label = $('#ad-label');
    const timer = $('#ad-timer');
    if (label) label.textContent = CONFIG.ads.provider === 'adsense' && CONFIG.ads.adsenseClient ? 'Sponsored moment' : 'From the Observatory';
    if (timer) timer.textContent = `${remaining}s`;
    body.innerHTML = `
      <div class="house-ad-body">
        <span class="house-ad-icon"><svg class="ico" aria-hidden="true"><use href="#i-sparkles"></use></svg></span>
        <div>
          <h3>This sky is free.</h3>
          <p>A short sponsor moment keeps ZENITH open for everyone — no paywalls, no loot boxes, no selling power.</p>
        </div>
      </div>
      <p class="fine-print">No tracking. A house message for ZENITH.</p>`;
    actions.innerHTML = `
      <button class="btn btn-primary w-full" data-action="finish-ad" id="ad-continue" disabled>Continue in ${remaining}…</button>
      <button class="btn btn-quiet btn-sm w-full" data-action="ad-cancel">Not now</button>`;
    this.adState = { remaining, onComplete, interval: null };
    const tick = () => {
      if (!this.adState) return;
      this.adState.remaining = remaining;
      if (timer) timer.textContent = remaining > 0 ? `${remaining}s` : 'Ready';
      const button = $('#ad-continue');
      if (button) {
        button.disabled = remaining > 0;
        button.textContent = remaining > 0 ? `Continue in ${remaining}…` : 'Continue';
      }
      if (remaining <= 0) {
        clearInterval(this.adState.interval);
        this.adState.interval = null;
      }
      remaining--;
    };
    tick();
    this.adState.interval = setInterval(tick, 1000);
    return true;
  },

  finishAd(success = true) {
    if (!this.adState) return;
    if (success && this.adState.remaining > 0) return;
    const { interval, onComplete } = this.adState;
    if (interval) clearInterval(interval);
    this.adState = null;
    const layer = this.dom?.adLayer || $('#ad-layer');
    if (layer) layer.hidden = true;
    if (success) onComplete?.();
  },

  initAdsenseSlots() {
    if (CONFIG.ads.provider !== 'adsense' || !CONFIG.ads.adsenseClient || !CONFIG.ads.adsenseSlot) return;
    if (!this.adsAllowed()) return;
    const slots = $$('[data-ad-slot]');
    if (!slots.length) return;
    if (!document.querySelector('script[data-adsbygoogle]')) {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
      script.dataset.adsbygoogle = 'true';
      script.crossOrigin = 'anonymous';
      script.setAttribute('data-ad-client', CONFIG.ads.adsenseClient);
      document.head.appendChild(script);
    }
    for (const slot of slots) {
      if (slot.dataset.adLoaded) continue;
      slot.dataset.adLoaded = 'true';
      slot.innerHTML = '';
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.dataset.adClient = CONFIG.ads.adsenseClient;
      ins.dataset.adSlot = CONFIG.ads.adsenseSlot;
      ins.dataset.adFormat = 'auto';
      ins.dataset.fullWidthResponsive = 'true';
      slot.appendChild(ins);
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (err) {
        console.warn('AdSense slot could not be filled yet.', err);
      }
    }
  },

  /* ================================================================== */
  /* run economy                                                        */
  /* ================================================================== */

  grantReward(reward) {
    if (!reward) return;
    const data = this.save.data;
    if (reward.dust) data.currencies.dust += Math.max(0, Math.round(reward.dust));
    if (reward.prisms) data.currencies.prisms += Math.max(0, Math.round(reward.prisms));
    if (reward.cosmetic && !data.owned.includes(reward.cosmetic)) data.owned.push(reward.cosmetic);
  },

  achievementValue(a) {
    const data = this.save.data;
    const map = {
      runs: data.stats.runs,
      bestHeight: data.stats.bestHeight,
      totalStars: data.stats.totalStars,
      totalPerfects: data.stats.totalPerfects,
      constellations: data.stats.constellations,
      bestStreak: data.stats.bestStreak,
      level: levelInfo(data.xp).level,
      owned: data.owned.length,
      prismsFound: data.stats.prismsFound,
      zenSeconds: data.stats.zenSeconds,
    };
    return map[a.metric] || 0;
  },

  checkAchievements() {
    const data = this.save.data;
    const earned = [];
    for (const a of ACHIEVEMENTS) {
      if (data.achievements.includes(a.id)) continue;
      if (this.achievementValue(a) < a.target) continue;
      data.achievements.push(a.id);
      this.grantReward(a.reward);
      earned.push(a);
    }
    return earned;
  },

  commitRun(result) {
    const data = this.save.data;
    const today = dateKey();
    const mode = result.mode;
    const record = data.records[mode] || (data.records[mode] = { score: 0, height: 0, date: null });
    const isBest = result.height > (record.height || 0);
    const dustAward = Math.max(0, Math.round(result.dust || 0));
    const prismAward = Math.max(0, Math.round(result.prisms || 0));

    data.currencies.dust += dustAward;
    data.currencies.prisms += prismAward;
    data.stats.runs += 1;
    data.stats.totalStars += Math.max(0, result.catches || 0);
    data.stats.totalPerfects += Math.max(0, result.perfects || 0);
    data.stats.constellations += Math.max(0, result.constellations || 0);
    data.stats.prismsFound += prismAward;
    data.stats.dustCollected += dustAward;
    data.stats.dustEarned += dustAward;
    data.stats.playSeconds += Math.max(0, result.duration || 0);
    if (mode === 'zen') data.stats.zenSeconds += Math.max(0, result.duration || 0);
    data.stats.maxCombo = Math.max(data.stats.maxCombo || 0, result.maxCombo || 0);
    data.stats.bestHeight = Math.max(data.stats.bestHeight || 0, result.height || 0);

    if (result.score > (record.score || 0) || result.height > (record.height || 0)) {
      record.score = Math.max(record.score || 0, result.score || 0);
      record.height = Math.max(record.height || 0, result.height || 0);
      record.date = today;
    }

    if (mode === 'daily') {
      const daily = data.daily;
      daily.bestHeight = Math.max(daily.bestHeight || 0, result.height || 0);
      daily.bestScore = Math.max(daily.bestScore || 0, result.score || 0);
      daily.completed = (daily.attempts || 0) >= CONFIG.dailyAttempts || daily.bestHeight >= CONFIG.dailyMinForStreak;
      if (result.height >= CONFIG.dailyMinForStreak && data.stats.lastDailyDate !== today) {
        if (data.stats.lastDailyDate === yesterdayKey(today)) data.stats.dailyStreak = (data.stats.dailyStreak || 0) + 1;
        else data.stats.dailyStreak = 1;
        data.stats.lastDailyDate = today;
        data.stats.bestStreak = Math.max(data.stats.bestStreak || 0, data.stats.dailyStreak);
        data.stats.dailiesPlayed = (data.stats.dailiesPlayed || 0) + 1;
      }
    }

    const meaningful = result.height >= 25 || result.duration >= 15 || result.catches >= 3;
    const modeXp = mode === 'daily' ? 1.25 : mode === 'zen' ? 0.5 : 1;
    const xpGain = meaningful
      ? Math.max(1, Math.round((12 + result.height * 0.06 + result.catches * 2 + result.perfects * 3 + result.constellations * 25) * modeXp))
      : 0;
    const previousLevel = levelInfo(data.xp).level;
    data.xp += xpGain;
    const nextInfo = levelInfo(data.xp);
    const levelUps = [];
    for (let lvl = previousLevel + 1; lvl <= nextInfo.level; lvl++) {
      const reward = levelUpReward(lvl);
      this.grantReward(reward);
      levelUps.push({ level: lvl, title: titleForLevel(lvl), reward });
    }

    data.history.unshift({
      mode,
      height: Math.round(result.height || 0),
      score: Math.round(result.score || 0),
      date: today,
      duration: Math.round(result.duration || 0),
      catches: Math.max(0, result.catches || 0),
      perfects: Math.max(0, result.perfects || 0),
      constellations: Math.max(0, result.constellations || 0),
      maxCombo: Math.max(0, result.maxCombo || 0),
    });
    data.history = data.history.slice(0, 40);

    const achievements = this.checkAchievements();
    this.save.changed();

    if (levelUps.length) this.audio?.levelUp?.();

    return {
      isBest,
      dustAward,
      prismAward,
      xpGain,
      levelUps,
      achievements,
      previousLevel,
      level: nextInfo.level,
    };
  },

  showResults(result, summary = this.runSummary || {}) {
    if (!result) return;
    const canRevive = !!result.canRevive && !this.runCommitted;
    const dustAward = summary?.dustAward ?? result.dust ?? 0;
    const hasDust = Math.round(dustAward) > 0;
    const canDouble = !canRevive && !this.doubled && hasDust && CONFIG.ads.enabled && this.adsAllowed();
    const opts = {
      result,
      isBest: !!summary?.isBest,
      canRevive,
      canDouble,
      doubleAd: CONFIG.ads.provider === 'house' || CONFIG.ads.provider === 'adsense',
      dustAward,
      prismAward: summary?.prismAward ?? result.prisms ?? 0,
      xp: summary?.xpGain || 0,
      levelUps: summary?.levelUps || [],
      achievements: summary?.achievements || [],
      dailyBest: result.mode === 'daily' ? this.save.data.daily.bestHeight : 0,
      dailyAttemptsLeft: Math.max(0, CONFIG.dailyAttempts - (this.save.data.daily.attempts || 0)),
      doubled: this.doubled,
    };
    this.openModal(resultView(opts), { name: 'result' });
  },

  endRun() {
    if (!this.pendingResult) return;
    if (!this.runCommitted) {
      this.runSummary = this.commitRun(this.pendingResult);
      this.runCommitted = true;
    }
    this.showResults(this.pendingResult, this.runSummary);
  },

  revive() {
    if (!this.pendingResult?.canRevive || !this.game?.revive?.()) {
      this.toast('The sky cannot catch you twice', 'Return home and begin a fresh ascent.', 'rose');
      return;
    }
    this.save.data.stats.revives = (this.save.data.stats.revives || 0) + 1;
    this.save.changed();
    this.pendingResult = null;
    this.runCommitted = false;
    this.doubled = false;
    this.hardCloseModal();
    document.body.classList.add('no-scroll');
    this.announce('A dawn rescue. Back in the sky.');
  },

  retryRun() {
    const mode = this.lastResult?.mode || 'free';
    const next = mode === 'daily' && (this.save.data.daily.attempts || 0) >= CONFIG.dailyAttempts ? 'free' : mode;
    this.startRun(next);
  },

  doubleDust() {
    if (this.doubled || !this.lastResult) return;
    if (!this.adsAllowed()) {
      if (!this.save.data.settings.consent) {
        this.openConsent(false);
        this.toast('One small choice', 'Choose “Allow sponsor moments” to double this run’s dust.', 'gold');
      } else {
        this.toast('Sponsor moments are off', 'You chose essential only. Every reward is still earned normally.', 'rose');
      }
      return;
    }
    const amount = Math.max(0, Math.round(this.lastResult.dust || 0));
    if (!amount) return;
    const opened = this.showRewardedAd(() => {
      this.save.data.currencies.dust += amount;
      this.save.data.stats.dustEarned += amount;
      this.save.data.stats.adsWatched = (this.save.data.stats.adsWatched || 0) + 1;
      this.doubled = true;
      if (this.runSummary) this.runSummary.dustAward = (this.runSummary.dustAward || 0) + amount;
      this.save.changed();
      this.toast('Dust doubled', `+${fmt(amount)} stardust added to your purse.`, 'gold');
      this.showResults(this.lastResult, this.runSummary);
    });
    if (!opened) console.info('Rewarded moment unavailable.');
  },
};

/* ================================================================== */
/* navigation & the daily sky                                         */
/* ================================================================== */

Object.assign(actionMethods, {
  quickplay() {
    this.startRun('free');
  },

  daily() {
    if (this.gameActive) this.leaveGame();
    this.openDaily();
  },

  openDaily() {
    this.save.ensureToday();
    const countdown = formatCountdown(msUntilMidnight());
    this.openModal(dailyView(this.save.data, { countdown }), { name: 'daily' });
  },

  startDaily() {
    this.hardCloseModal();
    this.startRun('daily');
  },

  claimMilestone(el) {
    const index = Number(el?.dataset?.index);
    const milestone = DAILY_MILESTONES[index];
    if (!milestone) return;
    if (this.save.data.daily.claimed.includes(index)) {
      this.toast('Already claimed', 'This marker has already been gathered.', 'rose');
      return;
    }
    if ((this.save.data.daily.bestHeight || 0) < milestone.height) {
      this.toast('Not there yet', `Reach ${fmt(milestone.height)} m in today's sky.`, 'rose');
      return;
    }
    this.save.data.daily.claimed.push(index);
    this.grantReward(milestone.reward);
    this.save.changed();
    this.audio?.pickup?.(milestone.reward.prisms ? 'prism' : 'dust');
    this.toast(`${fmt(milestone.height)} m milestone`, `${milestone.reward.prisms ? `${milestone.reward.prisms} prism` : `${fmt(milestone.reward.dust)} stardust`} collected.`, milestone.reward.prisms ? 'prism' : 'gold');
    this.openDaily();
  },

  howto() {
    this.openModal(howtoView(this.save.data), { name: 'howto', wide: true });
  },

  settings() {
    this.openModal(settingsView(this.save.data), { name: 'settings' });
  },

  wallet() {
    this.openModal(walletView(this.save.data), { name: 'wallet' });
  },

  home() {
    if (this.gameActive) {
      this.screenBeforeGame = 'home';
      this.leaveGame();
      this.navigate('home');
      return;
    }
    this.hardCloseModal();
    this.navigate('home');
  },

  pause() {
    this.pauseGame();
  },

  resume() {
    this.resumeGame();
  },

  quitRun() {
    if (this.game?.state === 'running' || this.game?.state === 'paused') {
      this.game.quit();
    } else if (this.game?.state === 'over') {
      this.endRun();
    }
  },

  mutegame() {
    this.toggleSound();
  },

  navStore() {
    if (this.adState) this.finishAd(false);
    this.navigate('store');
  },

  openGuide() {
    if (this.adState) this.finishAd(false);
    window.location.href = 'guide.html';
  },

  storePremium() {
    if (this.adState) this.finishAd(false);
    if (this.screen !== 'store') this.navigate('store');
    requestAnimationFrame(() => {
      document.querySelector('.premium-block')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  },

  /* ================================================================== */
  /* store                                                              */
  /* ================================================================== */

  storeTab(el) {
    const group = el?.dataset?.group;
    if (!['trail', 'comet', 'sky'].includes(group)) return;
    this.storeGroup = group;
    if (this.screen === 'store') {
      this.renderScreen('store');
      this.audio?.ui?.();
    } else {
      this.navigate('store');
    }
  },

  cosmetic(el) {
    const key = el?.dataset?.key;
    const item = cosmeticByKey(key);
    if (!item) return;
    const group = item.group;
    const data = this.save.data;
    const owned = data.owned.includes(key);
    const equipped = data.equipped[group] === item.id;
    if (equipped) return;

    if (!owned) {
      if (Number(item.premiumPrice) > 0) {
        this.toast('Premium cosmetic', `${item.name} is sold for money. Use its buy button in the store.`, 'rose');
        return;
      }
      const achievementOnly = item.source === 'achievement' && item.price === 0;
      if (achievementOnly) {
        this.toast('Earned, not sold', `${item.name} arrives through an achievement.`, 'rose');
        return;
      }
      const currency = item.currency === 'prism' ? 'prisms' : 'dust';
      const balance = data.currencies[currency];
      if (balance < item.price) {
        this.toast('Not enough light yet', `${item.name} costs ${fmt(item.price)} ${currency}. You have ${fmt(balance)}.`, 'rose');
        return;
      }
      data.currencies[currency] -= item.price;
      data.owned.push(key);
    }

    data.equipped[group] = item.id;
    const earned = this.checkAchievements();
    this.save.changed();
    this.audio?.pickup?.('prism');
    this.backdrop.setTheme(this.currentSky());
    this.renderScreen('store');
    this.renderChrome();
    if (owned) this.toast(`${item.name} equipped`, group === 'sky' ? 'The horizon has changed.' : 'It will follow your next ascent.', 'gold');
    else this.toast(`${item.name} is yours`, group === 'sky' ? 'A new horizon, kept forever.' : 'Bought once, worn forever.', 'gold');
    for (const a of earned) this.toast(`Achievement · ${a.name}`, a.desc, 'mint');
  },

  featured() {
    const key = this.featuredKey;
    if (!key) return;
    const group = key.split(':')[0];
    this.storeGroup = group;
    if (this.screen !== 'store') this.navigate('store');
    else this.hardCloseModal();
    requestAnimationFrame(() => {
      const card = document.querySelector(`[data-cos-key="${key}"]`);
      if (!card) return;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.animate?.(
        [
          { boxShadow: '0 0 0 0 rgba(255,210,125,0)' },
          { boxShadow: '0 0 0 2px rgba(255,210,125,0.55), 0 18px 44px rgba(0,0,0,0.4)' },
          { boxShadow: '0 0 0 0 rgba(255,210,125,0)' },
        ],
        { duration: 1600, easing: 'ease-out' },
      );
    });
  },

  upgrade(el) {
    const id = el?.dataset?.id;
    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade) return;
    const data = this.save.data;
    const level = data.upgrades[id] || 0;
    if (level >= upgrade.max) return;
    const cost = upgrade.costs[level];
    if (data.currencies.dust < cost) {
      this.toast('Not enough stardust', `${upgrade.name} needs ${fmt(cost)} dust. The sky still has motes to gather.`, 'rose');
      return;
    }
    data.currencies.dust -= cost;
    data.upgrades[id] = level + 1;
    this.save.changed();
    this.audio?.levelUp?.();
    this.renderScreen('lab');
    this.renderChrome();
    this.toast(`${upgrade.name} · ${level + 1}/${upgrade.max}`, upgrade.effect(level + 1), 'gold');
  },

  /* ================================================================== */
  /* premium cosmetics                                                  */
  /* ================================================================== */

  premiumProduct(sku) {
    if (!sku) return null;
    if (sku.startsWith('bundle:')) {
      const id = sku.slice(7);
      const bundle = (CONFIG.premium?.bundles || []).find((b) => b.id === id);
      if (!bundle) return null;
      return { kind: 'bundle', name: bundle.name, items: bundle.items.slice(), price: bundle.price };
    }
    const item = cosmeticByKey(sku);
    if (!item || !(Number(item.premiumPrice) > 0)) return null;
    return { kind: 'cosmetic', name: item.name, items: [sku], price: item.premiumPrice };
  },

  grantPremiumSku(sku, opts = {}) {
    const product = this.premiumProduct(sku);
    if (!product) return false;
    const data = this.save.data;
    const fresh = product.items.filter((key) => !data.owned.includes(key));
    if (!fresh.length) {
      if (!opts.silent) this.toast('Already in your collection', `${product.name} is already kept on this device.`, 'mint');
      return true;
    }
    data.owned.push(...fresh);
    const earned = this.checkAchievements();
    this.save.changed();
    if (this.screen === 'store') this.renderScreen('store');
    if (!opts.silent) {
      this.audio?.levelUp?.();
      this.toast(
        product.kind === 'bundle' ? `${product.name} unlocked` : `${product.name} is yours`,
        'Thank you. The look is kept on this device and travels with your save code.',
        'gold',
      );
      for (const a of earned) this.toast(`Achievement · ${a.name}`, a.desc, 'mint');
    }
    return true;
  },

  premiumCheckout(el) {
    const sku = el?.dataset?.sku;
    const product = this.premiumProduct(sku);
    if (!product) return;
    if (!CONFIG.premium?.enabled) {
      this.toast('Premium checkout is closed', 'The collection is not on sale right now. Nothing was charged.', 'rose');
      return;
    }
    const url = CONFIG.premium?.products?.[sku];
    if (!url) {
      this.toast('Checkout is almost ready', `${product.name} is not linked to a payment page yet. Nothing was charged.`, 'rose');
      return;
    }
    const popup = window.open(url, '_blank');
    if (!popup) {
      window.location.href = url;
      return;
    }
    try { popup.opener = null; } catch (_) {}
    this.toast('Secure checkout opened', `${product.name} · finish in the new tab, then return to the store.`, 'gold');
  },

  handlePurchaseReturn() {
    const param = CONFIG.premium?.successParam || 'purchase';
    const params = new URLSearchParams(location.search);
    const sku = params.get(param);
    if (!sku) return false;
    // Never unlock from a bare return link while the product has no real
    // checkout page configured. This keeps a forged ?purchase= from acting
    // as a free unlock before monetization is actually connected.
    if (!CONFIG.premium?.enabled || !CONFIG.premium?.products?.[sku]) return false;
    const granted = this.grantPremiumSku(sku);
    params.delete(param);
    const query = params.toString();
    const hash = location.hash || '#store';
    try {
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${hash}`);
    } catch (_) {}
    return granted;
  },

  /* ================================================================== */
  /* sharing                                                            */
  /* ================================================================== */

  shareCaption(result) {
    const where = result.mode === 'daily' ? `Daily Ascent #${dailyNumber()}` : result.mode === 'zen' ? 'Zen Drift' : 'Free Climb';
    return `${fmt(result.height)} m in ZENITH · ${where}. Score ${fmt(result.score)}. ${CONFIG.share.hashtag} ${CONFIG.share.url}`;
  },

  shareResult() {
    if (!this.lastResult) {
      this.toast('Nothing to share yet', 'Climb first, then send someone a small sky.', 'rose');
      return;
    }
    this._shareReturn = this.gameActive ? 'result' : null;
    const caption = this.shareCaption(this.lastResult);
    this.drawShareModal(this.lastResult, caption);
  },

  shareDaily() {
    const data = this.save.data;
    if (!data.daily.bestHeight) {
      this.toast('No daily result yet', 'Enter today’s sky to make a postcard.', 'rose');
      return;
    }
    const history =
      data.history.find((h) => h.mode === 'daily' && h.date === dateKey() && h.height === data.daily.bestHeight) ||
      data.history.find((h) => h.mode === 'daily' && h.date === dateKey());
    const result = {
      mode: 'daily',
      date: dateKey(),
      height: data.daily.bestHeight,
      score: data.daily.bestScore,
      catches: history?.catches || 0,
      perfects: history?.perfects || 0,
      constellations: history?.constellations || 0,
      maxCombo: history?.maxCombo || 0,
      seed: dailySeed(),
      duration: history?.duration || 0,
      layer: '',
    };
    this._shareReturn = 'daily';
    this.drawShareModal(result, this.shareCaption(result));
  },

  drawShareModal(result, caption) {
    this.lastShare = { result, caption };
    this.openModal(shareView({ caption }), { name: 'share', wide: true });
    requestAnimationFrame(() => {
      const canvas = $('#share-canvas');
      if (!canvas) return;
      drawShareCard(canvas, { save: this.save.data, result, mode: result.mode });
    });
  },

  async copyCaption() {
    if (!this.lastShare?.caption) return;
    const ok = await copyText(this.lastShare.caption);
    this.toast(ok ? 'Caption copied' : 'Could not copy', ok ? 'Paste it wherever you like.' : 'Select the caption and copy it manually.', ok ? 'mint' : 'rose');
  },

  async copyLink() {
    const ok = await copyText(CONFIG.share.url);
    this.toast(ok ? 'Link copied' : 'Could not copy', ok ? CONFIG.share.url : 'The address is zenithic.app.', ok ? 'mint' : 'rose');
  },

  async nativeShare() {
    const canvas = $('#share-canvas');
    if (!canvas || !this.lastShare) return;
    const caption = this.lastShare.caption;
    const blob = await this.canvasBlob(canvas);
    if (!blob) {
      const ok = await copyText(caption);
      this.toast(ok ? 'Caption copied' : 'Could not share', 'This browser cannot share files directly.', ok ? 'mint' : 'rose');
      return;
    }
    try {
      const file = new File([blob], `zenith-${Math.round(this.lastShare.result.height)}m.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'ZENITH — Swing Between Stars',
          text: caption,
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: 'ZENITH', text: caption, url: CONFIG.share.url });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.warn('Native share unavailable', err);
    }
    const ok = await copyText(caption);
    this.toast(ok ? 'Caption copied' : 'Share not available', ok ? 'The card can be saved with “Save card”.' : 'Try saving the card instead.', ok ? 'mint' : 'rose');
  },

  async downloadShare() {
    const canvas = $('#share-canvas');
    if (!canvas || !this.lastShare) return;
    const blob = await this.canvasBlob(canvas);
    if (!blob) {
      this.toast('Could not save card', 'Try a different browser or take a screenshot.', 'rose');
      return;
    }
    downloadBlob(blob, `zenith-${this.lastShare.result.mode}-${Math.round(this.lastShare.result.height)}m.png`);
    this.toast('Postcard saved', 'A small sky, now on your device.', 'mint');
  },

  canvasBlob(canvas) {
    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
      } catch (_) {
        resolve(null);
      }
    });
  },

  /* ================================================================== */
  /* settings, save transfer, confirmation                              */
  /* ================================================================== */

  adPrefs() {
    this.openConsent(true);
  },

  async exportSave() {
    const code = this.save.exportCode();
    const ok = await copyText(code);
    this.toast(ok ? 'Save code copied' : 'Could not copy', ok ? 'Keep it somewhere safe. Paste it in Import to restore.' : 'Use “Download” instead.', ok ? 'mint' : 'rose');
  },

  downloadSave() {
    const code = this.save.exportCode();
    downloadBlob(new Blob([code], { type: 'text/plain;charset=utf-8' }), `zenith-save-${dateKey()}.txt`);
    this.toast('Save downloaded', 'A portable copy of your sky.', 'mint');
  },

  async onSaveFile(input) {
    const file = input?.files?.[0];
    if (!file) return;
    try {
      if (file.size > 512 * 1024) {
        this.toast('That file is too large', 'A ZENITH save code is normally a few kilobytes.', 'rose');
        return;
      }
      const text = await file.text();
      const box = $('#save-import');
      const field = $('#save-import-text');
      if (box) box.hidden = false;
      if (field) field.value = text.trim();
      if (!text.trim().startsWith('ZEN1.')) {
        this.toast('Not a ZENITH save', 'Choose the .txt file made by Download, or paste its code instead.', 'rose');
        return;
      }
      this.importSave();
    } catch (err) {
      console.warn('Save file could not be read', err);
      this.toast('Could not read that file', 'Try copying the save code and pasting it instead.', 'rose');
    } finally {
      if (input) input.value = '';
    }
  },

  toggleImport() {
    const box = $('#save-import');
    if (!box) return;
    box.hidden = !box.hidden;
    if (!box.hidden) requestAnimationFrame(() => $('#save-import-text')?.focus());
  },

  importSave() {
    if (this.gameActive) {
      this.toast('Finish this ascent first', 'Save transfer waits until you are on the ground.', 'rose');
      return;
    }
    const text = $('#save-import-text')?.value?.trim();
    if (!text) {
      this.toast('Nothing to restore', 'Paste a ZEN1 save code or choose a file.', 'rose');
      return;
    }
    const ok = this.save.importCode(text);
    if (!ok) {
      this.toast('That code could not be read', 'Check that it begins with ZEN1. and is complete.', 'rose');
      return;
    }
    this.applySettings();
    this.syncChrome();
    this.renderChrome();
    this.renderHomeBindings();
    this.backdrop.setTheme(this.currentSky());
    this.openModal(settingsView(this.save.data), { name: 'settings' });
    this.toast('Sky restored', 'Your progress has been returned to this device.', 'mint');
  },

  resetSave() {
    const perform = () => {
      if (this.gameActive) {
        this.game.stop();
        this.gameActive = false;
        this.dom.gameScreen.hidden = true;
        this.dom.pause.hidden = true;
        document.body.classList.remove('game-active', 'no-scroll');
        this.dom.app.removeAttribute('aria-hidden');
      }
      this.save.reset();
      this.applySettings();
      this.screen = 'home';
      this.hardCloseModal();
      this.navigate('home');
      this.renderChrome();
      this.renderHomeBindings();
      this.toast('A fresh sky', 'Everything begins again. The dawn is still free.', 'mint');
    };
    this.confirm({
      kicker: 'A clean horizon',
      title: 'Start over completely?',
      body: 'This clears every run, cosmetic, prism and record stored on this device, including premium cosmetics. It cannot be undone. Export your save first if you might want it back.',
      confirmLabel: 'Erase everything',
      cancelLabel: 'Keep my sky',
      danger: true,
      onConfirm: perform,
    });
  },

  confirmYes() {
    const fn = this._pendingConfirm;
    this._pendingConfirm = null;
    this.hardCloseModal();
    if (fn) fn();
  },

  confirmNo() {
    this._pendingConfirm = null;
    this.closeModal();
  },

  adCancel() {
    this.finishAd(false);
  },

  /* ================================================================== */
  /* hooks called from the app shell                                    */
  /* ================================================================== */

  onReviveHooks() {
    this.announce('A dawn rescue. Back in the sky.');
  },
});

