# CryptoLottery

## Description

A decentralized lottery system built with Chainlink's VRF for provably fair randomness.

## Quick Start

### Install Dependencies
```bash
npm install
```

### Compile Contracts
```bash
npx hardhat compile
```

### Run Tests
```bash
npx hardhat test
```

### Deploy
```bash
# Deploy to testnet
npx hardhat run scripts/deploy.ts --network testnet

# Deploy to mainnet
npx hardhat run scripts/deploy.ts --network mainnet
```

## Architecture

- **CryptoLottery.sol**: Main lottery contract managing tickets, draws, and prizes
- **RandomNumberGenerator.sol**: Chainlink VRF integration for random number generation
- **ICryptoLottery.sol**: Lottery interface
- **IRandomNumberGenerator.sol**: RNG interface