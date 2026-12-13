# ZENITH — Swing Between Stars

Komerčná browser hra pre **zenithic.app**. Čisté HTML, CSS a ES moduly, bez build kroku. Voliteľný backend beží ako Cloudflare Worker s D1: verejné rebríčky, denný ghost, challenge odkazy a serverovo overené Stripe nákupy. Hra zostáva plne hrateľná aj bez backendu a bez účtu.

## Čo hra obsahuje

- **Free Climb** — nekonečný výstup, nový seed pri každom behu.
- **Daily Ascent** — rovnaká obloha pre všetkých, 3 pokusy, denný modifier, streak a míľniky. Bez výhody z trvalých upgradov.
- **Zen Drift** — bez hrozieb a bez pádu, polovičné odmeny.
- 7 vylepšení, 31 kozmetických predmetov (11 trails, 10 comets, 10 skies), 15 achievementov a úrovne s titulmi.
- **Midnight Store** — kozmetika za stardust a prisms, denný featured item s reálnou 15 % zľavou do polnoci.
- **Progresia** — denné a týždenné misie, odmeny, tituly, kolekcie, profil, inventory a records.
- **Community** — denné, týždenné a all-time boards, rivals/friends board, profil hráča, zdieľateľné výsledky, challenge odkazy a voliteľný denný ghost.
- **Celestial Collection** — tri mythic kozmetiky a dva balíky za reálne peniaze. Iba vizuál; nikdy fyzika, skóre ani odmeny.
- Lokálny save, export/import save kódu, zdieľanie výsledkovej karty, PWA a offline shell.
- Prístupnosť: klávesnica, myš, touch, reduced motion, high contrast a oddelené hudba/SFX.

## Architektúra

```text
index.html, guide.html, privacy.html, terms.html
css/style.css, css/pages.css
js/                     hra, UI, save, audio, cloud klient
worker/index.js         Cloudflare Worker API
worker/schema.sql       D1 schéma
wrangler.jsonc          Worker, assets, D1 a routes
sw.js                   offline shell
```

Backend je voliteľný. Ak `/api/*` nie je dostupné, hra sa správa ako offline: nič neodosiela, nič nepredstiera a lokálne skóre nezobrazuje ako globálne.

## Lokálne spustenie

ES moduly a service worker potrebujú HTTP server, nie `file://`.

```powershell
# Statický web (bez API)
npx serve . -l 4200

# Alebo plný lokálny stack: Worker + assets + lokálna D1
npx wrangler dev --port 8787 --local
```

- Statický web: `http://127.0.0.1:4200/`
- Plný stack: `http://127.0.0.1:8787/`
- Debug API: pridaj `?debug` a použi `window.zenith`.

Lokálna D1 sa vytvorí vo `.wrangler/`. Schému aplikuj pred testovaním API:

```powershell
npx wrangler d1 execute zenith-db --local  --file=worker/schema.sql
npx wrangler d1 execute zenith-db --remote --file=worker/schema.sql
```

## Nasadenie na zenithic.app

Repozitár nasadzuje Worker `zenith`, statické assety cez `ASSETS` binding a D1 `zenith-db` cez `DB` binding. `wrangler.jsonc` obsahuje custom domény `zenithic.app` a `www.zenithic.app`; `run_worker_first` posiela iba `/api/*` do Workera, zvyšok servírujú assety.

```powershell
npx wrangler login
npx wrangler deploy
```

Po deployi over:

```powershell
curl.exe https://zenithic.app/api/health
```

Zdravá odpoveď má `ok: true`, `boards: true`, `ghosts: true`, `challenges: true`. Ak nie je nastavený Stripe, `checkout` musí byť `false` a `skus` prázdne — to je zámerné, nie chyba.

### D1

```powershell
npx wrangler d1 create zenith-db
# database_id vlož do wrangler.jsonc
npx wrangler d1 execute zenith-db --remote --file=worker/schema.sql
```

Schéma obsahuje `players`, `scores`, `challenges`, `entitlements`, `checkout_sessions` a rate-limit tabuľku. Serverové hodnoty sa sanity-checkujú; nejde o kryptografický dôkaz odohrania, ale bráni to absurdným podvrhnutým výsledkom.

### Stripe (voliteľné, ale pripravené)

Checkout beží cez **Stripe Payment Links** a podpísaný webhook. Worker nepotrebuje dlhodobý Stripe API kľúč: dostane iba verejný odkaz na každý SKU a `STRIPE_WEBHOOK_SECRET`, ktorým overí `checkout.session.completed`. Bez týchto hodnôt sa nič neúčtuje a nič neodomyká.

```powershell
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put STRIPE_LINK_PRISMATIC
npx wrangler secret put STRIPE_LINK_HALO
npx wrangler secret put STRIPE_LINK_CELESTIA
npx wrangler secret put STRIPE_LINK_DAWNLIGHT
npx wrangler secret put STRIPE_LINK_CELESTIAL
```

