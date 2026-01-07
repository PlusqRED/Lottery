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

## Local Development Workflow

### Complete End-to-End Lottery Workflow

This example demonstrates the full lottery lifecycle from deployment to prize claims.

#### Step 1: Start Local Node (Terminal 1)
```bash
npx hardhat node
# Keep this running - it will show all transactions
```

#### Step 2: Deploy Contracts (Terminal 2)
```bash
npx hardhat run scripts/deploy.ts --network localhost
```

**Expected Output:**
```
🚀 Deploying to network: localhost
MockERC20 (USDT) deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3
MockRandomNumberGenerator deployed to: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
CryptoLottery deployed to: 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
Set deployer as operator/treasury/injector: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
✅ Local deployment completed!
```

**💡 Save these addresses for next steps!**

#### Step 3: Set Environment Variables
```bash
export LOTTERY_ADDRESS=0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
export USDT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
export RNG_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
```

#### Step 4: Start a Lottery
```bash
npx hardhat run scripts/start-lottery.ts --network localhost
```

**Expected Output:**
```
🎰 Starting Lottery on localhost
Operator Address: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
Starting lottery with parameters:
  End Time: 1/8/2026, 3:51:32 AM
  Ticket Price: 0.5 USDT
  Treasury Fee: 20%
✅ Lottery started! (Gas used: 363070)
🎟️  Lottery ID: 1
```

#### Step 5: Check Lottery Status
```bash
npx hardhat run scripts/check-lottery.ts --network localhost
```

**Expected Output:**
```
📊 Checking Lottery Status on localhost
Current Lottery ID: 1
Status: Open
Price per Ticket: 0.5 USDT
Amount Collected: 0.0 USDT
Total Tickets Sold: 0
⏰ Time remaining: 3h 59m
```

#### Step 6: Buy Tickets (Single User)
```bash
# Buy 5 tickets
NUM_TICKETS=5 npx hardhat run scripts/buy-tickets.ts --network localhost
```

**Expected Output:**
```
🎫 Buying Lottery Tickets on localhost
Buyer Address: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
Ticket Price: 0.5 USDT
Number of Tickets: 5
Total Cost: 2.4875 USDT (with discount)
💰 Minting USDT for buyer...
✅ USDT minted and approved
🎟️  Buying tickets...
✅ Tickets purchased! (Gas used: 398234)
Total Tickets Owned: 5
```

#### Step 7: Buy More Tickets (Bulk Purchase)
```bash
# Buy 20 tickets for bulk discount
NUM_TICKETS=20 npx hardhat run scripts/buy-tickets.ts --network localhost
```

**Expected Output:**
```
🎫 Buying Lottery Tickets on localhost
Number of Tickets: 20
Total Cost: 9.8 USDT (with bulk discount)
✅ Tickets purchased!
Total Tickets Owned: 25
Total Amount Collected: 12.2875 USDT
```

#### Step 8: Check Updated Balances
```bash
npx hardhat run scripts/check-balances.ts --network localhost
```

**Expected Output:**
```
💰 Checking Balances on localhost
📊 Lottery Contract Balance: 12.2875 USDT
🎰 Lottery #1 Status: Open
Amount Collected: 12.2875 USDT
👥 User Balances:
  Deployer/Operator: 0.0 USDT
  Account 1: 497.7125 USDT (after buying tickets)
```

#### Step 9: Close Lottery and Draw Numbers
```bash
npx hardhat run scripts/close-lottery.ts --network localhost
```

**Expected Output:**
```
🔒 Closing Lottery on localhost
Current Lottery ID: 1
Current Status: Open
🔒 Closing lottery...
✅ Lottery closed!
🎲 Drawing final number...
Setting final number: 1234567
✅ Final number drawn!
🎰 Final Number: 1234567
Status: Claimable

💰 Prize Breakdown:
  Bracket 0 (1 matching): 0.098 USDT per winner (5 winners)
  Bracket 1 (2 matching): 0.147 USDT per winner (3 winners)
  Bracket 2 (3 matching): 0.245 USDT per winner (2 winners)
  Bracket 3 (4 matching): 0.735 USDT per winner (1 winners)
  Bracket 4 (5 matching): 1.225 USDT per winner (0 winners)
  Bracket 5 (6 matching): 2.45 USDT per winner (0 winners)

✅ Lottery is now claimable!
```

