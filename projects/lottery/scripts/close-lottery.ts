import { ethers, network } from "hardhat";

const main = async () => {
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  const rngAddress = process.env.RNG_ADDRESS || "";
  
  if (!lotteryAddress || !rngAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS and RNG_ADDRESS environment variables");
    process.exit(1);
  }

  console.log(`\n🔒 Closing Lottery on ${network.name}\n`);

  const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
  const rng = await ethers.getContractAt("MockRandomNumberGenerator", rngAddress);
  
  const [operator] = await ethers.getSigners();
  console.log(`Operator Address: ${operator.address}`);
  
  const currentLotteryId = await lottery.currentLotteryId();
  console.log(`Current Lottery ID: ${currentLotteryId.toString()}`);
  
  if (currentLotteryId.eq(0)) {
    console.error("❌ No lottery to close!");
    process.exit(1);
  }

  const lotteryInfo = await lottery.viewLottery(currentLotteryId);
  const statusMap = ["Pending", "Open", "Close", "Claimable"];
  console.log(`Current Status: ${statusMap[lotteryInfo.status]}`);
  
  if (lotteryInfo.status !== 1) { // Not Open
    console.error("❌ Lottery is not open!");
    process.exit(1);
  }

  // For local networks, fast-forward time to lottery end
  if (network.name === "localhost" || network.name === "hardhat") {
    const currentTime = Math.floor(Date.now() / 1000);
    const endTime = lotteryInfo.endTime.toNumber();
    
    if (currentTime < endTime) {
      const timeToAdvance = endTime - currentTime + 1;
      console.log(`\n⏩ Fast-forwarding time by ${Math.floor(timeToAdvance / 3600)}h ${Math.floor((timeToAdvance % 3600) / 60)}m...`);
      await ethers.provider.send("evm_increaseTime", [timeToAdvance]);
      await ethers.provider.send("evm_mine", []);
      console.log("✅ Time advanced!");
    }
  }

  try {
    // Close lottery
    console.log("\n🔒 Closing lottery...");
    const closeTx = await lottery.closeLottery(currentLotteryId);
    console.log(`Transaction sent: ${closeTx.hash}`);
    await closeTx.wait();
    console.log("✅ Lottery closed!");
    
    // Draw final number and make claimable
    console.log("\n🎲 Drawing final number...");
    
    // For mock RNG, set a random number first
    if (network.name === "localhost" || network.name === "hardhat") {
      const randomNumber = Math.floor(Math.random() * 1000000) + 1000000;
      console.log(`Setting random result: ${randomNumber}`);
      
      // Update latest lottery ID in RNG
      await rng.changeLatestLotteryId();
      await rng.setNextRandomResult(randomNumber);
    }
    
    const drawTx = await lottery.drawFinalNumberAndMakeLotteryClaimable(currentLotteryId, false);
    console.log(`Transaction sent: ${drawTx.hash}`);
    await drawTx.wait();
    console.log("✅ Final number drawn!");
    
    // Get updated lottery info
    const updatedInfo = await lottery.viewLottery(currentLotteryId);
    console.log(`\n🎰 Final Number: ${updatedInfo.finalNumber}`);
    console.log(`Status: ${statusMap[updatedInfo.status]}`);
    
    console.log(`\n💰 Prize Breakdown:`);
    for (let i = 0; i < 6; i++) {
      const prize = ethers.utils.formatEther(updatedInfo.usdtPerBracket[i]);
      const winners = updatedInfo.countWinnersPerBracket[i].toString();
      console.log(`  Bracket ${i} (${i + 1} matching): ${prize} USDT per winner (${winners} winners)`);
    }
    
    console.log("\n✅ Lottery is now claimable!\n");
    
  } catch (error: any) {
    console.error(`\n❌ Error: ${error.message}\n`);
    process.exit(1);
  }
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
