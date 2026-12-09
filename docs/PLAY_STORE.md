# Publishing PRICEX on Google Play

Status: the app is ready to build (`apps/mobile/eas.json`). The steps marked **Owner** need the owner's identity, money or legal acceptance and cannot be done by anyone else.

## 1. Accounts (Owner)
1. **Google Play Console developer account**: https://play.google.com/console/signup. One-time fee **US$25**. Google verifies identity (government ID) and, for personal accounts created after Nov 2023, requires a **closed test with at least 12 testers for 14 days** before production access.
2. **Expo account** (free): https://expo.dev/signup. Used to build the Android App Bundle in the cloud (free tier includes a limited number of builds per month).

## 2. Decide the package name (Owner, permanent)
`com.pricex.app` in `app.json` is a placeholder. Once an app is uploaded to Play, its package name can never change. Pick one you control, for example `com.warisdark.pricex`.

## 3. Build the App Bundle
```bash
cd apps/mobile
npx eas-cli login            # Expo account
npx eas-cli init             # links the project, writes the projectId into app.json
npx eas-cli build -p android --profile production   # creates the .aab; EAS generates and keeps the signing key
```
`--profile preview` builds an installable `.apk` for testing on a phone.

## 4. Play Console listing (copy below)
- **App name:** PRICEX: Price Comparison
- **Short description (80):** Compare product prices across shops and countries, with real costs shown.
- **Full description:**
  PRICEX helps you find the right price before you buy.
  • Search by name, model number, photo or product link
  • Compare new, refurbished and used offers separately
  • See the original price and the converted price side by side
  • Estimated delivered cost with shipping and import duty, clearly marked as an estimate
  • Price history with real recorded points only, never filled in
  • Watchlist, saved comparisons and price alerts that sync to your account
  • Resale value estimate for your device
  Every number shows its source and when it was checked. PRICEX does not sell products; "Buy now" opens the retailer's site.
- **Category:** Shopping. **Tags:** price comparison, deals.
- **Privacy policy URL:** https://warisdark843.github.io/desktop-tutorial/privacy.html
- **Graphics needed:** 512×512 icon (`assets/icon.png`), 1024×500 feature graphic, at least 2 phone screenshots (take from the live site at phone size).

## 5. Data safety form (answers)
- Collects: **Email address** (account, optional), **App activity: in-app actions** (watchlist, alerts; app functionality), **Photos** (processed only, not stored, not shared).
- Shared with third parties: **No**. Data encrypted in transit: **Yes**. Users can request deletion: **Yes** (in-app, Profile > Delete account).
- Ads: **No ads**. Contains affiliate links: mention in description.

## 6. Content rating & target audience
Fill the questionnaire: no violence, no user-generated content, no gambling. Target age: 18+ (shopping, affiliate links).

## 7. Release
Upload the `.aab` to **Internal testing** first, then **Closed testing** (12+ testers, 14 days), then **Production**.

## Before production: replace DEMO data
Play policy forbids misleading content. While the catalog is DEMO data the app labels it on every screen; connect a real price source (see `docs/PROVIDER_MATRIX.md` and `docs/AFFILIATE_SETUP.md`) before a public production release.
