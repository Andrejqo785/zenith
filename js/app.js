/* ============================================================
   ZENITH — application core
   Shell, routing, the run lifecycle and the living HUD.
   ============================================================ */

import { save } from './save.js';
import { CONFIG, SITE } from './config.js';
import { AudioEngine } from './audio.js';
import { Backdrop } from './backdrop.js';
import { PreviewStudio } from './previews.js';
import { ZenithGame } from './game.js';
import {
  SKIES, TRAILS, COMETS, UPGRADES, levelInfo, titleForLevel,
  layerFor, DAILY_MILESTONES, LOADING_TIPS, SKY_WHISPERS,
} from './data.js';
import {
  $, $$, fmt, compact, clamp, formatCountdown, msUntilMidnight,
  dateKey, dailyNumber, prefersReducedMotion,
} from './util.js';
import { dailyModifierForDate, dailySeed, streakValue, featuredCosmetic, labView, storeView, ranksView } from './views.js';
import { actionMethods } from './actions.js';
import { cloud } from './cloud.js';

export class App {
  constructor() {
    this.save = save;
    this.audio = new AudioEngine(save.data.settings);
    this.backdrop = new Backdrop($('#sky'));
    this.previews = new PreviewStudio();
    this.screen = 'home';
    this.storeGroup = 'trail';
    this.modalName = null;
    this.gameActive = false;
    this.game = null;
    this.pendingResult = null;
    this.lastResult = null;
    this.runCommitted = false;
    this.runSummary = null;
    this.doubled = false;
    this.adState = null;
    this._pendingConfirm = null;
    this._reopenSettings = false;
    this.cloudHealth = null;
    this.ranks = {
      board: 'daily',
      friends: false,
      status: 'loading',
      entries: [],
      me: null,
      date: dateKey(),
      week: null,
      error: null,
    };
    this._ranksRequest = 0;
    this.missionKind = 'daily';
    this.inventoryGroup = 'trail';
    this.dailyGhost = null;
    this.activeChallenge = null;
    this.checkoutReturning = false;
    this._lastHud = null;
    this._comboTimer = null;
    this._lightsKey = '';
    this._hopsKey = '';
    this._chainKey = '';
    this.ready = false;
    this._keyUnlock = () => this.audio.unlock().catch(() => {});
  }

  /* ------------------------------------------------------------------ */
  /* boot                                                               */
  /* ------------------------------------------------------------------ */

  init() {
    this.dom = {
      app: $('#app'),
      boot: $('#boot'),
      bootBar: $('#boot-progress'),
      bootTip: $('#boot-tip'),
      gameScreen: $('#game-screen'),
      gameCanvas: $('#game-canvas'),
      modalRoot: $('#modal-root'),
      modalShell: $('#modal-shell'),
      modalContent: $('#modal-content'),
      modalClose: $('.modal-x'),
      toasts: $('#toasts'),
      consent: $('#consent-layer'),
      adLayer: $('#ad-layer'),
      pause: $('#game-pause'),
      live: $('#live-region'),
    };
    this.hudEls = {};
    this.game = new ZenithGame(this.dom.gameCanvas, this.audio, {
      onHud: (hud) => this.onHud(hud),
      onHint: (hint) => this.onHint(hint),
      onGameOver: (result) => this.onGameOver(result),
      onLayer: (layer) => this.onLayer(layer),
      onConstellation: (info) => this.announce(`Constellation complete. ${info.count} woven.`),
      onRevive: () => this.announce('A dawn rescue. Back in the sky.'),
    });
    this.createScreens();
    this.bindEvents();
    this.applySettings();
    this.renderChrome();
    this.renderHomeBindings();
    this.syncYear();
    this.boot();
  }

  createScreens() {
    const labels = { lab: 'The Observatory', store: 'The Midnight Store', ranks: 'Community boards' };
    for (const name of ['lab', 'store', 'ranks']) {
      if (document.querySelector(`[data-screen="${name}"]`)) continue;
      const section = document.createElement('section');
      section.className = 'screen page';
      section.dataset.screen = name;
      section.setAttribute('aria-label', labels[name]);
      $('.screens').appendChild(section);
    }
  }