#### Step 10: Claim Prizes
```bash
LOTTERY_ID=1 npx hardhat run scripts/claim-prizes.ts --network localhost
```

**Expected Output:**
```
🎁 Claiming Lottery Prizes on localhost
Claimer Address: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
Lottery Status: Claimable
Final Winning Number: 1234567

Total Tickets: 25
✅ Ticket #3 (1234577) - Bracket 1 (2 matching)
✅ Ticket #7 (1234517) - Bracket 0 (1 matching)
❌ Ticket #12 (1847293) - No match

🎉 Found 2 winning ticket(s)!
Total Prize: 0.245 USDT

💰 Claiming prizes...
✅ Prizes claimed! (Gas used: 145328)
Balance After: 497.9575 USDT
Received: 0.245 USDT
```

#### Step 11: Final Balance Check
```bash
npx hardhat run scripts/check-balances.ts --network localhost
```

**Expected Output:**
```
💰 Checking Balances on localhost
📊 Lottery Contract Balance: 9.8 USDT (remaining after claims)
🏦 Treasury Balance: 2.45 USDT (20% treasury fee)
👥 User Balances:
  Account 1: 497.9575 USDT (after claiming prizes)
```

#### Step 12: Stop Local Node
```bash
# In Terminal 1, press Ctrl+C
# Or from Terminal 2:
pkill -f "hardhat node"
```

### Summary of Scripts

| Script | Purpose | Environment Variables |
|--------|---------|----------------------|
| `deploy.ts` | Deploy all contracts | None |
| `start-lottery.ts` | Start a new lottery round | `LOTTERY_ADDRESS` |
| `check-lottery.ts` | View lottery status and details | `LOTTERY_ADDRESS` |
| `buy-tickets.ts` | Purchase lottery tickets | `LOTTERY_ADDRESS`, `USDT_ADDRESS`, `NUM_TICKETS` (optional) |
| `close-lottery.ts` | Close lottery and draw winning numbers | `LOTTERY_ADDRESS`, `RNG_ADDRESS` |
| `claim-prizes.ts` | Claim winning tickets | `LOTTERY_ADDRESS`, `LOTTERY_ID` (optional) |
| `check-balances.ts` | Check all balances and prize pools | `LOTTERY_ADDRESS`, `USDT_ADDRESS` |

### Important Notes

1. **Time Management (Local Network)**: The `close-lottery.ts` script automatically fast-forwards time on local networks to meet the lottery end time requirement.

2. **Bulk Purchase Discounts**: The more tickets you buy in one transaction, the bigger the discount you receive (based on `discountDivisor`).

3. **Prize Distribution**: Prizes are distributed across 6 brackets:
   - Bracket 0: 1 matching digit (2% of prize pool)
   - Bracket 1: 2 matching digits (3%)
   - Bracket 2: 3 matching digits (5%)
   - Bracket 3: 4 matching digits (15%)
   - Bracket 4: 5 matching digits (25%)
   - Bracket 5: 6 matching digits (50%)

4. **Treasury Fee**: 20% of collected funds go to the treasury address (configurable).

5. **Ticket Numbers**: Must be between 1,000,000 and 1,999,999.

6. **Gas Costs** (approximate on local network):
   - Deploy all contracts: ~2.5M gas
   - Start lottery: ~363K gas
   - Buy 5 tickets: ~1M gas
   - Close & draw: ~200K gas
   - Claim prizes: ~145K gas

## Deployment

### Prerequisites

Before deploying, ensure you have:

1. **Environment Variables**: Create a `.env` file in the project root:
```env
KEY_TESTNET=your_testnet_private_key
KEY_MAINNET=your_mainnet_private_key
KEY_ARBITRUM=your_arbitrum_private_key
KEY_ARBITRUM_TESTNET=your_arbitrum_testnet_private_key
```

2. **Configuration**: Update `config.ts` with your addresses:
   - `OperatorAddress` - Address that operates the lottery (starts/closes rounds)
   - `TreasuryAddress` - Address that receives treasury fees
   - `InjectorAddress` - Address authorized to inject funds

3. **Enable Networks**: In `hardhat.config.ts`, uncomment the networks you want to deploy to

