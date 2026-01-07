import { ethers, network } from "hardhat";

const main = async () => {
  // Replace with your deployed lottery address
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  
  if (!lotteryAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS environment variable");
    console.log("Usage: LOTTERY_ADDRESS=0x... npx hardhat run scripts/check-lottery.ts --network <network>");
    process.exit(1);
  }

  console.log(`\n📊 Checking Lottery Status on ${network.name}\n`);
  console.log(`Contract Address: ${lotteryAddress}\n`);

  try {
    const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
    
    // Get current lottery ID
    const currentId = await lottery.currentLotteryId();
    console.log(`Current Lottery ID: ${currentId.toString()}`);
    
    if (currentId.eq(0)) {
      console.log("✅ No lotteries have been started yet.\n");
      return;
    }

    // Get lottery information
    const lotteryInfo = await lottery.viewLottery(currentId);
    
    // Status mapping
    const statusMap = ["Pending", "Open", "Close", "Claimable"];
    const status = statusMap[lotteryInfo.status];
    
    console.log(`\n--- Lottery #${currentId} Details ---`);
    console.log(`Status: ${status}`);
    console.log(`Start Time: ${new Date(lotteryInfo.startTime.toNumber() * 1000).toLocaleString()}`);
    console.log(`End Time: ${new Date(lotteryInfo.endTime.toNumber() * 1000).toLocaleString()}`);
    console.log(`Price per Ticket: ${ethers.utils.formatEther(lotteryInfo.priceTicketInUsdt)} USDT`);
    console.log(`Discount Divisor: ${lotteryInfo.discountDivisor.toString()}`);
    console.log(`Treasury Fee: ${lotteryInfo.treasuryFee.toNumber() / 100}%`);
    console.log(`Amount Collected: ${ethers.utils.formatEther(lotteryInfo.amountCollectedInUsdt)} USDT`);
    console.log(`First Ticket ID: ${lotteryInfo.firstTicketId.toString()}`);
    console.log(`Next Lottery First Ticket ID: ${lotteryInfo.firstTicketIdNextLottery.toString()}`);
    
    if (status === "Claimable") {
      console.log(`Final Number: ${lotteryInfo.finalNumber}`);
      console.log(`\nRewards per Bracket:`);
      for (let i = 0; i < 6; i++) {
        console.log(`  Bracket ${i} (${i + 1} matching): ${ethers.utils.formatEther(lotteryInfo.usdtPerBracket[i])} USDT`);
        console.log(`    Winners: ${lotteryInfo.countWinnersPerBracket[i].toString()}`);
      }
    }

    // Get additional info
    const currentTicketId = await lottery.currentTicketId();
    const totalTickets = currentTicketId.sub(lotteryInfo.firstTicketId);
    console.log(`\nTotal Tickets Sold: ${totalTickets.toString()}`);

    // Get operator, treasury, injector addresses
    const operatorAddress = await lottery.operatorAddress();
    const treasuryAddress = await lottery.treasuryAddress();
    const injectorAddress = await lottery.injectorAddress();
    
    console.log(`\n--- Configuration ---`);
    console.log(`Operator: ${operatorAddress}`);
    console.log(`Treasury: ${treasuryAddress}`);
    console.log(`Injector: ${injectorAddress}`);

    // Get pending injection
    const pendingInjection = await lottery.pendingInjectionNextLottery();
    if (!pendingInjection.eq(0)) {
      console.log(`\nPending Injection for Next Lottery: ${ethers.utils.formatEther(pendingInjection)} USDT`);
    }

    // Check current time vs lottery time
    const now = Math.floor(Date.now() / 1000);
    const endTime = lotteryInfo.endTime.toNumber();
    
    if (status === "Open") {
      if (now < endTime) {
        const timeLeft = endTime - now;
        const hours = Math.floor(timeLeft / 3600);
        const minutes = Math.floor((timeLeft % 3600) / 60);
        console.log(`\n⏰ Time remaining: ${hours}h ${minutes}m`);
      } else {
        console.log(`\n⏰ Lottery has ended. Operator can now close it.`);
      }
    }

    console.log(`\n✅ Check completed!\n`);

  } catch (error: any) {
    console.error(`\n❌ Error checking lottery: ${error.message}\n`);
    process.exit(1);
  }
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
