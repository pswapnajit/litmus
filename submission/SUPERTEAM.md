# Long Tail: Seeker Mobile Apps track, submission answers

**Project name:** Litmus

**One-line pitch:** Scan a token's QR (or paste its address) and Litmus tells you in plain words whether it's a trap, then buys only at a price within your limit of CoinGecko's price, signed in your own wallet.

**GitHub repo:** https://github.com/pswapnajit/litmus

**APK:** https://github.com/pswapnajit/litmus/releases/latest (file `litmus.apk`)

**Demo video:** https://youtu.be/7_jQMBcB-6Y

**X handle:** @DanteXPhoenix

## How CoinGecko is used

CoinGecko is the core of Litmus. Every verdict, every price and the trade floor come from the CoinGecko onchain API:

- **The trap check:** `/onchain/networks/solana/tokens/{address}/info` gives mint and freeze authority, the honeypot flag, holder count and top-10 share, the creator's holding, the GeckoTerminal score and verification. `/tokens/{address}` gives liquidity, price and the CoinGecko listing. `/tokens/{address}/pools` gives pool age, 24h buys against sells, and the price move. Each check is one sentence a non-expert can act on, and tapping it shows the CoinGecko field behind it.
- **The copycat check:** when a token isn't listed, `/onchain/search/pools?include=base_token` finds the listed token with the same symbol, so the app can say "this is not the real SKR" and offer a one-tap check of the real one. Two fake SKR tokens trade on Solana today.
- **Pool QR codes:** `/onchain/networks/solana/pools/{address}` resolves a scanned DEX Screener or GeckoTerminal pool to its token.
- **The price guard:** `/tokens/multi/{SOL},{token}` values both sides of a buy. If Jupiter's route gives you more than your limit (1%, 3% or 5%) below CoinGecko's price, Litmus refuses to build the trade. Otherwise it sets the slippage so the onchain minimum stays above that floor, and runs the check again with fresh prices at signing time.

Every screen that shows CoinGecko data says "Data from CoinGecko" and links to it. The CoinGecko key stays in a Cloudflare Worker, and the APK holds no API keys.

## How Solana and Mobile Wallet Adapter are used

- Built from the official Solana Mobile template (`npx solana-mobile create --template expo-web3js-minimal`; that is the repo's first commit). It is a native Android app made with Expo and React Native.
- **Connect = Sign In With Solana over MWA:** one wallet prompt connects and signs a free sign-in message. The Litmus API checks the Ed25519 signature before it shows the SEEKER badge. The badge comes from a Seeker Genesis Token check (a Token-2022 group member of `GT22s89…99Te`), so it can't be claimed by pasting someone else's address.
- **Buy = `signAndSendTransactions` over MWA:** Litmus builds a Jupiter swap (SOL to the token, with the guarded onchain minimum) and simulates the exact transaction first, so a swap that would fail never reaches the wallet. You approve the swap in Seed Vault, Phantom, Solflare or any MWA wallet, and Litmus polls the signature until it confirms, then links to Solscan.
- Runs on mainnet, because Jupiter routes and CoinGecko prices are mainnet. The app reads through a read-only RPC proxy, so no RPC key ships in the APK.

## Feedback (optional)

The CoinGecko onchain token info endpoint is the best single source we found for rug signals: authorities, honeypot, holders and the GT score all come in one call. Two requests: `top_holders` and `trades` on the Demo plan, even rate-limited, would let a consumer app show who holds the supply. A `coingecko_coin_id` filter on `/onchain/search/pools` would make copycat detection one call.
