# Post-deployment verification — HiLo on Tape (X Layer mainnet, chain 196)

Checked 2026-12-05, after the owner's signing session (~23:20 CST).
**Read-only**: every check below is `eth_call` / `eth_getCode` /
`eth_getStorageAt` against `https://rpc.xlayer.tech` (block height
77,715,089 at check time). No transaction was sent, nothing was
signed. Selectors were computed with a self-tested pure-Python
Keccak-256 (empty-string digest and the `transfer`/`balanceOf`
selectors reproduced exactly before any call was made).

## Addresses under test

- Processor: `0x2e69c64F7F19293F407798ceE34D4C47964A5722`
- HiLoGame: `0xA8b5F5b078315f3E9aBa94F37C83bd920348259c`

## HiLoGame — public state, all as deployed

| Read | Result | Expected |
|---|---|---|
| `eth_getCode` size | 3,321 B | 3,321 B ✓ |
| `processor()` | `0x2e69c64f…7964a5722` | the processor above ✓ |
| storage slot 0 (raw) | same address | cross-check of `processor()` ✓ |
| `CIRCUIT_WIN()` | 1 | 1 ✓ |
| `CIRCUIT_STAKE_CAP()` | 2 | 2 ✓ |
| `CIRCUIT_JACKPOT()` | 3 | 3 ✓ |
| `CLAIM_AMOUNT()` | 1,000 | 1,000 ✓ |
| `WIN_PAYOUT_BPS()` | 19,000 (1.9x) | ✓ |
| `JACKPOT_PAYOUT_BPS()` | 100,000 (10x) | ✓ |
| `SETTLE_WINDOW()` | 256 blocks | ✓ |
| `betCount()` | 0 | 0 — no bets yet ✓ |

The processor binding inside the game contract is confirmed two
independent ways (getter + raw slot 0). Circuit ID constants match
the tape-out order 1 = hilo_win, 2 = stake_cap, 3 = lucky_seven.

## Processor — circuit table

| Read | Result |
|---|---|
| `eth_getCode` size | 295 B ✓ |
| `circuitInfo(1)` | nIn 5, nOut 1, nState 0, **5 gates** (hilo_win) ✓ |
| `circuitInfo(2)` | nIn 16, nOut 1, nState 0, **55 gates** (stake_cap) ✓ |
| `circuitInfo(3)` | nIn 4, nOut 1, nState 0, **7 gates** (lucky_seven) ✓ |
| `circuitInfo(0)` / `(4)` | revert "no circuit" — table is exactly 1–3 ✓ |
| `nextId()` | 3 (reads as highest taped ID on this implementation) |

## eval probes — circuits answer correctly

Inputs packed LSB-first exactly as documented for the processor
(single bytes for circuits 1/3; two little-endian bytes for 2):

| Probe | Result | Expected |
|---|---|---|
| eval(1, drawn 9, over) `0x19` | 1 | 1 ✓ |
| eval(1, drawn 9, under) `0x09` | 0 | 0 ✓ |
| eval(1, drawn 8, over) `0x18` | 1 | 1 ✓ |
| eval(1, drawn 7, over) `0x17` | 0 | 0 ✓ |
| eval(1, drawn 7, under) `0x07` | 1 | 1 ✓ |
| eval(2, stake 500) `0xf401` | 1 | 1 ✓ |
| eval(2, stake 501) `0xf501` | 0 | 0 ✓ |
| eval(2, stake 0) `0x0000` | 1 | 1 ✓ (cap is ≤ 500) |
| eval(3, drawn 7) `0x07` | 1 | 1 ✓ |
| eval(3, drawn 8) `0x08` | 0 | 0 ✓ |

## Full-round dry run — one real defect found ⚠️

`eth_call` dry runs from a fresh address (state override used to
give it 1,000 credits, the way `claimCredits` would; nothing
persisted, nothing signed):

- `claimCredits()` — executes, would succeed ✓
- `placeBet(over, 50)` — **reverts: "stake above table limit"** ✗
- `placeBet(over, 501)` — reverts, as designed ✓

Follow-up probes isolated it. It is a **byte-order mismatch in
`CircuitIO.packStake`**, not a circuit defect:

- The circuit reads its 16 input pins LSB-first (little-endian),
  as the probes above confirm.