V Stripe Dashboarde vytvor pre každý SKU jednorazový Payment Link s metadata `sku` a redirectom `https://zenithic.app/?checkout=success&session_id={CHECKOUT_SESSION_ID}`. Webhook endpoint musí byť `https://zenithic.app/api/stripe/webhook` a odoberať `checkout.session.completed` a `checkout.session.async_payment_succeeded`.

| SKU | Env premenná |
| --- | --- |
| `trail:prismatic` | `STRIPE_LINK_PRISMATIC` |
| `comet:halo` | `STRIPE_LINK_HALO` |
| `sky:celestia` | `STRIPE_LINK_CELESTIA` |
| `bundle:dawnlight` | `STRIPE_LINK_DAWNLIGHT` |
| `bundle:celestial` | `STRIPE_LINK_CELESTIAL` |

Tok: buy → `POST /api/checkout` vráti Payment Link s `client_reference_id` hráča → Stripe Checkout → webhook overí podpis a zapíše entitlement do D1 → návrat `?checkout=success&session_id=...` → `GET /api/checkout/verify` prečíta D1. Kto vráti iba podvrhnutý `?purchase=` alebo falošné `session_id`, nič nezíska. API-key checkout (`STRIPE_SECRET_KEY` + `STRIPE_PRICE_*`) zostáva ako voliteľný fallback pre iné nasadenia.

### Reklamy

`CONFIG.ads` je predvolene `provider: 'house'`; house sponsor moments nenačítavajú tretiu stranu. Reálna reklamná sieť sa aktivuje iba po vyplnení `adsenseClient` a `adsenseSlot` a prepnutí `provider: 'adsense'`. Bez týchto ID sa AdSense nevolá. Reklamy nikdy neprerušujú hru a rewarded moment je dobrovoľný.

## Save a identita

- Kľúč: `zenith.save.v1` v `localStorage`.
- Save sa exportuje ako `ZEN1...` kód alebo `.txt` v Settings → Save data.
- Guest hra funguje bez účtu. Pri prvom odoslanom výsledku alebo nákupe sa vytvorí náhodný **Sky ID** a token; žiadny email ani heslo.
- Premium entitlement je uložený v D1 a viazaný na Sky ID. V save je iba jeho cache. `Profile → Sync purchases` obnoví overené nákupy v tom istom prehliadači.
- `Settings → Community → Erase` vymaže odoslané skóre a challengy z D1 a resetuje verejné meno. Zakúpené entitlementy zostávajú.
- Zmazanie site data môže zmazať token; bez neho už nejde overiť vlastníctvo Sky ID.

## PWA a offline

- `sw.js` cachuje shell; navigácie skúšajú sieť a offline padajú na cache. `/api/*` sa nikdy necachuje.
- Po každej zmene shellu zvýš `CACHE_VERSION` v `sw.js`.
- Ikony a manifest: `assets/icon-192.png`, `icon-512.png`, maskable varianty, `manifest.webmanifest`.
- Shortcupy: `?play=free`, `?open=daily`, `?play=zen`.

## Monetizácia a férovosť

- Hra je plne hrateľná bez platieb a bez reklám.
- Žiadne loot boxy, pay-to-win, sezónny pass ani reklamy počas hry.
- Stardust a prisms sa získavajú hraním; nedajú sa kúpiť za peniaze.
- Premium kozmetika je čisto vizuálna.
- Ak checkout nie je pripojený, obchod to jasne povie a nič sa neúčtuje.

## Post-deploy checklist

- [ ] `https://zenithic.app/` sa načíta bez chýb v konzole.
- [ ] `/api/health` vráti `ok: true` a správne flagy.
- [ ] Free Climb, Daily Ascent aj Zen Drift fungujú na mobile aj desktope.
- [ ] Boards zobrazia reálne odoslané behy alebo čestný empty state.
- [ ] Daily ghost sa načíta iba pri zapnutom community a ghost nastavení.
- [ ] Challenge link otvorí preview a spustí rovnaký seed bez odoslania na board.
- [ ] Store zobrazí reálnu dennú zľavu a pri nepripojenom Stripe čestné upozornenie.
- [ ] `manifest.webmanifest`, ikony a `assets/og-cover.jpg` vrátia 200.
- [ ] Service worker je aktívny a hra sa načíta aj offline po prvom načítaní.
- [ ] Privacy, Terms a Guide nemajú staré season/consent texty.

## Licencie

- Fonty Sora a Inter: SIL Open Font License, texty v `assets/fonts/`.
- Kód a vizuály: vytvorené pre tento projekt; pred komerčným nasadením ich považuj za majetok projektu ZENITH.
