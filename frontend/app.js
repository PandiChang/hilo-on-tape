// HiLo on Tape — frontend logic.
//
// Talks to two contracts on X Layer mainnet (chain 196):
//   - HiLoGame: the ledger (credits, bets, payouts)
//   - the TapeOut processor: read directly in the inspector panel
//
// Fill in the addresses after deployment. While GAME_ADDRESS is empty
// the page runs in preview mode: it explains itself and refuses to
// pretend a bet happened.

const CONFIG = {
  chainId: 196,
  rpc: "https://rpc.xlayer.tech",
  gameAddress: "0xc12708bc260b954649e8E8d037Bf23aD64f7450c", // HiLoGame (fixed build), redeployed 2026-12-05
  processorAddress: "0x2e69c64F7F19293F407798ceE34D4C47964A5722", // our TapeOut processor on X Layer
};

const GAME_ABI = [
  "function credits(address) view returns (uint256)",
  "function hasClaimed(address) view returns (bool)",
  "function claimCredits()",
  "function placeBet(bool over, uint256 stake) returns (uint256)",
  "function settle(uint256 betId)",
  "function betCount() view returns (uint256)",
  "function bets(uint256) view returns (address player, bool over, uint256 stake, uint256 commitBlock, bool settled, uint8 drawn, uint256 payout)",
  "event BetPlaced(uint256 indexed betId, address indexed player, bool over, uint256 stake, uint256 commitBlock)",
  "event Settled(uint256 indexed betId, uint8 drawn, bool won, bool jackpot, uint256 payout)",
];

const PROCESSOR_ABI = [
  "function eval(uint256 circuitId, bytes input) view returns (bytes)",
];

const $ = (id) => document.getElementById(id);
const status = (msg) => { $("status").textContent = msg || ""; };

// Prefer the contract's own revert reason ("stake above table limit",
// "not enough credits", …) over ethers' generic wrappers, and say so
// plainly when the user simply declined in the wallet.
const errText = (e) => {
  if (!e) return "unknown error";
  if (e.reason) return e.reason;
  if (e.code === "ACTION_REJECTED" || e.code === 4001) {
    return "rejected in the wallet — nothing was signed or sent";
  }
  return e.shortMessage || e.message || String(e);
};

let provider, signer, account, game;
let pickedOver = false;

async function connect() {
  if (typeof ethers === "undefined") {
    status("The ethers library failed to load — check your connection and reload the page.");
    return;
  }
  if (!window.ethereum) { status("No wallet found — open this page in OKX Wallet or MetaMask."); return; }
  try {
    provider = new ethers.BrowserProvider(window.ethereum);
    let net = await provider.getNetwork();
    if (Number(net.chainId) !== CONFIG.chainId) {
      // Ask the wallet to switch to X Layer; if it doesn't know the
      // chain yet (error 4902), offer to add it with the public RPC.
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0xc4" }], // 196
        });
      } catch (sw) {
        if (sw && sw.code === 4902) {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: "0xc4",
              chainName: "X Layer",
              rpcUrls: [CONFIG.rpc],
              nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
              blockExplorerUrls: ["https://www.oklink.com/x-layer"],
            }],
          });
        } else { throw sw; }
      }
      provider = new ethers.BrowserProvider(window.ethereum);
      net = await provider.getNetwork();
      if (Number(net.chainId) !== CONFIG.chainId) {
        status("Switch your wallet to X Layer mainnet (chain 196) and reconnect.");
        return;
      }
    }
    signer = await provider.getSigner();
    account = await signer.getAddress();
    $("account").textContent = account.slice(0, 6) + "…" + account.slice(-4);
    if (CONFIG.gameAddress) {
      game = new ethers.Contract(CONFIG.gameAddress, GAME_ABI, signer);
      $("placeBet").disabled = false;
      await refresh();
    } else {
      status("Preview mode: contracts not deployed yet, betting is disabled.");
    }
  } catch (e) {
    status("Connection failed: " + errText(e));
  }
}

