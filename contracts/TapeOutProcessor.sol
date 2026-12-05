// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Minimal interface for a TapeOut processor on X Layer.
///
/// A processor hosts taped-out NAND circuits under numeric IDs and
/// evaluates them through `eval`. Evaluation is a read call: it costs
/// no gas when invoked off-chain, and a contract can call it inline to
/// let the circuit — not Solidity — make a decision.
///
/// Input encoding follows the convention the ecosystem documents for
/// X Layer processors: values are packed little-endian, one bit per
/// circuit input pin, LSB first across the byte string.
///
/// NOTE before mainnet deployment: confirm this exact ABI against the
/// verified source of our processor on OKLink. The ecosystem's public
/// docs describe `eval` and the little-endian input encoding but do
/// not publish a canonical Solidity interface; if the deployed
/// processor's signature differs, this file is the only place to fix.
interface ITapeOutProcessor {
    function eval(uint256 circuitId, bytes calldata input)
        external
        view
        returns (bytes memory output);
}

/// @notice Library for packing circuit inputs the way our netlists
/// expect them, and for reading the single-bit answers back.
library CircuitIO {
    /// hilo_win / lucky_seven take the drawn number in bits 0..3 and,
    /// for hilo_win, the player's side in bit 4 (1 = over).
    function packDraw(uint8 drawn, bool over) internal pure returns (bytes memory) {
        uint8 packed = drawn & 0x0f;
        if (over) packed |= 0x10;
        return abi.encodePacked(packed);
    }

    function packDrawOnly(uint8 drawn) internal pure returns (bytes memory) {
        return abi.encodePacked(drawn & 0x0f);
    }

    /// stake_cap takes a 16-bit stake, LSB first: two little-endian bytes.
    /// (abi.encodePacked(uint16) would emit big-endian — the circuit
    /// reads pin 0 as the LSB, so the two bytes are emitted explicitly,
    /// low byte first.)
    function packStake(uint256 stake) internal pure returns (bytes memory) {
        return abi.encodePacked(uint8(stake), uint8(stake >> 8));
    }

    function firstBit(bytes memory output) internal pure returns (bool) {
        require(output.length > 0, "empty circuit output");
        return output[0] & 0x01 == 0x01;
    }
}
