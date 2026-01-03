// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockRandomNumberGenerator {
    uint256 private latestLotteryId;
    uint32 private randomResult;

    function getRandomNumber(uint256 seed) external {
        // псевдо-рандом для локальных тестов
        randomResult = uint32(uint256(keccak256(abi.encodePacked(seed, block.timestamp))) % 1_000_000);
        latestLotteryId++;
    }

    function viewLatestLotteryId() external view returns (uint256) {
        return latestLotteryId;
    }

    function viewRandomResult() external view returns (uint32) {
        return randomResult;
    }
}
