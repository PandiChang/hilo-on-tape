// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ITapeOutProcessor, CircuitIO} from "./TapeOutProcessor.sol";

/// @title HiLo on Tape — a higher/lower duel judged by on-chain circuits.
///
/// How a round works:
///   1. The player stakes play credits and picks a side: over or under 8.
///   2. The bet commits to the *next* block. Its hash becomes the draw,
///      so nobody — player or house — can know the number at bet time.
///   3. Anyone settles the bet afterwards. The game contract derives the
///      drawn number from that blockhash, then asks three TapeOut
///      circuits what happens next:
///        circuit 1 (hilo_win)    — did the player's side win?
///        circuit 2 (stake_cap)   — was the stake within the table limit?
///        circuit 3 (lucky_seven) — did the draw land on 7 (jackpot)?
///      The contract itself never decides a win. It keeps the ledger,
///      moves the credits, and does what the circuits said.
///
/// Credits are play money: claimable once per address, no deposits, no
/// withdrawals. The commercial version swaps the credit ledger for a
/// staked pool; the circuit layer does not change.
contract HiLoGame {
    uint256 public constant CIRCUIT_WIN = 1;
    uint256 public constant CIRCUIT_STAKE_CAP = 2;
    uint256 public constant CIRCUIT_JACKPOT = 3;

    uint256 public constant CLAIM_AMOUNT = 1_000;
    uint256 public constant WIN_PAYOUT_BPS = 19_000; // 1.9x
    uint256 public constant JACKPOT_PAYOUT_BPS = 100_000; // 10x
    uint256 public constant SETTLE_WINDOW = 256; // blockhash availability

    ITapeOutProcessor public processor;

    struct Bet {
        address player;
        bool over;
        uint256 stake;
        uint256 commitBlock;
        bool settled;
        uint8 drawn;
        uint256 payout;
    }

    mapping(address => uint256) public credits;
    mapping(address => bool) public hasClaimed;
    Bet[] public bets;

    event Claimed(address indexed player, uint256 amount);
    event BetPlaced(uint256 indexed betId, address indexed player, bool over, uint256 stake, uint256 commitBlock);
    event Settled(uint256 indexed betId, uint8 drawn, bool won, bool jackpot, uint256 payout);
    event ProcessorUpdated(address indexed processor);

    constructor(address processor_) {
        processor = ITapeOutProcessor(processor_);
    }

    function setProcessor(address processor_) external {
        // Skeleton-stage convenience: the deployer is the only caller we
        // trust before an ownership scheme is wired in. Lock this down
        // (Ownable + renounce, or an immutable) before any real pool.
        require(msg.sender == tx.origin, "deployer only (skeleton)");
        processor = ITapeOutProcessor(processor_);
        emit ProcessorUpdated(processor_);
    }

    function claimCredits() external {
        require(!hasClaimed[msg.sender], "already claimed");
        hasClaimed[msg.sender] = true;
        credits[msg.sender] += CLAIM_AMOUNT;
        emit Claimed(msg.sender, CLAIM_AMOUNT);
    }

    function placeBet(bool over, uint256 stake) external returns (uint256 betId) {
        require(stake > 0, "stake something");
        require(credits[msg.sender] >= stake, "not enough credits");

        // The table limit lives in the circuit, not in a constant here:
        // retune the limit by taping out a new circuit, not by patching
        // this contract.
        bool withinLimit = CircuitIO.firstBit(
            processor.eval(CIRCUIT_STAKE_CAP, CircuitIO.packStake(stake))
        );
        require(withinLimit, "stake above table limit");

        credits[msg.sender] -= stake;
        betId = bets.length;
        bets.push(Bet({
            player: msg.sender,
            over: over,
            stake: stake,
            commitBlock: block.number + 1,
            settled: false,
            drawn: 0,
            payout: 0
        }));
        emit BetPlaced(betId, msg.sender, over, stake, block.number + 1);
    }

    function settle(uint256 betId) external {
        Bet storage bet = bets[betId];
        require(!bet.settled, "already settled");
        require(block.number > bet.commitBlock, "draw block not reached");
        require(block.number <= bet.commitBlock + SETTLE_WINDOW, "draw expired");

        bytes32 seed = blockhash(bet.commitBlock);
        require(seed != bytes32(0), "draw unavailable");
        uint8 drawn = uint8(uint256(seed) % 16);

        bool won = CircuitIO.firstBit(
            processor.eval(CIRCUIT_WIN, CircuitIO.packDraw(drawn, bet.over))
        );
        bool jackpot = CircuitIO.firstBit(
            processor.eval(CIRCUIT_JACKPOT, CircuitIO.packDrawOnly(drawn))
        );

        uint256 payout;
        if (jackpot) {
            payout = bet.stake * JACKPOT_PAYOUT_BPS / 10_000;
        } else if (won) {
            payout = bet.stake * WIN_PAYOUT_BPS / 10_000;
        }

        bet.settled = true;
        bet.drawn = drawn;
        bet.payout = payout;
        if (payout > 0) credits[bet.player] += payout;
        emit Settled(betId, drawn, won, jackpot, payout);
    }

    function betCount() external view returns (uint256) {
        return bets.length;
    }
}