- `packStake` returns `abi.encodePacked(uint16(stake))`, which is
  **big-endian**. The circuit therefore sees `byteswap16(stake)`
  and the cap it enforces is effectively `byteswap16(stake) ≤ 500`.

Evidence — `placeBet` dry runs with 1,000 credits overridden in:

| Stake | Contract sends | Circuit sees | Result |
|---|---|---|---|
| 1 | `0x0001` | 256 | OK (betId 0) |
| 2 | `0x0002` | 512 | revert |
| 50 | `0x0032` | 12,800 | revert |
| 100 | `0x0064` | 25,600 | revert |
| 256 | `0x0100` | 1 | OK (betId 0) |
| 500 | `0x01f4` | 62,465 | revert |

Direct `eval(2, …)` with the exact bytes the contract emits agrees
(`0x0032` → 0, `0x01f4` → 0, `0x0001` → 1, `0x0100` → 1).

Why pre-deployment checks missed it: the sanity probes in
`scripts/DEPLOY.md` fed the processor hand-packed little-endian
bytes (`0xf501` for 501) and never the bytes `packStake` actually
produces. The processor and all three circuits are fine; the
settlement path is unaffected (circuits 1 and 3 take single-byte
inputs — no byte order to get wrong, and their probes all pass).

**Fix (needs one new owner-signed deployment):** make `packStake`
emit little-endian — `abi.encodePacked(uint8(stake), uint8(stake >> 8))`
— and redeploy **HiLoGame only**. The processor and circuits do not
change. After redeploying, re-fill the game address in
`frontend/app.js` and `docs/SUBMISSION.md` and re-run this check.
(The alternative — re-taping stake_cap for big-endian input — would
land it on circuit ID 4 while the game hard-codes ID 2, so it would
force the same redeploy plus a tape-out; strictly worse.)

## Frontend — can it talk to the deployed contracts?

`frontend/app.js` CONFIG now carries both deployed addresses, so
preview mode is off. Static checks:

- `node --check` passes; the ABI in `app.js` matches the deployed
  contract's functions (`credits`, `hasClaimed`, `claimCredits`,
  `placeBet`, `settle`, `betCount`, `bets`) one for one.
- The circuit inspector needs no wallet: it builds a read-only
  `JsonRpcProvider` against `https://rpc.xlayer.tech` and packs its
  probe as a single byte (`drawn | 0x10` for "over") — identical to
  `CircuitIO.packDraw`, so it works today against circuit 1.
- The page itself is still only local files (`index.html` +
  `app.js`, ethers 6.13.4 from the jsDelivr CDN). It needs static
  hosting before anyone can open it in a wallet browser.

## What a full round (claim → bet → settle) still needs

1. **The `packStake` fix + HiLoGame redeploy above.** Without it,
   ordinary stakes (the UI defaults to 50) always revert at the
   circuit cap check — a full round cannot be played as designed.
   This is the only code change; it needs the owner wallet to sign
   one deployment transaction, then the address re-fill.
2. **Frontend hosting** — put `frontend/` on any static host so the
   page can be opened inside OKX Wallet / MetaMask (chain 196).
3. **Three wallet-signed transactions by the player**, in order:
   - `claimCredits()` — once per address, grants 1,000 credits.
   - `placeBet(over, stake)` — commits to the next block.
   - `settle(betId)` — must land after the commit block and within
     256 blocks of it, or the draw expires. Anyone may call it, but
     the frontend sends it from the player's wallet.
   Everything else in the round (balance/bet reads, the inspector)
   is read-only and already works.

## Fix applied — 2026-12-05 23:2x CST (see RECHECK.md, 修复轮)

`CircuitIO.packStake` now emits little-endian
(`abi.encodePacked(uint8(stake), uint8(stake >> 8))`); it was the
only multi-byte packer in the contracts — `packDraw` /
`packDrawOnly` are single-byte and were left alone. Recompiled with
the original settings (solc 0.8.36, optimizer on, 200 runs —
confirmed by reproducing the originally embedded creation bytecode
byte-for-byte up to the metadata hash): zero errors, new creation
bytecode 3,467 B, runtime 3,333 B.

