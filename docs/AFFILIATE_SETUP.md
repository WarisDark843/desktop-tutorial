# Earning commission on "Buy now" (affiliate links)

The app adds the owner's affiliate ID to supported shop links when a user taps **Buy now** (`apps/mobile/src/data/affiliate.ts`). IDs are configuration, not code.

## Owner: join the programs (free)
| Program | Sign up | ID you get | Variable name |
|---|---|---|---|
| Amazon Associates India | https://affiliate-program.amazon.in | Tracking ID like `name-21` | `AFFILIATE_AMAZON_IN` |
| Amazon Associates US | https://affiliate-program.amazon.com | `name-20` | `AFFILIATE_AMAZON_US` |
| Amazon UK / DE / JP | affiliate-program.amazon.co.uk / partnernet.amazon.de / affiliate.amazon.co.jp | `name-21` / `name-21` / `name-22` | `AFFILIATE_AMAZON_UK` / `_DE` / `_JP` |
| Flipkart Affiliate | https://affiliate.flipkart.com | Affiliate ID | `AFFILIATE_FLIPKART` |

Each program asks for the owner's name, PAN/tax details and bank account for payouts, and for the website/app where links appear (use https://warisdark843.github.io/desktop-tutorial/). Amazon India closes accounts with no qualifying sale within 90 days, so join once real Amazon offers are in the app.

## Add the IDs
GitHub repo > Settings > Secrets and variables > Actions > **Variables** > New repository variable, e.g. `AFFILIATE_AMAZON_IN = yourtag-21`. The next deploy uses it. For the Android build add the same names with the `EXPO_PUBLIC_` prefix to the `env` of `eas.json` or as EAS environment variables.

## Rules the app already follows
- Only exact retailer domains over https get the tag; look-alike domains are ignored.
- The Buy dialog says whether the link is an affiliate link, and the affiliate disclosure is in Profile > Affiliate disclosure (required by Amazon and Flipkart terms).
- Prices are never changed by affiliate links.