async function refresh() {
  try {
    const [bal, claimed] = await Promise.all([
      game.credits(account), game.hasClaimed(account),
    ]);
    $("credits").textContent = bal.toString();
    $("claim").disabled = claimed;
    $("claim").textContent = claimed ? "Credits claimed" : "Claim 1,000 free credits";
    await loadBets();
  } catch (e) {
    status("Could not read the game contract: " + errText(e));
  }
}

async function loadBets() {
  const count = Number(await game.betCount());
  let nowBlock = null;
  try { nowBlock = await provider.getBlockNumber(); } catch (_) { /* expiry just won't be marked */ }
  const rows = [];
  for (let i = 0; i < count; i++) {
    const b = await game.bets(i);
    if (b.player.toLowerCase() !== account.toLowerCase()) continue;
    // SETTLE_WINDOW in the contract is 256 blocks: past commitBlock+256
    // the blockhash is gone and settle() can only revert, so don't offer
    // a Settle button that is guaranteed to fail.
    const expired = !b.settled && nowBlock !== null &&
      nowBlock > Number(b.commitBlock) + 256;
    const result = b.settled
      ? (b.payout > 0 ? `+${b.payout}` : "lost")
      : expired ? "expired" : "waiting";
    rows.push(`<tr><td>${i}</td><td>${b.over ? "over" : "under"}</td><td>${b.stake}</td>` +
      `<td>${b.settled ? b.drawn : "–"}</td><td>${result}</td>` +
      `<td>${b.settled || expired ? "" : `<button class="side" onclick="settleBet(${i})">Settle</button>`}</td></tr>`);
  }
  $("bets").innerHTML = rows.length ? rows.join("") :
    '<tr><td colspan="6" class="muted">none yet</td></tr>';
}

async function settleBet(id) {
  status("Settling bet " + id + " — the circuits are deciding…");
  try {
    const tx = await game.settle(id);
    const rc = await tx.wait();
    let seen = false;
    for (const log of rc.logs) {
      try {
        const ev = game.interface.parseLog(log);
        if (ev && ev.name === "Settled") {
          seen = true;
          $("drawDisplay").textContent = ev.args.drawn;
          status(ev.args.jackpot ? "Lucky 7! Jackpot payout " + ev.args.payout
            : ev.args.won ? "Circuit says: win, +" + ev.args.payout
            : "Circuit says: the house takes this one.");
        }
      } catch (_) { /* not our event */ }
    }
    if (!seen) status("Settled — see your bets below.");
    await refresh();
  } catch (e) {
    status("Settle failed: " + errText(e));
  }
}
window.settleBet = settleBet;

$("connect").onclick = connect;
$("claim").onclick = async () => {
  status("Claiming…");
  try { await (await game.claimCredits()).wait(); status(""); await refresh(); }
  catch (e) { status("Claim failed: " + errText(e)); }
};
$("pickOver").onclick = () => { pickedOver = true; $("pickOver").classList.add("picked"); $("pickUnder").classList.remove("picked"); };
$("pickUnder").onclick = () => { pickedOver = false; $("pickUnder").classList.add("picked"); $("pickOver").classList.remove("picked"); };
$("placeBet").onclick = async () => {
  // Validate here, before any wallet prompt: BigInt("5.5") would throw
  // outside the try block and leave the page looking dead. Stakes over
  // 500 are deliberately let through — watching circuit 2 reject them
  // on-chain is the point of the demo.
  const raw = ($("stake").value || "").trim();
  if (!/^\d+$/.test(raw) || BigInt(raw) <= 0n) {
    status("Enter a whole-number stake of at least 1 credit.");
    return;
  }
  const stake = BigInt(raw);
  status("Placing bet — circuit 2 checks the stake on-chain…");
  try {
    const tx = await game.placeBet(pickedOver, stake);
    const rc = await tx.wait();
    let placed = false;
    for (const log of rc.logs) {
      try {
        const ev = game.interface.parseLog(log);
        if (ev && ev.name === "BetPlaced") {
          placed = true;
          $("commitBlock").textContent = ev.args.commitBlock;
          status("Bet #" + ev.args.betId + " placed. Settle it once block " +
                 ev.args.commitBlock + " lands.");
        }
      } catch (_) { /* not our event */ }
    }
    if (!placed) status("Bet placed — find it in your bets below.");
    await refresh();
  } catch (e) {
    const why = errText(e);
    status("Bet failed: " + why +
      (why.includes("stake above table limit")
        ? " — that verdict came from circuit 2 (stake_cap) itself, not from this page."
        : ""));
  }
};