### 1. Deploy to Local Network (Hardhat)

```bash
# Start local Hardhat node
npx hardhat node

# In another terminal, deploy
npx hardhat run scripts/deploy.ts --network localhost
```

**Note**: Local deployment uses MockRandomNumberGenerator (no VRF needed)

### 2. Deploy to Testnet

#### BSC Testnet
```bash
# Uncomment 'testnet: bscTestnet' in hardhat.config.ts
npx hardhat run scripts/deploy.ts --network testnet
```

#### Arbitrum Goerli Testnet
```bash
# Uncomment 'arbitrumTestnet: arbitrumTestnet' in hardhat.config.ts
npx hardhat run scripts/deploy.ts --network arbitrumTestnet
```

**After Deployment**:
- Fund the RandomNumberGenerator contract with LINK tokens for VRF requests
- Test all functionality before mainnet deployment

### 3. Deploy to Mainnet

#### BSC Mainnet
```bash
# Uncomment 'mainnet: bscMainnet' in hardhat.config.ts
npx hardhat run scripts/deploy.ts --network mainnet
```

#### Arbitrum One Mainnet
```bash
# Uncomment 'arbitrum: arbitrum' in hardhat.config.ts
npx hardhat run scripts/deploy.ts --network arbitrum
```

**⚠️ Important for Mainnet**:
- Double-check all configuration values in `config.ts`
- Ensure private keys are secure and never committed to version control
- Fund RandomNumberGenerator with sufficient LINK for VRF operations
- Verify contracts on block explorers after deployment

### Deployment Flow

The deployment script automatically:
1. ✅ Validates network configuration
2. ✅ Deploys RandomNumberGenerator (with Chainlink VRF)
3. ✅ Configures VRF fee and key hash
4. ✅ Deploys CryptoLottery with USDT token
5. ✅ Links RandomNumberGenerator to CryptoLottery
6. ✅ Sets operator, treasury, and injector addresses

### Post-Deployment

After successful deployment:
```bash
# Verify contracts (example for Arbitrum)
npx hardhat verify --network arbitrum <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>

# Fund RNG with LINK
# Transfer LINK tokens to RandomNumberGenerator address
```

## Architecture

- **CryptoLottery.sol**: Main lottery contract managing tickets, draws, and prizes
- **RandomNumberGenerator.sol**: Chainlink VRF integration for random number generation
- **ICryptoLottery.sol**: Lottery interface
- **IRandomNumberGenerator.sol**: RNG interface

## Network Configuration

The lottery uses USDT as the ticket payment token. Supported networks:

### BSC (Binance Smart Chain)
- **Testnet**: BSC Chapel (ChainId: 97)
- **Mainnet**: BSC (ChainId: 56)

### Arbitrum
- **Testnet**: Arbitrum Goerli (ChainId: 421613)
  - USDT: `0x8f0483B535e8B0e8D324A7C44D1a05f21F1b3E61`
  - LINK: `0xd14838A68E8AFBAdE5efb411d5871ea0011AFd28`
  - VRF Coordinator: `0x5CE8D5A2BC84beb22a398CCA51996F7930313D61`
- **Mainnet**: Arbitrum One (ChainId: 42161)
  - USDT: `0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9`
  - LINK: `0xf97f4df75117a78c1A5a0DBb814Af92458539FB4`
  - VRF Coordinator: `0x41034678D6C633D8a95c75e1138A360a28bA15d1`

All network configurations are defined in `config.ts`.

## Quick Reference

### Development Commands
```bash
# Install dependencies
npm install

# Compile contracts
npx hardhat compile

# Run tests
npx hardhat test

# Deploy to local node
npx hardhat node  # Terminal 1
npx hardhat run scripts/deploy.ts --network localhost  # Terminal 2
```

### Lottery Operation Scripts

```bash
# Set environment variables (use your deployed addresses)
export LOTTERY_ADDRESS=0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
export USDT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
export RNG_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512

# Start a new lottery
npx hardhat run scripts/start-lottery.ts --network localhost

# Check lottery status
npx hardhat run scripts/check-lottery.ts --network localhost

# Buy tickets (default: 5 tickets)
npx hardhat run scripts/buy-tickets.ts --network localhost

# Buy bulk tickets
NUM_TICKETS=20 npx hardhat run scripts/buy-tickets.ts --network localhost

# Close lottery and draw numbers
npx hardhat run scripts/close-lottery.ts --network localhost

# Claim prizes
LOTTERY_ID=1 npx hardhat run scripts/claim-prizes.ts --network localhost

# Check all balances
npx hardhat run scripts/check-balances.ts --network localhost
```

