# Demo video script — HiLo on Tape (≤ 3 minutes)

Format: screen recording + burned-in captions. **No voiceover** —
the story is told by the captions and what happens on screen.
Each shot lists the exact English caption lines (what the viewer
reads) and the Chinese caption points (中文字幕要点） underneath.
Planned runtime was 2:55; the **final cut is 63.6 s** — editing
dropped the waits instead of padding. Shots 1–4 below are the
plan as written before the shoot; **Shots 5–7 are the as-shot
record of the finished edit** (`demo/hilo-demo.mp4`), with the
captions actually burned in. One plan/recording difference: the
recorded bet picked **under 8**, not over — it drew 10 and lost,
and the loss airs as-is (see Shot 7). Music: quiet, low, optional.

## Shooting checklist (before you press record)

- Wallet on **X Layer mainnet (chain 196)** with a little OKB for gas.
- Use an address that has **never claimed** on this game contract —
  `claimCredits` is once per address, and the claim is shot 3.
- Browser tabs pre-open, in order: the game page (hosted frontend),
  OKLink page of the processor `0x2e69c64F…7964A5722`, OKLink page of
  the game `0xc12708bc…Bf23aD64f7450c`.
- Stake stays at the default **50**. Side: **Over / 8+**.
- Record at 1080p or better; zoom the browser to ~125% so captions
  and numbers stay readable on a phone screen.
- Settle promptly after the bet: settlement must land within
  **256 blocks** of the draw block (a few minutes on X Layer).
  Do not cut away for a long pause between shots 4 and 5.

## Shot list

### Shot 1 — The hook (0:00–0:15)

- **画面：** Black screen, caption only. Then a quick montage: any
  generic online mini-game page, a server room stock clip — 2–3
  fast cuts, nothing from our product yet.
- **EN captions:**
  - "Every online game has a referee."
  - "Usually it's code on someone's server — and you just have to trust it."
  - "We replaced the referee with a chip."
- **中文字幕要点：** 每个线上游戏都有一个裁判；通常是别人服务器里的代码，你只能选择相信；我们把裁判换成了一颗芯片。

### Shot 2 — What a taped-out circuit is (0:15–0:40)

- **画面：** OKLink page of our processor. Zoom to the contract
  address. Cut to the repo's circuit table (README: three circuits,
  67 NAND gates). Highlight circuit rows one by one.
- **EN captions:**
  - "TapeOut lets you tape out real logic circuits on-chain — NAND gates, wired into a netlist, frozen forever."
  - "This is our processor on X Layer mainnet. It hosts three circuits: 67 gates in total."
  - "The netlists are public. Anyone can simulate every input — we did: all 65,536 combinations of the big one."
- **中文字幕要点：** TapeOut 能把真实逻辑电路「流片」到链上——NAND 门连成的网表，永久定格；这是我们部署在 X Layer 主网的处理器，装着三条电路、共 67 个门；网表公开、人人可验，最大的那条我们跑完了全部 65,536 种输入。

### Shot 3 — Connect and claim (0:40–0:55)

- **画面：** The game page. Click **Connect wallet**, approve in the
  wallet. Credits show 0 → click **Claim 1,000 free credits**,
  approve → credits show **1,000**.
- **EN captions:**
  - "The game: HiLo. Pick a side — 8 or higher, or under 8."
  - "First, claim 1,000 play credits. One claim per address, no deposits."
- **中文字幕要点：** 游戏叫 HiLo，选边——8 或更高，或者小于 8;先领 1,000 免费积分，一个地址只能领一次，不用充值。

### Shot 4 — Place the bet (0:55–1:20)

- **画面：** Click **Over / 8+**, stake stays **50**, click
  **Place bet**, approve. Status line appears: "Bet #0 placed.
  Settle it once block N lands." Show the bets table row: over · 50 ·
  waiting. Quick cut to OKLink: the BetPlaced transaction.
- **EN captions:**
  - "We bet 50 on 'over'. Before the bet is accepted, circuit 2 — a 55-gate comparator — checks the stake against the 500 table limit. On-chain, inside the transaction."
  - "The draw is the next block's hash. Nobody knows it yet — not us, not the player."
- **中文字幕要点：** 我们押 50 分、选「大」。注单被接受前，电路 2（55 门比较器）先在交易内部验注额有没有超过 500 的桌限；开奖数取自下一个区块的哈希，此刻谁都不知道——我们不知道，玩家也不知道。

### Shot 5 — One over the limit (final cut ≈ 0:36–0:50)

- **画面：** Back on the game page, the stake field is changed to
  **501** and **Place bet** is clicked. The status line first reads
  "Placing bet — circuit 2 checks the stake on-chain…", then the
  rejection lands and is **freeze-framed for 2 s**: "Bet failed:
  stake above table limit — that verdict came from circuit 2
  (stake_cap) itself, not from this page." No wallet prompt ever
  appears — the transaction dies in estimation, on the circuit's
  say-so.
- **EN captions:**
  - "Now we try to bet 501 — one over the table limit."
  - (the on-page verdict line above carries the second beat)
- **中文字幕要点：** 试着押 501，只比桌限多 1。注单被链上拒绝，页面上的判词点名：这是电路 2（stake_cap）本人的裁决，不是网页拦下来的——钱包弹窗根本没出现。

### Shot 6 — Ask the circuits yourself (final cut ≈ 0:48–0:54)

- **画面：** The page scrolls down to the **Circuit inspector**:
  "These are the same three circuits that judge real bets:", with
  the draw / stake inputs (pre-filled 9 / 50) and the ask button.
- **EN captions:**
  - "The same three circuits judge every bet. Anyone can ask them directly — read-only, no wallet needed."
- **中文字幕要点：** 判每一注的都是这三条电路；任何人都能在页面下方的检查器里直接向处理器发问——只读调用，不用连钱包、不用花钱。

### Shot 7 — The verdict, then where to verify (final cut ≈ 0:54–1:04)

- **画面：** Close-up of the settle screenshot, slowly pushing in
  on the **Your bets** row: `#0 · under · 50 · Draw 10 · lost`
  (draw block 77,717,996; settled inside the 256-block window).
  Then the **end card** (4 s): "HiLo on Tape — Live on X Layer
  mainnet · chain 196", the processor and HiLoGame addresses in
  full, and `github.com/PandiChang/hilo-on-tape`.
- **EN captions:**
  - "The draw was 10. 'Under 8' loses — the circuit judged, the page just reports it."
  - (end card text is the画面 itself)
- **中文字幕要点：** 开奖数是 10，押「小」输——电路判的，网页只是播报。输局照播不重录：裁判是芯片，判赢判输都留在链上可查。片尾卡把两个合约地址和仓库地址留全，评委可以自己上链核验。
