import { ethers, network } from "hardhat";

const main = async () => {
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  const usdtAddress = process.env.USDT_ADDRESS || "";
  
  if (!lotteryAddress || !usdtAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS and USDT_ADDRESS environment variables");
    process.exit(1);
  }

  console.log(`\n💰 Checking Balances on ${network.name}\n`);

  const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
  const usdt = await ethers.getContractAt("MockERC20", usdtAddress);
  
  const [deployer, account1, account2, account3] = await ethers.getSigners();
  
  // Get lottery contract balance
  const lotteryBalance = await usdt.balanceOf(lotteryAddress);
  console.log(`📊 Lottery Contract Balance: ${ethers.utils.formatEther(lotteryBalance)} USDT`);
  
  // Get current lottery info
  const currentLotteryId = await lottery.currentLotteryId();
  
  if (!currentLotteryId.eq(0)) {
    const lotteryInfo = await lottery.viewLottery(currentLotteryId);
    const statusMap = ["Pending", "Open", "Close", "Claimable"];
    
    console.log(`\n🎰 Lottery #${currentLotteryId} Status: ${statusMap[lotteryInfo.status]}`);
    console.log(`Amount Collected: ${ethers.utils.formatEther(lotteryInfo.amountCollectedInUsdt)} USDT`);
    
    if (lotteryInfo.status === 3) { // Claimable
      console.log(`\n💎 Prize Pool Distribution:`);
      let totalPrizes = ethers.BigNumber.from(0);
      for (let i = 0; i < 6; i++) {
        const prizePerWinner = lotteryInfo.usdtPerBracket[i];
        const winners = lotteryInfo.countWinnersPerBracket[i];
        const totalForBracket = prizePerWinner.mul(winners);
        totalPrizes = totalPrizes.add(totalForBracket);
        
        console.log(`  Bracket ${i}: ${ethers.utils.formatEther(prizePerWinner)} USDT × ${winners} winners = ${ethers.utils.formatEther(totalForBracket)} USDT`);
      }
      console.log(`  Total Prizes: ${ethers.utils.formatEther(totalPrizes)} USDT`);
      
      // Calculate treasury amount
      const treasuryAmount = lotteryInfo.amountCollectedInUsdt.mul(lotteryInfo.treasuryFee).div(10000);
      console.log(`  Treasury Fee: ${ethers.utils.formatEther(treasuryAmount)} USDT`);
      
      // Pending injection
      const pendingInjection = await lottery.pendingInjectionNextLottery();
      if (!pendingInjection.eq(0)) {
        console.log(`  Pending Next Lottery: ${ethers.utils.formatEther(pendingInjection)} USDT`);
      }
    }
  }
  
  // Get treasury address
  const treasuryAddress = await lottery.treasuryAddress();
  const treasuryBalance = await usdt.balanceOf(treasuryAddress);
  console.log(`\n🏦 Treasury Balance (${treasuryAddress}): ${ethers.utils.formatEther(treasuryBalance)} USDT`);
  
  // Check user balances
  console.log(`\n👥 User Balances:`);
  const accounts = [
    { name: "Deployer/Operator", address: deployer.address },
    { name: "Account 1", address: account1.address },
    { name: "Account 2", address: account2 ? account2.address : null },
  ];
  
  for (const account of accounts) {
    if (account.address) {
      const balance = await usdt.balanceOf(account.address);
      console.log(`  ${account.name}: ${ethers.utils.formatEther(balance)} USDT`);
    }
  }
  
  console.log("\n✅ Balance check completed!\n");
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
