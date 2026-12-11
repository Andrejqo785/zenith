# ZENITH — Swing Between Stars

Kompletná statická webová hra pre **zenithic.app**. Bez build kroku, bez frameworku, bez serverovej logiky. Stačí nahrať obsah priečinka na hosting.

## Čo hra obsahuje

- **Free Climb** — nekonečný výstup, nový seed pri každom behu.
- **Daily Ascent** — rovnaká obloha pre všetkých, 3 pokusy, denný modifier, streak a míľniky.
- **Zen Drift** — bez hrozieb a bez pádu, polovičné odmeny.
- 7 vylepšení, 21 kozmetických predmetov, 15 achievementov a úrovne s titulmi.
- **Midnight Store** — kozmetika za stardust a prisms, ktoré sa získavajú hraním.
- **Celestial Collection** — tri mythic kozmetické balíčky predávané za reálne peniaze, jednotlivo alebo v bundle. Nikdy neovplyvňujú fyziku, skóre ani odmeny.
- Lokálne ukladanie, export/import save kódu, zdieľanie výsledkovej karty, PWA a offline shell.
- Bez build nástrojov: čisté HTML, CSS a ES moduly.

## Lokálne spustenie

Kvôli ES modulom a service workeru je potrebný HTTP server, nie otváranie `index.html` cez `file://`.

```powershell
# v koreňovom priečinku projektu
npx serve .
# alebo
python -m http.server 8080
```

Potom otvor `http://localhost:3000` (podľa portu, ktorý server vypíše).

## Nasadenie na zenithic.app

### Cloudflare Workers (odporúčané)

Repozitár obsahuje `wrangler.jsonc`, ktorý nasadzuje statické súbory ako Cloudflare Worker `zenith` a drží custom domény `zenithic.app` aj `www.zenithic.app`.

1. Prihlás sa do Cloudflare:

   ```powershell
   npx wrangler login
   ```

2. Nasaď aktuálny obsah repozitára:

   ```powershell
   npx wrangler deploy
   ```

3. Wrangler vytvorí alebo aktualizuje Worker a pripojí obe domény. HTTPS certifikát vydá Cloudflare automaticky; PWA a service worker vyžadujú HTTPS.
4. Po každej zmene spusti `npx wrangler deploy` znova. Repozitár nie je napojený na automatický deploy z GitHubu.

Súbor `.assetsignore` určuje, čo sa z koreňa do Workeru nenahrá (`.git`, `.qa`, `.wrangler`, `README.md`, `wrangler.jsonc` a podobne). Súbor `CNAME` je určený len pre alternatívny GitHub Pages hosting.

### Iné statické hostingy

1. Nahraj **celý obsah tohto priečinka** do static hostingu (Netlify, Vercel static, GitHub Pages alebo klasický webhosting).
2. Nastav vlastnú doménu `zenithic.app`. Súbor `CNAME` je pripravený pre GitHub Pages; pri iných hostingoch ho môžeš ignorovať.
3. Zapni HTTPS. PWA, service worker a zdieľanie vyžadujú zabezpečený kontext.
4. Ak používaš GitHub Pages, `index.html` musí byť v koreni vetvy a v nastavení zapni „Enforce HTTPS“.

### Čo sa nasadzuje

```
index.html              hlavná aplikácia
guide.html              flight manual
privacy.html            zásady ochrany súkromia
terms.html              podmienky používania
manifest.webmanifest    PWA manifest
sw.js                   service worker / offline shell
robots.txt, sitemap.xml, CNAME
css/                    style.css, pages.css
js/                     ES moduly hry
assets/                 ikony, OG cover, self-hosted fonty + OFL licencie
```

## Konfigurácia

Všetko dôležité je v `js/config.js`:

- `SITE` — názov, doména, popis a verzia.
- `CONFIG.dailyAttempts`, `CONFIG.dailyMinForStreak` — pravidlá dennej výzvy.
- `CONFIG.ads` — predvolene `provider: 'house'` (vlastné sponsor messages, žiadne tracking).
  - Pre AdSense vyplň `adsenseClient` a `adsenseSlot`, nastav `provider: 'adsense'`.
  - `consentRequired: true` znamená, že reklamy sa zobrazia až po súhlase.
  - `interstitialEvery: 0` — hra nikdy neprerušuje beh reklamou.
  - `rewardedSeconds` — dĺžka dobrovoľnej odmenenej reklamy.
