import { ethers, network } from "hardhat";

const main = async () => {
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  
  if (!lotteryAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS environment variable");
    process.exit(1);
  }

  console.log(`\n🎁 Claiming Lottery Prizes on ${network.name}\n`);

  const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
  
  const [deployer, claimer] = await ethers.getSigners();
  console.log(`Claimer Address: ${claimer.address}`);
  
  const lotteryId = process.env.LOTTERY_ID ? parseInt(process.env.LOTTERY_ID) : 1;
  console.log(`Lottery ID: ${lotteryId}`);
  
  const lotteryInfo = await lottery.viewLottery(lotteryId);
  const statusMap = ["Pending", "Open", "Close", "Claimable"];
  console.log(`Lottery Status: ${statusMap[lotteryInfo.status]}`);
  
  if (lotteryInfo.status !== 3) { // Not Claimable
    console.error("❌ Lottery is not claimable yet!");
    process.exit(1);
  }

  const finalNumber = lotteryInfo.finalNumber;
  console.log(`Final Winning Number: ${finalNumber}`);
  
  try {
    // Get user's tickets
    const userTickets = await lottery.viewUserInfoForLotteryId(
      claimer.address,
      lotteryId,
      0,
      100
    );
    
    const ticketIds = userTickets[0];
    const ticketNumbers = userTickets[1];
    const ticketStatuses = userTickets[2];
    
    console.log(`\nTotal Tickets: ${ticketIds.length}`);
    
    if (ticketIds.length === 0) {
      console.error("❌ No tickets found for this address!");
      process.exit(1);
    }
    
    // Calculate matching brackets for each ticket
    const winningTickets: any[] = [];
    const winningBrackets: any[] = [];
    
    for (let i = 0; i < ticketIds.length; i++) {
      if (ticketStatuses[i]) {
        console.log(`Ticket #${ticketIds[i].toString()} already claimed`);
        continue;
      }
      
      const ticketNum = ticketNumbers[i].toString();
      const finalNumStr = finalNumber.toString();
      
      // Check bracket (from right to left)
      let bracket = 0;
      for (let j = 0; j < 6; j++) {
        const ticketDigit = ticketNum[ticketNum.length - 1 - j];
        const finalDigit = finalNumStr[finalNumStr.length - 1 - j];
        if (ticketDigit === finalDigit) {
          bracket = j;
        } else {
          break;
        }
      }
      
      if (bracket > 0) {
        winningTickets.push(ticketIds[i]);
        winningBrackets.push(bracket);
        console.log(`✅ Ticket #${ticketIds[i].toString()} (${ticketNum}) - Bracket ${bracket} (${bracket + 1} matching)`);
      } else {
        console.log(`❌ Ticket #${ticketIds[i].toString()} (${ticketNum}) - No match`);
      }
    }
    
    if (winningTickets.length === 0) {
      console.log("\n😢 No winning tickets found!\n");
      process.exit(0);
    }
    
    console.log(`\n🎉 Found ${winningTickets.length} winning ticket(s)!`);
    
    // Calculate total prize
    let totalPrize = ethers.BigNumber.from(0);
    for (let i = 0; i < winningTickets.length; i++) {
      const prize = lotteryInfo.usdtPerBracket[winningBrackets[i]];
      totalPrize = totalPrize.add(prize);
      console.log(`  Ticket #${winningTickets[i].toString()} → ${ethers.utils.formatEther(prize)} USDT`);
    }
    
    console.log(`\nTotal Prize: ${ethers.utils.formatEther(totalPrize)} USDT`);
    
    // Check balance before claiming
    const usdt = await ethers.getContractAt("IERC20", await lottery.usdtToken());
    const balanceBefore = await usdt.balanceOf(claimer.address);
    console.log(`Balance Before: ${ethers.utils.formatEther(balanceBefore)} USDT`);
    
    // Claim tickets
    console.log("\n💰 Claiming prizes...");
    const tx = await lottery.connect(claimer).claimTickets(
      lotteryId,
      winningTickets,
      winningBrackets
    );
    console.log(`Transaction sent: ${tx.hash}`);
    
    const receipt = await tx.wait();
    console.log(`✅ Prizes claimed! (Gas used: ${receipt.gasUsed.toString()})`);
    
    // Check balance after claiming
    const balanceAfter = await usdt.balanceOf(claimer.address);
    console.log(`Balance After: ${ethers.utils.formatEther(balanceAfter)} USDT`);
    console.log(`Received: ${ethers.utils.formatEther(balanceAfter.sub(balanceBefore))} USDT`);
    
    console.log("\n✅ Claim completed!\n");
    
  } catch (error: any) {
    console.error(`\n❌ Error: ${error.message}\n`);
    if (error.message.includes("Nothing to claim")) {
      console.log("💡 Tip: Your tickets may not have won, or prizes may already be claimed.\n");
    }
    process.exit(1);
  }
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
