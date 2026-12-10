# Dialect Actions Registry — submission text

Blinks unfurl on X only for Actions listed in the Dialect registry (wallet extensions such as Phantom and Backpack read it). Until approval, the `https://dial.to/?action=solana-action:…` link works for anyone.

Register through Dialect's Actions Registry form (linked from https://dial.to and Dialect's docs; the exact URL changes, so check there) with:

- **Action URL:** `https://<your-domain>/api/actions/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`
- **Website (actions.json host):** `https://<your-domain>` — `actions.json` maps `/token/*` → `/api/actions/token/*`
- **Name:** Rug Radar
- **Category:** Security / Analytics
- **Description:** Rug Radar shows the measured odds that a new Solana token keeps trading (a model trained and tested on a random sample of recent launches, with published accuracy), plus on-chain red flags (mint/freeze authority, holder concentration). The Blink lets anyone flag a token as a rug or vouch for it with a Memo transaction (network fee only; nothing is transferred). Data: CoinGecko API + Solana RPC.
- **What the transaction does:** a 0-lamport transfer from the signer to itself that lists a read-only reference key, plus an SPL Memo `rugradar:v1:<rug|vouch>:<mint>` signed by the user. No tokens or SOL leave the wallet except the network fee.
- **Contact / X:** your handle