- `CONFIG.premium` — ceny, balíčky a checkout odkazy pre platenú kozmetiku.
  - `enabled` — globálny vypínač premium pokladne.
  - `currency`, `symbol` — mena zobrazená v obchode.
  - `products` — mapa SKU na checkout URL. Kým je hodnota prázdna, obchod zobrazí čestné upozornenie „Checkout is not connected“ a nič sa neúčtuje.
  - `bundles` — definícia balíčkov vrátane `items`, `price` a `compareAt`.
- `CONFIG.share.url` — adresa, ktorá sa kopíruje do zdieľania.

### Ako pripojiť reálne platby

1. V Stripe Payment Links, Lemon Squeezy alebo Gumroad vytvor produkt pre každé SKU:
   - `trail:prismatic`
   - `comet:halo`
   - `sky:celestia`
   - `bundle:dawnlight`
   - `bundle:celestial`
2. Pri každom produkte nastav success URL na:

   ```
   https://zenithic.app/?purchase=<sku>#store
   ```

   Napríklad pre Prismatic:

   ```
   https://zenithic.app/?purchase=trail:prismatic#store
   ```

3. Vlož checkout URL do `CONFIG.premium.products` pod príslušné SKU.
4. Otestuj nákup v testovacom režime providera, over že sa predmet odomkne a že sa nič neúčtuje pri prázdnych odkazoch.

**Dôležité:** odomknutie po návrate z pokladne je lokálne a nie je serverovo overená entitlement. Pri statickej hre bez servera je to zámerný kompromis; kto má success URL, môže ju teoreticky zneužiť. Ak chceš silnejšiu ochranu, použi providera s licenčnými kľúčmi a overovaním na serveri. Ceny sú nastavené tak, aby tento kompromis neohrozil férovosť hry.

Po každej zmene CSS/JS/HTML zvýš `CACHE_VERSION` v `sw.js`, aby si používatelia stiahli novú verziu shellu.

## Monetizácia a férovosť

- Hra je plne hrateľná bez reklám a bez platieb.
- Reklamy sú len house messages alebo dobrovoľné rewarded momenty; nikdy počas hry.
- Stardust a prisms sa získavajú hraním, achievementmi a levelovými odmenami. Nedajú sa kúpiť za peniaze.
- Premium kozmetika je čisto vizuálna. Neovplyvňuje fyziku, skóre, odmeny ani prístup k módom.
- Žiadne loot boxy, žiadne náhodné platené predmety, žiadne časovače a žiadne pay-to-win.
- Ak nie je checkout pripojený, obchod to jasne povie a nič sa neúčtuje.

## Uloženie hry

- Kľúč: `zenith.save.v1` v `localStorage`.
- Save sa dá exportovať ako `ZEN1...` kód alebo `.txt` súbor v Nastaveniach → Save data.
- Import funguje vložením kódu aj výberom súboru.
- Staré save súbory zo sezónnej verzie sú migrované: vlastnená kozmetika zostáva, sezónne polia sa odstraňujú.

## PWA a offline

- Ikony: `assets/icon-192.png`, `icon-512.png`, maskable varianty.
- `sw.js` cachuje shell a statické stránky. Navigácie skúša najprv zo siete, offline padá na cache.
- Shortcupy v manifeste: `?play=free`, `?open=daily`, `?play=zen`.
- Po nasadení over v Chrome DevTools → Application, že service worker je aktívny a manifest je bez chýb.

## Rýchly post-deploy checklist

- [ ] `https://zenithic.app/` sa načíta bez chýb v konzole.
- [ ] Funguje „Begin the ascent“, Daily Ascent aj Zen Drift na mobile.
- [ ] Consent banner sa zobrazí pri prvom vstupe; „Essential only“ vypne reklamy.
- [ ] Store zobrazí dust aj premium kozmetiku a pri prázdnych checkout odkazoch čestné upozornenie.
- [ ] `manifest.webmanifest`, ikony a `assets/og-cover.jpg` vrátia 200.
- [ ] `robots.txt` a `sitemap.xml` sú dostupné.
- [ ] Service worker je aktívny a hra sa načíta aj offline po prvom načítaní.
- [ ] Odkazy v pätičke na Guide / Privacy / Terms fungujú a footer neobsahuje Contact.

## Licencie

- Fonty Sora a Inter: SIL Open Font License, texty v `assets/fonts/`.
- Kód a vizuály: vytvorené pre tento projekt; pred komerčným nasadením ich môžeš považovať za majetok projektu ZENITH.