  async boot() {
    const tips = LOADING_TIPS;
    let tipIndex = Math.floor(Math.random() * tips.length);
    let progress = 16;
    const setProgress = (value) => {
      progress = Math.max(progress, value);
      if (this.dom.bootBar) this.dom.bootBar.style.width = `${progress}%`;
    };
    const tipTimer = setInterval(() => {
      tipIndex = (tipIndex + 1) % tips.length;
      if (this.dom.bootTip) this.dom.bootTip.textContent = tips[tipIndex];
      setProgress(progress + 4);
    }, 1100);
    setProgress(42);
    try {
      await Promise.race([
        document.fonts?.ready || Promise.resolve(),
        new Promise((resolve) => setTimeout(resolve, 1300)),
      ]);
      setProgress(100);
      clearInterval(tipTimer);
      this.dom.app.hidden = false;
      this.dom.app.removeAttribute('aria-hidden');
      document.body.classList.remove('is-booting');
      requestAnimationFrame(() => {
        this.dom.boot?.classList.add('is-done');
        setTimeout(() => {
          if (this.dom.boot) this.dom.boot.hidden = true;
        }, 900);
      });
      this.ready = true;
      this.focusScreen();
      this.updateCountdowns();
      this.handlePurchaseReturn();
      this.initCloud();
      const hash = (location.hash || '').replace('#', '');
      if (['lab', 'store', 'ranks'].includes(hash)) {
        this.navigate(hash, { replace: true });
      } else {
        this.previews.start();
      }
      this.save.onChange(() => this.onSaveChanged());
      this.updateCountdowns();
      setInterval(() => this.tickDaily(), 30000);
      setInterval(() => this.updateCountdowns(), 1000);
      // A background tab can miss midnight entirely. Check again the moment
      // the player comes back, so today's sky and milestones always exist.
      const refreshDay = () => {
        if (document.hidden) return;
        this.tickDaily();
        this.updateCountdowns();
      };
      document.addEventListener('visibilitychange', refreshDay);
      window.addEventListener('focus', refreshDay);
      this.handleLaunchParams();
      this.registerServiceWorker();
      if (CONFIG.debug) this.exposeDebugApi();
    } catch (err) {
      console.error('ZENITH boot failed', err);
      clearInterval(tipTimer);
      if (this.dom.bootTip) this.dom.bootTip.textContent = 'The sky is taking a little longer. Try refreshing.';
    }
  }

  async initCloud() {
    const health = await cloud.health(true);
    this.cloudHealth = health;
    if (this.screen === 'store' && !this.gameActive) this.renderScreen('store');
    // Entitlements are about purchases, not board sharing, so they still sync
    // when community boards are switched off.
    if (this.save.data.cloud) {
      const result = await cloud.syncEntitlements();
      if (result.ok) this.applyEntitlements(result.skus, { silent: true });
    }
    if (this.save.data.settings.community === false) return;
    if (this.save.data.settings.ghost !== false && this.cloudHealth?.ok) this.refreshDailyGhost();
  }

  applyEntitlements(skus, opts = {}) {
    if (!Array.isArray(skus) || !skus.length) return;
    let changed = false;
    for (const sku of skus) {
      if (this.grantPremiumSku(sku, { silent: true, skipRender: true })) changed = true;
    }
    if (changed) {
      this.save.changed();
      this.syncChrome();
      if (this.screen === 'store' && !this.gameActive) this.renderScreen('store');
      if (!opts.silent) this.toast('Purchases synced', 'Everything bought with this Sky ID is now on this device.', 'mint');
    }
  }

  async refreshDailyGhost() {
    if (this.save.data.settings.ghost === false || !this.cloudHealth?.ok) {
      this.dailyGhost = null;
      return;
    }
    const ghost = await cloud.ghostFor(dateKey());
    this.dailyGhost = ghost?.path?.length ? { date: dateKey(), ...ghost } : null;
  }

