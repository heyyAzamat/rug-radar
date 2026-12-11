# Rug Radar — 3-minute demo script

Target length 2:50. Screen recording at 1440×900, dark mode. Numbers in **bold** come from the live site, so read them off the screen on the day you record.

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:20 | Home, hero headline | "Every hour about **{launches/hour}** new tokens launch on Solana. Most traders only see the winners. We followed **{N}** of them, picked at random, hour by hour. **{share dead in 1 day}** stopped trading within a day." |
| 0:20–0:45 | Scroll to the survival chart, hover the 1-hour and 1-day points, hover a launchpad line | "This is the survival curve. After one hour only **{1h}%** still trade; after a day, **{1d}%**. Each line is a launchpad, with 95% intervals and sample sizes. 'Dead' has a strict definition: under $100 of volume in the next day, or a 90% drop from the peak. Liquidity doesn't count, because pump.fun curves show liquidity even when nobody trades." |
| 0:45–0:55 | "Still listed" bar chart | "And this is what happens next: after about a week GeckoTerminal drops inactive pools. Thirty days on, **~1%** of a launch hour is still listed." |
| 0:55–1:30 | Paste a fresh token (from today's recap) into the search → token page | "Paste any token. The score uses only its first hour of trading, the information you'd actually have. This one: **{x}%** chance it's still trading tomorrow, **{m}×** the odds of a typical launch, and here's why, in plain words. Below: live on-chain checks from Solana — mint and freeze authority, top-holder concentration — shown separately because we can't know what they were at launch for past tokens." |
| 1:30–2:05 | Methodology page: metrics table, calibration plot, ROC | "Is the score any good? We tested it the hard way: train on earlier launches, test on later ones it never saw, with an embargo so no labels leak. ROC-AUC **{auc}** on **{n}** test tokens, versus **{baseline}** for first-hour volume alone. Calibration: when it says 99%, about 99% die. We publish every number and every limitation, including the weak ones." |
| 2:05–2:30 | Click "Open as Blink" → the Blink card on the page; "Connect Phantom", click "Flag as rug", show the wallet popup (sign: ~0.000005 SOL fee, or cancel) | "Every token page is a Solana Blink. Any Blink client reads the same Action; anyone can flag a rug or vouch with one memo transaction — network fee only. Flags are read back from the chain and shown as a community signal, never mixed into the measured score." |
| 2:30–2:45 | Recap page → share card → "Share on X" | "Every day Rug Radar writes a recap from live CoinGecko data: **{launches}** tokens launched, **{dead}%** gone two days later, the breakouts and the crashes, as a card ready for X." |
| 2:45–2:55 | Wallet scan of a public wallet | "Bonus: scan a wallet and see which of your tokens are already dead." |
| 2:55–3:00 | Home + footer attribution | "Rug Radar. Data by CoinGecko, built on Solana." |

## Recording checklist
- Run `npm run recap` the same day so the recap is fresh.
- Pick the demo token from the recap's "Breakouts" list (score + reasons look interesting) and one from "Crashed".
- Keep a funded throwaway wallet for the Blink signature, or cancel at the wallet prompt.
- Cursor-hover the charts slowly; tooltips carry the intervals.
