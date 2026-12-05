# Deployment checklist — X Layer mainnet (chain 196)

Everything up to the "signing" heading is done or can be done without
a wallet. Everything under it needs the project owner's wallet and a
small OKB balance on X Layer mainnet. Do not substitute the receiving
(payout) wallet for signing — deployment uses the designated test /
signing wallet only.

## Already done (no wallet needed)

- [x] Circuits generated and exhaustively simulated
      (`cd circuits && python3 gen_circuits.py` — all checks pass)
- [x] Contracts compile clean (solc 0.8.x, zero errors)
- [x] Factory presence verified by RPC: mainnet 196 has code at
      `0x1f09daefa827f02cbb40967cc91b259763760761`; testnet 1952 has
      none — mainnet is the only route for TapeOut circuits.

## Before signing anything

1. ~~Confirm the processor creation flow and the exact `eval` ABI~~ —
   done, see "Verification results" below. No change to
   `contracts/TapeOutProcessor.sol` was needed.
2. ~~Confirm how a netlist becomes a taped-out circuit~~ — done.
   Factory-direct call sequence chosen over the FabX console; our
   JSON netlists are converted to TAP-02 bytes by
   `circuits/to_tap02.py` (output in `circuits/tap02/`).
3. ~~Estimate the OKB needed~~ — done, see the cost table below.
   Funding target for the signing wallet: **0.05 OKB + 0.2 BEM**
   (see "Verification results").

## Verification results (2026-12-05, read-only, X Layer mainnet)

Sources: ViperX open-source repo (github.com/ritesh59697/ViperX —
`contracts/src/interfaces/ITapeOut.sol`, `contracts/script/TapeOutRiskCircuits.s.sol`,
vendored TAP-02 reference evaluator), live RPC reads against
`https://rpc.xlayer.tech`, and the captain's #210 field notes.
Selectors in the ViperX interface were checked against deployed
bytecode by its authors on 2026-11-13; everything below that could be
re-checked by a read call was re-checked today.

### eval ABI — confirmed, no contract change

- On-chain signature is exactly ours:
  `eval(uint256 id, bytes inputs) view returns (bytes outputs)`.
  Inputs are bit-packed LSB-first (bit i = input i), outputs come
  back packed the same way, single-output circuits return one byte
  whose bit 0 is the answer — precisely what `CircuitIO` assumes.
- Live probes against the ViperX processor
  `0xb57b56034e2dc25161e2512CfC40b24EA3bee1Fb` (circuit 1 is
  "leverage×100 ≤ 2000", circuit 4 is "cooldown ≥ 10 s"):
  eval(1, 0xf401)=0x01, eval(1, 0xd007)=0x01, eval(1, 0xc409)=0x00,
  eval(4, 0x0500)=0x00, eval(4, 0x0a00)=0x01 — all as expected.
- The processor also exposes `circuitInfo(id) → (nIn, nOut, nState,
  gateCount)`, `netlist(id)`, `nextId()`, `TAPEOUT_FEE()`,
  `transistorsContract()`. HiLoGame does not need them; the deploy
  helper uses `circuitInfo` to confirm taped circuits.
- Contracts recompiled with solc 0.8.36 after this check: zero
  errors, `TapeOutProcessor.sol` untouched.

### Creation / mint / tape-out flow — factory-direct (chosen)

FabX (fabx.tech) is a community miner front-end with a design
canvas; the official front-end mint path is the one with the known
bug (protocol fee stuffed into the mint call's OKB value, no BEM
approve step). The factory-direct sequence below is the route
ViperX actually shipped with, and it is what `deploy-helper/` walks
through, one wallet confirmation per step:

1. `BEM.approve(factory, factory.deployFee())` — deployFee read
   live: **0.1 BEM**.
2. `factory.createCPU("HiLo on Tape", "HILO", story, 67, 0)` —
   pulls the 0.1 BEM. **Returns the transistors contract, not the
   processor.** Processor address = `factory.cpuAt(cpuCount_before)`
   (or the `CPUCreated` event). supplyCap 67 = our total gate
   count; mintPrice 0 because we mint only for ourselves.
3. `BEM.approve(transistors, transistors.protocolFee())` —
   protocolFee read live: **0.01 BEM** per mint call.
4. `transistors.mint(NAND(), 67)` with **value = 0** — one call,
   one protocol fee. (NAND id read live = 0, LATCH = 1.)
   This is the step the captain had to hand-roll (his mint was
   `mint(0, 484)`); the helper page hard-codes value 0.
