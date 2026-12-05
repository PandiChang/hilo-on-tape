# HiLo on Tape

A higher/lower duel where the referee is a chip.

Pick a side — over or under 8. The next block's hash draws a number
from 0 to 15, and three TapeOut circuits taped out on X Layer decide
everything that matters: whether you won, whether your stake was
legal, and whether the draw hit the lucky 7 jackpot. The game contract
keeps the ledger and pays out. It never decides a win itself — that
job belongs to NAND gates.

## Why circuits as the referee

Casino logic normally hides inside a server or a contract's
if-statements, and players take it on trust. A taped-out circuit is
different: the decision procedure is a physical artifact on-chain —
a fixed netlist anyone can read, simulate, and exhaustively test.
Our three circuits total 67 NAND gates. Every input combination of
every circuit is verified by the generator script before anything
goes on-chain (32 / 16 / 65,536 cases respectively). If we ever want
a stricter table limit, we don't patch the game — we tape out a new
circuit and point the contract at it.

## The three circuits

| ID | Name | Gates | Job |
|----|------|-------|-----|
| 1 | `hilo_win` | 5 | win when the player's side matches the draw (draw ≥ 8 ⟺ its top bit) |
| 2 | `stake_cap` | 55 | 16-bit borrow-chain comparator: stake ≤ 500 |
| 3 | `lucky_seven` | 7 | jackpot flag when the draw is exactly 7 |

Netlists are generated, not hand-drawn: `circuits/gen_circuits.py`
builds them from NAND primitives and self-tests every one.

## Play it

**https://raw.githack.com/PandiChang/hilo-on-tape/main/frontend/index.html**

Open the page in a wallet browser (OKX Wallet works), connect on
**X Layer mainnet (chain 196)**, and:

1. **Claim 1,000 free credits** — once per address, play money only.
2. **Pick a side** (8 or higher / under 8) and stake up to **500**.
   Circuit 2 checks the stake inside the bet transaction itself;
   try 501 and watch the rejection name `stake_cap` as the judge.
3. **Settle** once the draw block lands (within 256 blocks). A win
   pays **1.9x**; a draw of exactly 7 trips circuit 3 and pays the
   **10x** jackpot.

The page also has a **circuit inspector**: type any draw and stake
and ask the processor directly — a read-only call, no wallet
needed — before you bet on the answer.

A full round played live on mainnet is in the demo video:
**`demo/hilo-demo.mp4`** (64 seconds, captioned, no voiceover) —
claim → bet → a 501 stake refused by circuit 2 → a settled draw.

## Layout

```
contracts/
  HiLoGame.sol          credits, bets, settlement, payouts
  TapeOutProcessor.sol  processor interface + input packing helpers
  MockProcessor.sol     dev stand-in with the same truth tables
circuits/
  gen_circuits.py       netlist generator + exhaustive simulator
  hilo_win.json  lucky_seven.json  stake_cap.json
frontend/
  index.html  app.js    the game page, incl. a read-only circuit inspector
deploy-helper/
  index.html            step-by-step signing page used for the deployment
docs/
  SUBMISSION.md         hackathon submission draft + what's left to do
  VIDEO-SCRIPT.md       demo video shot list (plan + as-shot record)
scripts/
  DEPLOY.md             deployment checklist, step by step
demo/
  hilo-demo.mp4         64-second captioned recording of a live mainnet round
```

## Status

Live on X Layer mainnet (chain 196) since 2026-12-05:

- Processor: `0x2e69c64F7F19293F407798ceE34D4C47964A5722`
  (circuits 1 `hilo_win` · 2 `stake_cap` · 3 `lucky_seven`)
- HiLoGame: `0xc12708bc260b954649e8E8d037Bf23aD64f7450c`

The processor and all three circuits are taped out and probed
on-chain; a full round (claim → bet → settle) has been dry-run
against the real deployed contracts on a local fork, and one real
round has been played on mainnet — see `DEPLOY-VERIFY.md`. The
frontend is hosted (link under "Play it" above), wired to the
deployed addresses, and its circuit inspector reads the processor
directly; the demo video is recorded and edited
(`demo/hilo-demo.mp4`). Remaining: the hackathon submission form.
See `docs/SUBMISSION.md`.

Credits in this build are play money — claimable once per address,
never depositable or withdrawable. The commercial version replaces
the credit ledger with a staked prize pool; the circuit layer does
not change.