// Circuit inspector: raw eth_calls against the processor. No wallet,
// no gas — evaluation is a read. Asks all three circuits the same
// questions the game contract asks them during a real round, with the
// same input packing (CircuitIO in contracts/TapeOutProcessor.sol).
$("inspRun").onclick = async () => {
  if (!CONFIG.processorAddress) {
    $("inspOut").textContent = "processor not taped out yet";
    return;
  }
  if (typeof ethers === "undefined") {
    $("inspOut").textContent = "the ethers library failed to load — reload the page";
    return;
  }
  const drawn = Math.max(0, Math.min(15, Math.trunc(Number($("inspDraw").value || 0))));
  const stakeRaw = ($("inspStake").value || "").trim();
  if (!/^\d+$/.test(stakeRaw) || Number(stakeRaw) > 65535) {
    $("inspOut").textContent = "stake probe needs a whole number between 0 and 65,535 (the circuit reads 16 bits)";
    return;
  }
  const stake = Number(stakeRaw);
  $("inspOut").textContent = "asking the processor…";
  try {
    const read = new ethers.JsonRpcProvider(CONFIG.rpc);
    const proc = new ethers.Contract(CONFIG.processorAddress, PROCESSOR_ABI, read);
    const firstBit = (out) => (parseInt(out.slice(2, 4) || "0", 16) & 1) === 1;
    const [winOut, capOut, sevenOut] = await Promise.all([
      proc.eval(1, ethers.hexlify(new Uint8Array([drawn | 0x10]))), // bit4 set = "over"
      proc.eval(2, ethers.hexlify(new Uint8Array([stake & 0xff, (stake >> 8) & 0xff]))), // little-endian, as packStake
      proc.eval(3, ethers.hexlify(new Uint8Array([drawn]))),
    ]);
    $("inspOut").textContent =
      `drawn=${drawn}: circuit 1 (hilo_win, side=over) says ${firstBit(winOut) ? "WIN" : "LOSE"}` +
      ` · circuit 2 (stake_cap) says a stake of ${stake} is ${firstBit(capOut) ? "within the 500 limit" : "OVER the 500 limit"}` +
      ` · circuit 3 (lucky_seven) says ${firstBit(sevenOut) ? "JACKPOT" : "no jackpot"}`;
  } catch (e) {
    $("inspOut").textContent = "Inspector failed: " + errText(e);
  }
};

$("processorLine").innerHTML = CONFIG.processorAddress
  ? `Processor: <a href="https://www.oklink.com/x-layer/address/${CONFIG.processorAddress}" target="_blank" rel="noopener">${CONFIG.processorAddress}</a> (circuits 1 hilo_win · 2 stake_cap · 3 lucky_seven)`
  : "Processor: not taped out yet — see ../docs/SUBMISSION.md for the remaining steps.";
$("gameLine").innerHTML = CONFIG.gameAddress
  ? `Game contract: <a href="https://www.oklink.com/x-layer/address/${CONFIG.gameAddress}" target="_blank" rel="noopener">${CONFIG.gameAddress}</a> (X Layer mainnet, chain 196)`
  : "";

// If the user switches account or network mid-session, start clean
// rather than showing state read for the previous account.
if (window.ethereum && window.ethereum.on) {
  window.ethereum.on("accountsChanged", () => location.reload());
  window.ethereum.on("chainChanged", () => location.reload());
}