### Testnet Deployment
```bash
# BSC Testnet
npx hardhat run scripts/deploy.ts --network testnet

# Arbitrum Goerli
npx hardhat run scripts/deploy.ts --network arbitrumTestnet
```

### Mainnet Deployment
```bash
# BSC Mainnet
npx hardhat run scripts/deploy.ts --network mainnet

# Arbitrum One
npx hardhat run scripts/deploy.ts --network arbitrum
```

### Contract Verification
```bash
# Example for Arbitrum
npx hardhat verify --network arbitrum <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

## Managing Deployments

### Check What's Deployed

#### Local Network (Hardhat Node)
When you deploy to a local Hardhat node, the deployment output shows all contract addresses:
```bash
# Check the terminal output from deployment
🚀 Deploying to network: hardhat

MockERC20 (USDT) deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3
MockRandomNumberGenerator deployed to: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
CryptoLottery deployed to: 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
```

**Save these addresses** for interacting with contracts. You can also:
```bash
# Check contract code at address using Hardhat console
npx hardhat console --network localhost

# In console:
const lottery = await ethers.getContractAt("CryptoLottery", "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0")
await lottery.currentLotteryId()
```

#### Testnet/Mainnet
For testnet and mainnet deployments, save the contract addresses from deployment output and verify on block explorers:

**BSC:**
- Testnet: https://testnet.bscscan.com/
- Mainnet: https://bscscan.com/

**Arbitrum:**
- Testnet: https://goerli.arbiscan.io/
- Mainnet: https://arbiscan.io/

Search for your contract address to view:
- Contract code
- Transactions
- Events
- Current state

### Stop/Disable Deployments

#### Local Network (Hardhat Node)
To stop your local development node:
```bash
# In the terminal running `npx hardhat node`, press:
Ctrl + C
```

**Note**: Stopping the node will erase all deployed contracts and blockchain state.

#### Testnet/Mainnet
⚠️ **Important**: Once deployed to testnet or mainnet, smart contracts **cannot be deleted or turned off** by default. However, you can:

**1. Stop Operating the Lottery:**
```javascript
// Only the operator can perform these actions:
// - Don't start new lottery rounds
// - Let current lottery complete naturally
// - Don't draw numbers for pending lotteries
```

**2. Prevent New Ticket Purchases:**
```javascript
// Simply don't start new lotteries
// Existing open lotteries will expire based on their endTime
```

**3. Transfer Ownership (if needed):**
```javascript
// As owner, transfer ownership to another address
const lottery = await ethers.getContractAt("CryptoLottery", LOTTERY_ADDRESS)
await lottery.transferOwnership(NEW_OWNER_ADDRESS)
```

**4. Recover Funds:**
```javascript
// Owner can recover non-USDT tokens accidentally sent to contract
await lottery.recoverWrongTokens(TOKEN_ADDRESS, AMOUNT)
```

### Best Practices

1. **Always save deployment addresses** to a secure location (e.g., `.env.deployment`, encrypted file)
2. **Document deployments** with network, timestamp, and transaction hash
3. **Verify contracts** on block explorers immediately after deployment
4. **Test thoroughly** on testnet before mainnet deployment
5. **For production**, consider implementing an emergency pause mechanism in future versions

### Monitoring Active Deployments

Check the status of a deployed lottery contract:
```bash
# Set your deployed lottery address
export LOTTERY_ADDRESS="0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"

# Check status on any network
npx hardhat run scripts/check-lottery.ts --network localhost
npx hardhat run scripts/check-lottery.ts --network testnet
npx hardhat run scripts/check-lottery.ts --network arbitrum
```

The script will display:
- Current lottery ID and status
- Lottery timing information
- Ticket price and sales
- Treasury fee and collected amounts
- Operator/Treasury/Injector addresses
- Winning numbers and rewards (if lottery is claimable)

## License

MIT