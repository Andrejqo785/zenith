/* ============================================================
   ZENITH — configuration
   Everything the operator may want to change lives here.
   ============================================================ */

export const SITE = {
  name: 'ZENITH',
  domain: 'zenithic.app',
  url: 'https://zenithic.app',
  title: 'ZENITH — Swing Between Stars',
  description:
    'A one-finger ascent through a singing sky. Tether to stars, release at the perfect moment and compose your own dawn. Play free in your browser.',
  email: 'hello@zenithic.app',
  version: '1.2.0',
  themeColor: '#05060f',
};

export const CONFIG = {
  saveKey: 'zenith.save.v1',
  saveVersion: 1,
  dailyStart: '2026-01-01',
  dailyAttempts: 3,
  dailyMinForStreak: 200, // metres
  ads: {
    // House ads keep the experience whole until a network is connected.
    provider: 'house', // 'house' | 'adsense'
    enabled: true,
    adsenseClient: '', // e.g. 'ca-pub-0000000000000000'
    adsenseSlot: '',
    interstitialEvery: 0, // 0 = never interrupt a session
    rewardedSeconds: 5,
    consentRequired: true,
  },
  premium: {
    // Premium cosmetics are sold for real money, never for earned currency
    // and never for gameplay power. Checkout is created server-side by the
    // Cloudflare Worker (worker/index.js) and every return is verified with
    // Stripe before an entitlement is written to D1 and unlocked here.
    //
    // Nothing unlocks from a URL alone. If the server has no STRIPE_SECRET_KEY
    // or price configured, the buy dialog says so and cannot charge.
    provider: 'stripe',
    enabled: true,
    currency: 'USD',
    symbol: '$',
    supportUrl: '',
    bundles: [
      {
        id: 'dawnlight',
        name: 'Dawnlight Duo',
        tagline: 'The trail and the comet, together.',
        desc: 'Prismatic and Halo — two mythic pieces that turn every climb into a small procession.',
        price: 7.99,
        compareAt: 8.98,
        items: ['trail:prismatic', 'comet:halo'],
      },
      {
        id: 'celestial',
        name: 'Celestial Collection',
        tagline: 'Every mythic piece in the sky.',
        desc: 'The Prismatic trail, the Halo comet and the Celestia sky. One purchase, kept forever.',
        price: 10.99,
        compareAt: 14.97,
        items: ['trail:prismatic', 'comet:halo', 'sky:celestia'],
      },
    ],
  },
  share: {
    url: 'https://zenithic.app',
    hashtag: '#ZENITHgame',
  },
  social: {
    x: '',
    discord: '',
    tiktok: '',
  },
  debug: new URLSearchParams(location.search).has('debug'),
};

export const PALETTE = {
  ink: '#05060f',
  deep: '#080b1c',
  panel: 'rgba(14, 19, 44, 0.66)',
  text: '#edf1ff',
  muted: '#97a3c6',
  violet: '#7c63ff',
  cyan: '#63e8e2',
  gold: '#ffd27d',
  rose: '#ff8ab5',
  mint: '#7df5c6',
};