  async handlePurchaseReturn() {
    const params = new URLSearchParams(location.search);
    if (params.get('checkout') === 'cancel') {
      this.toast('Checkout cancelled', 'Nothing was charged. The sky is unchanged.', 'rose');
      params.delete('checkout');
      const query = params.toString();
      try {
        history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash || ''}`);
      } catch (_) {}
      return;
    }
    if (params.get('checkout') !== 'success') return;
    const sessionId = params.get('session_id');
    if (!sessionId) return;
    this.checkoutReturning = true;
    this.toast('Verifying purchase', 'Waiting for the payment provider to confirm.', 'prism');
    const result = await cloud.verifyCheckout(sessionId);
    this.checkoutReturning = false;
    params.delete('checkout');
    params.delete('session_id');
    const query = params.toString();
    try {
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}#store`);
    } catch (_) {}
    if (!result.ok) {
      const reason = result.offline
        ? 'The payment server could not be reached. Your payment is safe — open Profile → Sync purchases the moment you are back online.'
        : result.error === 'checkout_not_configured'
          ? 'Checkout verification is not configured in this build. Nothing was unlocked and no simulated purchase was applied.'
          : result.error === 'session_not_yours'
            ? 'That payment session belongs to a different Sky ID.'
            : 'The payment could not be verified yet. Try Profile → Sync purchases in a moment.';
      this.toast(result.offline ? 'Verification is offline' : 'Purchase not verified', reason, 'rose');
      return;
    }
    if (result.pending) {
      this.toast('Payment pending', 'The provider has not marked the payment as complete yet. Use Sync purchases once it settles.', 'gold');
      return;
    }
    if (result.granted?.length) {
      for (const sku of result.granted) this.grantPremiumSku(sku, { silent: true, skipRender: true });
      this.save.changed();
      this.syncChrome();
      this.navigate('store');
      this.audio?.levelUp?.();
      this.toast('Purchase complete', 'The provider confirmed payment. Your mythic piece is now owned.', 'gold');
    } else if (result.skus?.length) {
      this.applyEntitlements(result.skus, { silent: true });
      this.navigate('store');
      this.toast('Already kept', 'This purchase was already attached to your Sky ID.', 'mint');
    }
  }

  handleLaunchParams() {
    const params = new URLSearchParams(location.search);
    const open = params.get('open');
    const play = params.get('play');
    const challengeId = params.get('challenge');
    if (/^[a-f0-9]{10}$/.test(challengeId || '')) {
      setTimeout(() => {
        if (!this.gameActive) this.openChallenge(challengeId);
      }, 420);
      return;
    }
    if (open === 'daily') {
      setTimeout(() => {
        if (!this.gameActive) this.openDaily();
      }, 480);
      return;
    }
    if (['lab', 'store', 'ranks'].includes(open)) {
      setTimeout(() => {
        if (!this.gameActive) this.navigate(open);
      }, 360);
      return;
    }
    if (['free', 'daily', 'zen'].includes(play)) {
      const consentGate = CONFIG.ads.enabled && CONFIG.ads.consentRequired && !this.save.data.settings.consent;
      if (consentGate) return;
      setTimeout(() => {
        if (!this.gameActive) this.startRun(play);
      }, 460);
    }
  }

  registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    const register = () => {
      navigator.serviceWorker.register('sw.js').catch((err) => {
        console.warn('Service worker not registered', err);
      });
    };
    // Boot waits for fonts, so `load` may already have fired by now.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  focusScreen() {
    const active = document.querySelector('.screen.is-active');
    const title = active?.querySelector('h1');
    if (title) {
      title.setAttribute('tabindex', '-1');
    }
  }

  exposeDebugApi() {
    window.zenith = {
      app: this,
      save: this.save,
      game: () => this.game,
      start: (mode = 'free') => this.startRun(mode),
      navigate: (name) => this.navigate(name),
      snapshot: () => this.game?.debugSnapshot(),
      addDust: (n) => {
        this.save.data.currencies.dust += Number(n) || 0;
        this.save.changed();
        this.syncChrome();
      },
      unlockPremium: (sku) => this.grantPremiumSku(sku),
      win: () => {
        this.save.data.currencies.dust += 20000;
        this.save.data.currencies.prisms += 200;
        this.save.changed();
        this.syncChrome();
      },
    };
    console.info('ZENITH debug: window.zenith');
  }

  /* ------------------------------------------------------------------ */
  /* events                                                             */
  /* ------------------------------------------------------------------ */

  bindEvents() {
    document.addEventListener('click', (event) => {
      const nav = event.target.closest('[data-nav]');
      if (nav) {
        event.preventDefault();
        this.navigate(nav.dataset.nav);
        return;
      }
      const mode = event.target.closest('[data-mode]');
      if (mode) {
        event.preventDefault();
        this.audio.unlock().catch(() => {});
        this.startRun(mode.dataset.mode === 'daily' ? 'daily' : mode.dataset.mode === 'zen' ? 'zen' : 'free');
        return;
      }
      const actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        event.preventDefault();
        this.onAction(actionEl.dataset.action, actionEl, event);
        return;
      }
      if (event.target.closest('[data-modal-close]')) {
        event.preventDefault();
        this.closeModal();
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('[data-setting]')) this.onSettingInput(event.target);
    });
    document.addEventListener('change', (event) => {
      if (event.target.matches('[data-setting]')) this.onSettingChange(event.target);
      if (event.target.matches('#save-file')) this.onSaveFile(event.target);
    });

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') {
        if (this.adState) {
          this.finishAd(false);
          return;
        }
        if (!$('#modal-root')?.hidden) {
          this.closeModal();
          return;
        }
        if (this.gameActive) {
          if (this.game?.state === 'running') this.pauseGame();
          else if (this.game?.state === 'paused') this.resumeGame();
        }
        return;
      }
      if (event.code === 'Tab' && !this.dom.modalRoot?.hidden) {
        this.trapFocus(event);
      }
    }, true);

    document.addEventListener('pointerdown', this._keyUnlock, { once: true, passive: true });
    document.addEventListener('keydown', this._keyUnlock, { once: true });

    document.addEventListener('visibilitychange', () => {
      const hidden = document.visibilityState === 'hidden';
      this.audio.setHidden(hidden);
      this.backdrop.setPaused(hidden);
      if (hidden && this.gameActive && this.game?.state === 'running') this.pauseGame();
    });

    window.addEventListener('beforeunload', () => this.save.flush());
  }

  trapFocus(event) {
    const shell = this.dom.modalShell;
    if (!shell) return;
    const focusables = $$('a[href], button:not([disabled]):not([hidden]), [tabindex]:not([tabindex="-1"]), input:not([type="hidden"]), textarea, select', shell)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  announce(message) {
    if (!this.dom.live) return;
    this.dom.live.textContent = '';
    setTimeout(() => {
      if (this.dom.live) this.dom.live.textContent = message;
    }, 30);
  }

  /* ------------------------------------------------------------------ */
  /* routing & rendering                                                */
  /* ------------------------------------------------------------------ */

  navigate(name, opts = {}) {
    if (!['home', 'lab', 'store', 'ranks'].includes(name)) return;
    if (this.gameActive) return;
    if (!$('#modal-root')?.hidden) this.hardCloseModal();
    this.screen = name;
    if (name !== 'home') this.renderScreen(name);
    for (const screen of $$('.screen')) {
      screen.classList.toggle('is-active', screen.dataset.screen === name);
    }
    for (const link of $$('[data-nav]')) {
      link.classList.toggle('is-active', link.dataset.nav === name);
    }
    this.backdrop.setTheme(this.currentSky());
    if (name === 'home' || name === 'store') {
      requestAnimationFrame(() => this.previews.start());
    } else {
      this.previews.stop();
    }
    if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: 'auto' });
    try {
      history.replaceState(null, '', name === 'home' ? location.pathname : `#${name}`);
    } catch (_) {}
    this.audio.setScene('menu');
    this.audio.ui();
    this.focusScreen();
  }

  renderScreen(name) {
    const section = document.querySelector(`[data-screen="${name}"]`);
    if (!section) return;
    if (name === 'lab') {
      section.innerHTML = labView(this.save.data);
    } else if (name === 'store') {
      section.innerHTML = storeView(this.save.data, {
        group: this.storeGroup,
        checkoutReady: Boolean(this.cloudHealth?.checkout),
      });
      requestAnimationFrame(() => {
        this.previews.start();
        this.initAdsenseSlots();
      });
    } else if (name === 'ranks') {
      section.innerHTML = ranksView(this.save.data, this.ranks);
      this.loadRanks();
    }
    this.initAdsenseSlots();
  }

  currentSky() {
    return SKIES.find((s) => s.id === this.save.data.equipped.sky) || SKIES[0];
  }

  currentTrail() {
    return TRAILS.find((t) => t.id === this.save.data.equipped.trail) || TRAILS[0];
  }

  currentComet() {
    return COMETS.find((c) => c.id === this.save.data.equipped.comet) || COMETS[0];
  }

  onSaveChanged() {
    this.renderChrome();
    this.renderHomeBindings();
    this.syncSoundIcon();
    this.backdrop.setTheme(this.currentSky());
  }

  syncChrome() {
    this.renderChrome();
    this.renderHomeBindings();
  }

  renderChrome() {
    const data = this.save.data;
    for (const el of $$('[data-bind="dust"]')) el.textContent = compact(data.currencies.dust);
    for (const el of $$('[data-bind="prisms"]')) el.textContent = compact(data.currencies.prisms);
    const left = Math.max(0, CONFIG.dailyAttempts - (data.daily.attempts || 0));
    for (const el of $$('[data-bind="dailyAttempts"]')) el.textContent = `${left}/${CONFIG.dailyAttempts}`;
    for (const el of $$('[data-bind="dailyDot"]')) el.hidden = left === 0 || data.daily.bestHeight > 0;
    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
  }

  renderHomeBindings() {
    const data = this.save.data;
    const home = document.querySelector('[data-screen="home"]');
    if (!home) return;
    const set = (name, value) => {
      for (const el of $$(`[data-bind="${name}"]`, home)) el.textContent = value;
    };
    const mod = dailyModifierForDate(dateKey());
    const left = Math.max(0, CONFIG.dailyAttempts - (data.daily.attempts || 0));
    const streak = streakValue(data);
    const level = levelInfo(data.xp);

    set('bestHeight', data.stats.bestHeight ? `${fmt(data.stats.bestHeight)} m` : '0 m');
    set('perfects', fmt(data.stats.totalPerfects));
    set('constellations', fmt(data.stats.constellations));
    set('dailyNumber', `#${dailyNumber()}`);
    set('streak', String(streak));
    set('dailyBest', data.daily.bestHeight ? `${fmt(data.daily.bestHeight)} m` : '—');
    set('modifierName', mod.name);
    set('modifierDesc', mod.desc);
    set('dailyCta', left === 0 ? 'View today’s sky' : data.daily.bestHeight ? 'Climb again' : 'Enter today’s sky');
    set('levelBadge', `Lv ${level.level}`);
    const iconUse = home.querySelector('.modifier-icon use');
    if (iconUse) iconUse.setAttribute('href', `#i-${mod.icon}`);
    const attemptContainers = $$('[data-bind="attemptDots"]', home);
    for (const container of attemptContainers) {
      container.innerHTML = '';
      for (let i = 0; i < CONFIG.dailyAttempts; i++) {
        const dot = document.createElement('i');
        if (i < left) dot.className = 'is-live';
        container.appendChild(dot);
      }
      container.setAttribute('aria-label', `${left} of ${CONFIG.dailyAttempts} attempts left`);
    }
    for (const el of $$('.milestone', home)) {
      const index = Number(el.dataset.milestone);
      const milestone = DAILY_MILESTONES[index];
      if (!milestone) continue;
      el.classList.toggle('is-reached', data.daily.bestHeight >= milestone.height);
      el.classList.toggle('is-claimed', data.daily.claimed.includes(index));
    }
    const peek = $('[data-bind="upgradePeek"]', home);
    if (peek) {
      peek.innerHTML = UPGRADES.slice(0, 3).map((u) => {
        const lvl = data.upgrades[u.id] || 0;
        let pips = '<span class="peek-pips" aria-hidden="true">';
        for (let i = 0; i < u.max; i++) pips += `<i class="${i < lvl ? 'on' : ''}"></i>`;
        pips += '</span>';
        return `<div class="peek-row">${'<svg class="ico" aria-hidden="true"><use href="#i-' + u.icon + '"></use></svg>'}<span>${u.name}</span>${pips}</div>`;
      }).join('');
    }
    this.renderFeatured(home);
  }

  renderFeatured(home) {
    const dailyFind = featuredCosmetic();
    if (!dailyFind) return;
    const { item, group } = dailyFind;
    this.featuredKey = dailyFind.key;
    const set = (name, value) => {
      for (const el of $$(`[data-bind="${name}"]`, home)) el.textContent = value;
    };
    set('featuredName', item.name);
    set('featuredDesc', group === 'trail'
      ? 'A trail that follows you upward, humming in the dark.'
      : group === 'comet'
        ? 'A new shape to carry between the stars.'
        : 'A whole horizon, kept in your pocket.');
    set('featuredRarity', item.rarity);
    const canvas = $('#featured-preview');
    if (canvas) canvas.dataset.cosprev = this.featuredKey;
    if (this.screen === 'home') requestAnimationFrame(() => this.previews.start());
  }

  updateCountdowns() {
    const text = formatCountdown(msUntilMidnight());
    for (const el of $$('[data-bind="dailyCountdown"]')) el.textContent = text;
  }

  tickDaily() {
    const before = this.save.data.daily.date;
    this.save.ensureToday();
    if (before !== this.save.data.daily.date) {
      this.renderChrome();
      this.renderHomeBindings();
      this.dailyGhost = null;
      if (this.modalName === 'daily') this.openDaily();
      if (this.modalName === 'missions') this.openMissions(this.missionKind);
      if (this.screen === 'store' && !this.gameActive) this.renderScreen('store');
      if (this.screen === 'ranks' && !this.gameActive) {
        this.ranks.date = dateKey();
        this.ranks.week = null;
        this.ranks.me = null;
        this.loadRanks();
      }
      if (this.ready && !this.gameActive) {
        this.toast('A new sky has arrived', 'Daily Ascent, its milestones and today’s find have reset.', 'gold');
      }
    }
  }

  syncYear() {
    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
  }

  /* ------------------------------------------------------------------ */
  /* settings                                                           */
  /* ------------------------------------------------------------------ */

  applySettings() {
    const data = this.save.data;
    const s = data.settings;
    this.audio.setMusicVolume(s.music);
    this.audio.setSfxVolume(s.sfx);
    this.audio.setEnabled(!data.flags.soundOff);
    const reduced = !!s.reducedMotion || prefersReducedMotion();
    document.body.classList.toggle('reduce-motion', !!s.reducedMotion);
    document.body.classList.toggle('hc', !!s.highContrast);
    this.backdrop.setReduced(reduced);
    this.previews.reduced = reduced;
    this.backdrop.setTheme(this.currentSky());
    if (this.game) {
      this.game.reduced = reduced;
      this.game.settings = { ...(this.game.settings || {}), ...s };
    }
    this.syncSoundIcon();
  }

  syncSoundIcon() {
    const btn = document.querySelector('.hud-sound use');
    if (!btn) return;
    btn.setAttribute('href', this.save.data.flags.soundOff ? '#i-mute' : '#i-sound');
  }

  onSettingInput(el) {
    const key = el.dataset.setting;
    if (!key) return;
    if (el.type === 'range') {
      const value = clamp(Number(el.value) / 100, 0, 1);
      this.save.data.settings[key] = value;
      if (key === 'music') this.audio.setMusicVolume(value);
      if (key === 'sfx') this.audio.setSfxVolume(value);
      const label = el.closest('.setting-slider')?.querySelector('label em');
      if (label) label.textContent = `${el.value}%`;
      this.save.changed();
    }
  }

  onSettingChange(el) {
    const key = el.dataset.setting;
    if (!key) return;
    if (el.type === 'checkbox') {
      if (key === 'sound') {
        this.save.data.flags.soundOff = !el.checked;
        this.audio.setEnabled(el.checked);
      } else {
        this.save.data.settings[key] = el.checked;
        if (key === 'reducedMotion') {
          const reduced = el.checked || prefersReducedMotion();
          this.backdrop.setReduced(reduced);
          this.previews.reduced = reduced;
          if (this.game) this.game.reduced = reduced;
        }
        if (key === 'highContrast') document.body.classList.toggle('hc', el.checked);
        if (key === 'hints') {
          this.save.data.settings.hintsChosen = true;
          if (this.game) this.game.settings.hints = el.checked;
        }
        if (key === 'haptics' && this.game) this.game.settings.haptics = el.checked;
        if (key === 'ghost') {
          if (!el.checked) this.dailyGhost = null;
          else if (this.cloudHealth?.ok) this.refreshDailyGhost();
        }
        if (key === 'community' && el.checked) {
          this.initCloud();
        }
        if (key === 'community' && !el.checked) {
          this.dailyGhost = null;
          this.ranks = { ...this.ranks, status: 'offline', error: 'community_off', entries: [], me: null };
        }
      }
      this.save.changed();
      this.syncSoundIcon();
    }
  }

  /* ------------------------------------------------------------------ */
  /* run lifecycle                                                      */
  /* ------------------------------------------------------------------ */

  startRun(mode = 'free', opts = {}) {
    if (this.gameActive) this.game.stop();
    this.clearToasts();
    this.hardCloseModal();
    this.activeChallenge = opts.challenge || null;
    this.pendingResult = null;
    this.runCommitted = false;
    this.runSummary = null;
    this.doubled = false;
    this._lastHud = null;
    this._lightsKey = '';
    this._hopsKey = '';
    this._chainKey = '';
    this._comboTimer = null;
    const data = this.save.data;
    if (mode === 'daily') {
      this.save.ensureToday();
      const used = this.save.data.daily.attempts || 0;
      if (used >= CONFIG.dailyAttempts) {
        this.toast('Today’s three attempts are used.', 'The sky returns at midnight. You can still climb freely.', 'rose');
        mode = 'free';
      } else {
        this.save.data.daily.attempts = used + 1;
        this.save.data.daily.date = dateKey();
        this.save.changed();
      }
    }
    const modifier = mode === 'daily' ? dailyModifierForDate() : null;
    const seed = opts.seed || (mode === 'daily'
      ? dailySeed()
      : `${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const ghost = mode === 'daily' && !opts.challenge && this.save.data.settings.ghost !== false
      && this.dailyGhost?.date === dateKey()
      ? this.dailyGhost.path
      : null;
    const trail = this.currentTrail();
    const comet = this.currentComet();
    const sky = this.currentSky();
    this.audio.unlock().catch(() => {});
    this.audio.setEnabled(!data.flags.soundOff);
    this.dom.pause.hidden = true;
    this.dom.gameScreen.hidden = false;
    document.body.classList.add('game-active', 'no-scroll');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.dom.app.setAttribute('aria-hidden', 'true');
    this.backdrop.setPaused(true);
    this.previews.stop();
    this.gameActive = true;
    this.screenBeforeGame = this.screen;
    requestAnimationFrame(() => {
      this.game.resize();
      this.game.start({
        mode,
        seed,
        modifier,
        upgrades: data.upgrades,
        settings: data.settings,
        trail,
        comet,
        sky: { accent: sky.accent, accent2: sky.accent2, orb: sky.orb, bg: sky.bg, id: sky.id },
        ghost,
        challenge: this.activeChallenge,
        // The guided first flight happens once, whatever mode is chosen.
        tutorial: !data.flags.tutorialSeen,
      });
      if (!data.flags.tutorialSeen) {
        data.flags.tutorialSeen = true;
        this.save.changed();
      }
      this.announce(mode === 'daily' ? 'Daily Ascent begins.' : mode === 'zen' ? 'Zen Drift begins.' : 'Free Climb begins.');
    });
  }

  onGameOver(result) {
    if (!result) return;
    this.pendingResult = result;
    this.lastResult = result;
    this.dom.pause.hidden = true;
    if (result.canRevive) {
      this.showResults(result, {});
      return;
    }
    if (!this.runCommitted) {
      this.runSummary = this.commitRun(result);
      this.runCommitted = true;
    }
    this.showResults(result, this.runSummary);
  }

  leaveGame() {
    if (!this.gameActive) return;
    this.hardCloseModal();
    this.game.stop();
    this.gameActive = false;
    this.pendingResult = null;
    this.runCommitted = false;
    this.dom.gameScreen.hidden = true;
    this.dom.pause.hidden = true;
    document.body.classList.remove('game-active', 'no-scroll');
    this.dom.app.removeAttribute('aria-hidden');
    this.audio.setScene('menu');
    this.backdrop.setPaused(false);
    this.activeChallenge = null;
    this.navigate(this.screenBeforeGame && this.screenBeforeGame !== 'home' ? this.screenBeforeGame : 'home');
    this.previews.start();
  }

  pauseGame() {
    if (!this.gameActive || this.game?.state !== 'running') return;
    this.game.pause();
    const hud = this._lastHud || {};
    const set = (name, value) => {
      const el = this.dom.pause.querySelector(`[data-bind="${name}"]`);
      if (el) el.textContent = value;
    };
    set('pauseHeight', `${fmt(hud.height || 0)} m`);
    set('pauseScore', fmt(hud.score || 0));
    this.dom.pause.hidden = false;
    this.announce('Game paused.');
  }

  resumeGame() {
    if (!this.gameActive) return;
    if (this.game?.resume()) {
      this.dom.pause.hidden = true;
      this.announce('Back in the sky.');
    }
  }

  toggleSound() {
    const data = this.save.data;
    data.flags.soundOff = !data.flags.soundOff;
    this.audio.setEnabled(!data.flags.soundOff);
    this.save.changed();
    this.syncSoundIcon();
    this.toast(data.flags.soundOff ? 'Sound muted' : 'Sound on', data.flags.soundOff ? 'The sky will keep its silence.' : 'The sky is singing again.', 'mint');
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                */
  /* ------------------------------------------------------------------ */

  hudEl(name) {
    if (!this.hudEls[name]) this.hudEls[name] = document.querySelector(`[data-hud] [data-bind="${name}"]`);
    return this.hudEls[name];
  }

  onHud(hud) {
    this._lastHud = hud;
    const setText = (name, value) => {
      const el = this.hudEl(name);
      if (el) el.textContent = value;
    };
    setText('gameHeight', fmt(hud.height));
    setText('gameScore', fmt(hud.score));
    setText('gameDust', fmt(hud.dust));
    const mult = this.hudEl('gameMult');
    if (mult) {
      const active = hud.combo > 0;
      mult.hidden = !active;
      if (active) mult.textContent = `×${hud.multiplier}`;
    }
    const alt = this.hudEl('gameAltMeter');
    if (alt) alt.style.width = `${Math.round((hud.layerProgress || 0) * 100)}%`;
    const lightsKey = `${hud.lights}/${hud.maxLights}`;
    if (lightsKey !== this._lightsKey) {
      this._lightsKey = lightsKey;
      const el = this.hudEl('gameLights');
      if (el) {
        el.innerHTML = '';
        for (let i = 0; i < hud.maxLights; i++) {
          const pip = document.createElement('i');
          pip.className = 'light' + (i < hud.lights ? ' is-on' : '') + (i >= 2 ? ' is-extra' : '');
          el.appendChild(pip);
        }
        el.setAttribute('aria-label', `${hud.lights} of ${hud.maxLights} lights remaining`);
      }
    }
    const hopsKey = `${hud.hops}/${hud.maxHops}`;
    if (hopsKey !== this._hopsKey) {
      this._hopsKey = hopsKey;
      const el = this.hudEl('gameHops');
      if (el) {
        el.innerHTML = '';
        for (let i = 0; i < hud.maxHops; i++) {
          const b = document.createElement('i');
          b.className = 'hop' + (i < hud.hops ? ' is-on' : '');
          el.appendChild(b);
        }
      }
    }
    const chain = hud.chain || 0;
    const chainKey = String(chain);
    if (chainKey !== this._chainKey) {
      this._chainKey = chainKey;
      const el = this.hudEl('gameChain');
      if (el) {
        el.innerHTML = '';
        for (let i = 0; i < 5; i++) {
          const d = document.createElement('i');
          d.className = 'chain-dot' + (i < chain ? ' is-on' : '');
          el.appendChild(d);
        }
        el.setAttribute('aria-label', `${chain} of 5 stars in the constellation chain`);
      }
    }
    const superEl = this.hudEl('gameSuper');
    if (superEl) superEl.hidden = !hud.supercharge;
    setText('gameLayer', hud.layer);
    setText('gameLayerNext', hud.nextLayer || 'The endless sky');
    const layerBar = this.hudEl('gameLayerBar');
    if (layerBar) layerBar.style.width = `${Math.round((hud.layerProgress || 0) * 100)}%`;

    if (hud.combo > 0 && hud.combo !== this._lastCombo) {
      const pop = this.hudEl('comboPop');
      if (pop) {
        pop.textContent = `PERFECT ×${hud.multiplier}`;
        pop.hidden = false;
        pop.style.animation = 'none';
        void pop.offsetWidth;
        pop.style.animation = '';
        clearTimeout(this._comboTimer);
        this._comboTimer = setTimeout(() => { pop.hidden = true; }, 950);
      }
    }
    this._lastCombo = hud.combo;
  }

  onHint({ state }) {
    const el = this.hudEl('gameHint');
    if (!el) return;
    if (!state) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.dataset.state = state;
    const copies = {
      start: ['Hold to tether', 'or press Space'],
      catch: ['Catch the next star', 'hold when it glows'],
      release: ['Release to fly', 'let the dotted arc guide you'],
      lock: ['Perfect — release now', 'the arc is gold'],
    };
    const [text, extra] = copies[state] || ['Hold, then release', ''];
    const textEl = el.querySelector('.hint-text');
    const extraEl = el.querySelector('.hint-extra');
    if (textEl) textEl.textContent = text;
    if (extraEl) extraEl.textContent = extra;
    el.setAttribute('aria-live', 'polite');
  }

  onLayer(layer) {
    this.announce(`${layer.name}. ${layer.whisper}`);
  }
}

Object.assign(App.prototype, actionMethods);
