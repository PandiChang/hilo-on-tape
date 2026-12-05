# Submission draft — X Layer TapeOut Accelerate

Submit via the form on https://web3.okx.com/xlayer/build-x-series
before **2026-12-07 23:59 UTC (2026-12-08 07:59 CST)**.

## Project description (form text)

**Product.** HiLo on Tape is a higher/lower duel refereed by on-chain
circuits. A player stakes play credits on "over" or "under 8"; the
next block's hash draws a number 0–15; three TapeOut circuits taped
out on X Layer then decide the outcome — `hilo_win` (did the side
match), `stake_cap` (a 16-bit comparator enforcing the 500-credit
table limit), and `lucky_seven` (a 10x jackpot when the draw lands on
7). The game contract only keeps score and pays out: the win/loss
decision itself is made by 67 NAND gates whose netlists are public
and exhaustively tested (every input combination, up to all 65,536
for the comparator). A built-in inspector panel lets anyone query the
processor directly — evaluation is a read call — and watch the gates
rule on a draw before betting on it.

**Target users and how we reach them.** Casual Web3 players who
already hold an OKX Wallet and play mini-games on X Layer, plus
TapeOut/FabX community members who build and collect circuits.
Reach: launch inside the FabX/TapeOut community channels, a public
leaderboard of biggest circuit-ruled wins, and seasonal tables
(new circuit, new limits) that give existing players a reason to
share. The inspector panel doubles as an onboarding tool for the
TapeOut-curious: five minutes of playing teaches what a processor is.

**Revenue model.** The production version replaces play credits with
a staked prize pool. Winners are paid 1.9x against fair odds of 2.0x
for an even two-sided draw; that spread is the table's margin, split
between the pool's liquidity backers and the operator. Limited-run
tables (a themed circuit taped out for an event, e.g. a holiday
jackpot circuit) are sold to community/event sponsors as a
promotional placement. No token sale, no deposits in this build.

**Why users pay and stay.** The referee is the product: players can
verify — personally, in the page, for free — that the house cannot
move the goalposts, because the goalposts are a fixed netlist.
Retuning the game means taping out a visibly new circuit, not
editing a server config. Fresh circuits per season, a lucky-7
jackpot chase, and a public record of every circuit decision give
players new things to come back to that a conventional mini-game
cannot copy without adopting the same transparency.

**How TapeOut is used.** Three custom circuits (netlists generated
by our own Python builder, exhaustively simulated) taped out into a
dedicated processor on X Layer mainnet via the TapeOut factory.
The game contract calls `processor.eval` inline during bet placement
(stake cap) and settlement (win + jackpot). The frontend also calls
`eval` directly for the inspector. Nothing about the game's outcome
is computed in Solidity or off-chain.

## Addresses & links (deployed 2026-12-05)

- Processor (X Layer mainnet, chain 196): `0x2e69c64F7F19293F407798ceE34D4C47964A5722`
  - Circuit 1 `hilo_win` (5 gates) · Circuit 2 `stake_cap` (55 gates) · Circuit 3 `lucky_seven` (7 gates)
- HiLoGame contract: `0xc12708bc260b954649e8E8d037Bf23aD64f7450c`
- Repo: https://github.com/PandiChang/hilo-on-tape
- Frontend: `TBD — fill in the hosted page URL at submission time`
  (static hosting of `frontend/`; DeWEB packaging is a stretch goal)
- Demo video (≤ 3 min): final cut saved locally at
  **`demo/hilo-demo.mp4`** (63.6 s, ~3.9 MB, captioned screen
  recording of a real mainnet round — claim → bet → a 501 stake
  refused by circuit 2 → settled draw). **Fill in the hosted URL
  here once the repo upload lands.** Shooting script:
  `docs/VIDEO-SCRIPT.md` — the trust problem
  in online mini-games → what a taped-out circuit is → one full round
  played live on mainnet (claim → bet → settle, with the explorer as
  proof) → what each of the three circuits does → who it is for and
  how it earns.

## Status

Done and verified on mainnet (see `DEPLOY-VERIFY.md`):

- Processor created on X Layer mainnet; all three circuits taped out
  (67 NAND minted in one call) and probed on-chain — every probe
  answers as designed.
- HiLoGame deployed against that processor. A full round
  (claim 1,000 → bet 50 → settle, drawn 9, payout 95) was dry-run
  against the real deployed contracts on a local fork; stakes
  1/2/50/100/500 pass the circuit cap, 501 is rejected by the circuit.
- Addresses are filled into `frontend/app.js` CONFIG; the page talks
  to the deployed contracts, and its inspector reads the processor
  directly.

Still to do before the deadline (2026-12-07 23:59 UTC):

1. Host `frontend/` and put the URL above.
2. Play one real round on mainnet and record the demo video per
   `docs/VIDEO-SCRIPT.md`; put the video URL above.
3. Submit this form.
