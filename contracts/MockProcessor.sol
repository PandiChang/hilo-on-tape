// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Dev stand-in for a real TapeOut processor.
///
/// It answers `eval` with the same truth tables the three netlists in
/// ../circuits implement (each netlist is exhaustively tested in
/// Python, so these tables are known-good). Use it to develop and demo
/// the game before our own processor is taped out on X Layer mainnet —
/// and nowhere else. A submission build must point HiLoGame at the
/// real processor address.
contract MockProcessor {
    function eval(uint256 circuitId, bytes calldata input)
        external
        pure
        returns (bytes memory)
    {
        require(input.length > 0, "empty input");
        bool result;
        if (circuitId == 1) {
            // hilo_win: bit 3 of the draw vs the player's side (bit 4)
            uint8 packed = uint8(input[0]);
            bool drawnOver = packed & 0x08 != 0;
            bool choseOver = packed & 0x10 != 0;
            result = drawnOver == choseOver;
        } else if (circuitId == 2) {
            // stake_cap: 16-bit little-endian stake <= 500
            require(input.length >= 2, "stake needs 2 bytes");
            uint256 stake = uint256(uint8(input[0])) | (uint256(uint8(input[1])) << 8);
            result = stake <= 500;
        } else if (circuitId == 3) {
            // lucky_seven: draw == 7
            result = (uint8(input[0]) & 0x0f) == 7;
        } else {
            revert("unknown circuit");
        }
        return abi.encodePacked(result ? uint8(1) : uint8(0));
    }
}