5. Per circuit: `processor.tapeout(netlist, nIn, nOut)` with
   value = `processor.TAPEOUT_FEE()` — read live on the ViperX
   processor: **0.0013 OKB**, matching the captain's receipt.
   tapeout burns the caller's NAND balance; IDs come back
   sequentially starting at 1 on a fresh processor.

### Netlist encoding — converted and triple-checked

- TAP-02 wire format: signals 0/1 are constants, inputs follow in
  order, each gate's output is the next signal; a NAND element is
  `0x00` + two 3-byte big-endian operand numbers (7 bytes/gate);
  the circuit outputs are the last signals.
- `circuits/to_tap02.py` converts our named-signal JSON to that
  format (`circuits/tap02/*.json`): hilo_win 35 B, stake_cap 385 B,
  lucky_seven 49 B. Each converted netlist was run through the
  TAP-02 reference evaluator and matched the named simulation on
  every input (32 / 65,536 / 16 cases).
- Format cross-check: the netlist bytes stored on chain for
  ViperX circuit 1 are byte-identical to their repo JSON, decode
  under the same reference evaluator, and reproduce x ≤ 2000 on
  all 65,536 inputs. Same 7 bytes/gate as our converter.

### Cost table (live reads, 2026-12-05 ~20:35 CST)

| Item | Amount | Notes |
|---|---|---|
| BEM for deployFee | 0.1 BEM | pulled by createCPU |
| BEM for mint protocolFee | 0.01 BEM | one mint call covers all 67 gates |
| BEM mintPrice | 0 | we set our own processor's price to 0 |
| **BEM total** | **0.11 BEM** (fund 0.2) | ≈ $1.6 at ~$8/BEM |
| OKB tapeout fees | 3 × 0.0013 = 0.0039 OKB | TAPEOUT_FEE, live read |
| OKB gas (all ~8 txs) | < 0.001 OKB | gas price 0.02 gwei; even 20M gas ≈ 0.0004 OKB |
| **OKB total** | **≈ 0.005 OKB** (fund 0.05) | ≈ $3.7 at $73.4/OKB |

Prices: OKB ≈ $73.4 (CoinGlass, updated 2026-12-05 16:11 CST).
BEM ≈ $7–8.3 (X Layer Uniswap V3 BEM/WOKB pool, ~$40K liquidity;
DexView/Transit quotes 2026-12-03…05). BEM on X Layer is token
`0x60e62Efa9405d6873C5deaBD4E6CC91c25363952` (8 decimals) — the
address the factory's `bem()` returns.

**Getting BEM**: swap OKB → BEM on X Layer inside OKX Wallet's
DEX (aggregator routes to the Uniswap V3 BEM/WOKB pool); about
0.02 OKB buys 0.2 BEM. The market contract
`0xd89f358c48a7B632c9845af2a02A32eB90DD75DB` is a small
factory-linked stub, not a BEM exchange — don't try to buy there.
Fallback: buy BEM on BNB Chain and bridge via its LayerZero OFT
adapter (ViperX's `script/bridge-bem.sh` documents the flow);
slower and needs BNB for fees, only worth it if the X Layer pool
is empty. The signing wallet currently holds 0 OKB and 0 BEM
(RPC-checked today), so funding is the only blocker left.

## Signing steps (owner wallet, mainnet OKB)

Walk these in `deploy-helper/index.html` — it performs exactly the
verified sequence in "Verification results" (BEM approve → createCPU
→ BEM approve → mint value=0 → tapeout ×3 → eval probes → deploy),
reading every fee live from chain. The list below is the summary.

4. Create the processor through the TapeOut factory.
5. Mint the components and tape out the three circuits, in order, so
   the IDs land as 1 = hilo_win, 2 = stake_cap, 3 = lucky_seven
   (HiLoGame's constants assume this order; if the order changes,
   update the constants instead).
6. Sanity-check from the command line — evaluation is a read call:
   `eval(1, 0x19)` (drawn 9, over) must return a first byte of 1;
   `eval(2, 0xf501)` (stake 501) must return 0.
7. Deploy HiLoGame with the processor address; verify the source on
   OKLink.
8. Fill `gameAddress` / `processorAddress` in `frontend/app.js`,
   host the page, run one full round end-to-end (claim → bet →
   settle), and record the addresses in `docs/SUBMISSION.md`.