Dry-run on an anvil fork of X Layer mainnet (fork height
77,715,081) with the **new** HiLoGame pointed at the **real**
processor: after `claimCredits` (1,000), `placeBet` passed for
stakes 1, 2, 50, 100 and 500 (eth_call + real sends, credits
deducted exactly) and stake 501 reverted `stake above table limit`
on eth_call from a full balance. The probe the first round missed —
the bytes the contract itself emits — was captured with
`debug_traceTransaction`: placeBet(50) sends eval(2, `0x3200`),
placeBet(500) sends eval(2, `0xf401`), settle sends eval(1, `0x15`)
and eval(3, `0x05`) for drawn 5 / over. All little-endian, all as
designed.

The deploy helper's step 7 now embeds the new bytecode (verified
byte-identical to the compiler output) and notes that re-running
step 7 alone redeploys the game with the same processor address.
Still outstanding: owner signs the one redeploy transaction, then
the new game address is re-filled into `frontend/app.js` /
`docs/SUBMISSION.md` and this checklist is re-run against it.

## Redeployment verification — fixed HiLoGame (2026-12-05 23:52 CST)

The owner redeployed HiLoGame from the helper's step 7 using the
"existing processor" shortcut. **Read-only + local fork only** —
no mainnet transaction was sent by this check.

- **New HiLoGame: `0xc12708bc260b954649e8E8d037Bf23aD64f7450c`**
- Old buggy game `0xA8b5F5b0…348259c` is superseded — do not use.
- Deployment tx:
  `0xea6e3ac885be5cdf2ea62105e86b74a32a24359120f4a6e4db18cf48be5de9c8`
  (prefix matches the owner's screenshot `0xea6e3ac885be…`),
  block 77,716,494, from the owner wallet `0x111111ca…cf01fefa`,
  nonce 12, **status 1**, gasUsed 798,287, contractAddress = the
  new game above.

### Mainnet reads on the new contract — all as expected

| Read | Result | Expected |
|---|---|---|
| `eth_getCode` size | 3,333 B | 3,333 B (fixed build runtime; old was 3,321 B) ✓ |
| `processor()` | `0x2e69c64f…7964a5722` | the original processor ✓ |
| `CIRCUIT_WIN / STAKE_CAP / JACKPOT` | 1 / 2 / 3 | 1 / 2 / 3 ✓ |
| `CLAIM_AMOUNT` | 1,000 | 1,000 ✓ |
| `WIN_PAYOUT_BPS` | 19,000 (1.9x) | ✓ |
| `JACKPOT_PAYOUT_BPS` | 100,000 (10x) | ✓ |
| `SETTLE_WINDOW` | 256 | 256 ✓ |
| `betCount` | 0 | 0 — no bets yet ✓ |

### Full-round dry run against the REAL deployed contract

Anvil fork of X Layer mainnet (fork height 77,716,907, chain 196),
fresh player address, the actual mainnet-deployed game contract
and the actual processor — not a fresh copy:

- `claimCredits()` — success, credits = 1,000 ✓
- `placeBet` stake matrix (eth_call): stakes **1 / 2 / 50 / 100 /
  500 all pass**; **501 reverts `stake above table limit`** ✓
- `placeBet(over, 50)` real fork send — success, credits
  1,000 → 950, bet 0 recorded with commitBlock 77,716,910.
- `debug_traceTransaction` (callTracer) on that bet: the game
  STATICCALLs the processor with eval input decoding to
  **circuit 2, bytes `0x3200`** — 50 little-endian, the exact
  bytes the buggy build got wrong ✓ (the processor internally
  DELEGATECALLs its component contract with the same input).
- `settle(0)` after mining past the commit block — success.
  Bet settled: **drawn 9, over bet wins, payout 95** = 50 × 1.9
  exactly per `WIN_PAYOUT_BPS`; credits 950 → 1,045 ✓.

### Conclusion

The fixed HiLoGame is verified end-to-end on the real deployment:
state, circuit binding, stake cap, byte order and settlement math
all check out. The new address has been re-filled into
`frontend/app.js` (CONFIG.gameAddress) and `docs/SUBMISSION.md`;
the old address no longer appears in `frontend/` or `docs/`.
Remaining: frontend hosting, one real mainnet round for the demo,
the ≤3-min video, and the official submission form.
