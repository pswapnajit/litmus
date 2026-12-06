# Litmus: scan before you buy

Litmus is an Android app for Solana phones (Seeker and any Android with a Mobile Wallet Adapter wallet).

1. Point the camera at a token QR code, or paste an address or a name.
2. Litmus checks the token with CoinGecko's onchain data and says, in plain words, whether it looks like a trap.
3. If you still want it, Litmus quotes the trade on Jupiter and only builds the swap if the price is within your limit of CoinGecko's price. You approve it in your own wallet through Mobile Wallet Adapter.

Tokens reach you on a phone: a QR on a poster or a friend's screen, a link in a group chat, an address you just copied. Litmus checks the token at that moment, before you buy.

**Download the APK:** [latest release](https://github.com/pswapnajit/litmus/releases/latest) · **Demo video:** [2 minutes on YouTube](https://youtu.be/7_jQMBcB-6Y)

| Scan or search | A copycat | The real one | The price guard | Sign in |
| --- | --- | --- | --- | --- |
| ![Home](docs/home.png) | ![Copycat SKR: high risk](docs/copycat.png) | ![Real SKR: be careful](docs/real.png) | ![Guarded quote](docs/guard.png) | ![Sign In With Solana](docs/sign-in.png) |

## What it checks

Each check is one sentence a non-expert can act on. Tap a check to see the CoinGecko field it came from.

| Check | CoinGecko data | Red flag |
| --- | --- | --- |
| Copycat | `coingecko_coin_id`, plus `/onchain/search/pools` for the same symbol | An unlisted token uses the symbol of a listed one (two fake "SKR" tokens trade today) |
| Mint authority | `info.mint_authority` | The creator can still mint more |
| Freeze authority | `info.freeze_authority` | The creator can freeze your tokens |
| Honeypot | `info.is_honeypot` | CoinGecko flags it |
| Liquidity | `total_reserve_in_usd` | Under $10K in pools |
| Holder concentration | `info.holders.distribution_percentage.top_10` | The top 10 wallets hold 50% or more |
| Holder count | `info.holders.count` | Fewer than 50 holders |
| Age | `pools[].pool_created_at` | Oldest pool is under a day old |
| Can people sell? | `pools[0].transactions.h24` buys and sells | Many buys and no sells |
| Creator's bag | `info.developer_holding_percentage` | The creator holds over 20% |
| GeckoTerminal score | `info.gt_score` | Under 25 out of 100 |
| Price move | `pools[0].price_change_percentage.h24` | Down 50% or more, or up 300% or more in 24 hours |

A listed, GeckoTerminal-verified token with a month of history gets a warning, not a red flag, for a team mint authority or a treasury-heavy holder list. Those are normal for real projects such as SKR. Missing data shows as unknown, never as a pass, and the best verdict is "No red flags", never "safe".

Scanned a DEX Screener or GeckoTerminal pool QR? Litmus resolves the pool to its token.

## The price guard

Litmus values both sides of a buy at CoinGecko's price: the SOL you pay, and the tokens Jupiter's best route gives you.

- If the route gives you more than your limit (1%, 3% or 5%) below what you pay, Litmus refuses to build the trade.
- Otherwise it sets the swap's slippage so the onchain minimum output stays at or above that floor. If the market moves past it, the swap fails onchain instead of filling badly.
- The guard runs again at signing time against fresh CoinGecko prices, and the exact transaction is simulated before your wallet sees it. A swap that would fail, for example because the wallet has no SOL, never reaches the wallet.

## How CoinGecko is used

The CoinGecko API runs every check, every price and the trade floor.

| Endpoint | Used for |
| --- | --- |
| `/onchain/networks/solana/tokens/{address}` | Price, liquidity, market cap, volume, CoinGecko listing |
| `/onchain/networks/solana/tokens/{address}/info` | Mint and freeze authority, honeypot flag, holder count and distribution, creator holding, GT score, verification |
| `/onchain/networks/solana/tokens/{address}/pools` | Pool age, 24h buys and sells, price change |
| `/onchain/networks/solana/pools/{address}` | Resolving a scanned pool to its token |
| `/onchain/search/pools?include=base_token` | Name search, and finding the listed token a copycat imitates |
| `/onchain/networks/solana/tokens/multi/{SOL},{token}` | Both prices for the price guard, at quote time and again at signing |

Every screen that shows CoinGecko data says so and links to CoinGecko.

## How Solana is used

- **Mobile Wallet Adapter** (`@wallet-ui/react-native-web3js`, from the official template). Works with Seed Vault on Seeker, Phantom, Solflare, Backpack and any MWA wallet.
  - **Connect is Sign In With Solana:** one wallet prompt connects and signs a free message. The Litmus API checks the Ed25519 signature (`POST /v1/verify`) before it shows the SEEKER badge, so the badge can't be claimed by pasting someone else's address.
  - **Buy is `signAndSendTransactions`** for the guarded swap.
- **Jupiter** builds the swap (SOL in, token out, `wrapAndUnwrapSol`, onchain `otherAmountThreshold` set by the guard).
- **`simulateTransaction`** runs on the exact swap before signing; confirmation is polled with `getSignatureStatuses`.
- **Seeker Genesis Token:** after sign-in, the wallet chip shows a SEEKER badge when the wallet holds the SGT (a Token-2022 NFT whose group is `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`).
- Litmus runs on mainnet, because Jupiter routes and CoinGecko prices are mainnet.

## No keys in the app

The APK holds no API keys. It talks to a small Cloudflare Worker in [`api/`](api) that keeps the CoinGecko key and the RPC key as secrets, caches reads for 60 seconds, and only forwards read-only RPC methods.

```
phone (Litmus) ──> Litmus API (Cloudflare Worker) ──> CoinGecko API
       │                       └────────────────────> Jupiter, Solana RPC
       └──> MWA wallet (signs and sends the swap)
```

## Build it

The app started from the official template (`npx solana-mobile@latest create litmus --template expo-web3js-minimal`; that is the first commit).

```bash
npm install
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

GitHub Actions builds the APK on every push (`.github/workflows/android.yml`) and attaches it to a release for each `v*` tag.

Run the API yourself:

```bash
cd api
cp .dev.vars.example .dev.vars   # add your CoinGecko key (a free Demo key works)
npx wrangler dev                 # or: npx wrangler deploy, then wrangler secret put COINGECKO_API_KEY
npm test
```

Then set `API_URL` in `constants/app-config.ts` to your Worker.

## Testing on an emulator

Install the official Mobile Wallet Adapter test wallet (`fakewallet-v1-debug.apk` from [solana-mobile/mobile-wallet-adapter releases](https://github.com/solana-mobile/mobile-wallet-adapter/releases)) and `litmus.apk`. The camera scan works with the emulator's virtual scene or a webcam. Paste or search also works. The test wallet signs in, but it holds no SOL, so a buy stops at the simulation step with "This wallet has no SOL yet. Nothing was sent." Use a funded wallet to complete a buy.

## License

MIT
