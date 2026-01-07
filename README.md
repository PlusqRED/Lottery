# CryptoLottery Smart Contracts

This repo contains the lottery smart contracts with Chainlink VRF integration for provably fair random number generation.

## Quick Commands

### Install Dependencies
```bash
npm install
# or
yarn install
```

### Build All Projects
```bash
npm run build
# or
yarn build
```

### Run Tests
```bash
cd projects/lottery
npx hardhat test
```

### Deploy Lottery
```bash
cd projects/lottery
npx hardhat run scripts/deploy.ts --network <network-name>
```

## Project Structure

| Project | Description | Solidity |
| ------- | ----------- | -------- |
| [Lottery](./projects/lottery) | Decentralized lottery with Chainlink VRF | 0.8.4 |

## Development

```bash
# Compile contracts
cd projects/lottery
npx hardhat compile

# Run tests with gas reporting
npx hardhat test

# Clean artifacts
npx hardhat clean
```
