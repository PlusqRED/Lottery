import { ethers, network } from "hardhat";

const main = async () => {
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  
  if (!lotteryAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS environment variable");
    process.exit(1);
  }

  console.log(`\n🎰 Starting Lottery on ${network.name}\n`);
  console.log(`Contract Address: ${lotteryAddress}\n`);

  const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
  
  // Get the signer (should be the operator)
  const [operator] = await ethers.getSigners();
  console.log(`Operator Address: ${operator.address}`);
  
  // Lottery parameters
  const currentTime = Math.floor(Date.now() / 1000);
  const endTime = currentTime + (4 * 3600); // 4 hours from now
  const priceTicketInUsdt = ethers.utils.parseEther("0.5"); // 0.5 USDT per ticket
  const discountDivisor = 2000; // Discount for bulk purchases
  const rewardsBreakdown = [200, 300, 500, 1500, 2500, 5000]; // Must sum to 10000
  const treasuryFee = 2000; // 20%
  
  console.log("Starting lottery with parameters:");
  console.log(`  End Time: ${new Date(endTime * 1000).toLocaleString()}`);
  console.log(`  Ticket Price: ${ethers.utils.formatEther(priceTicketInUsdt)} USDT`);
  console.log(`  Discount Divisor: ${discountDivisor}`);
  console.log(`  Treasury Fee: ${treasuryFee / 100}%`);
  
  try {
    const tx = await lottery.startLottery(
      endTime,
      priceTicketInUsdt,
      discountDivisor,
      rewardsBreakdown,
      treasuryFee
    );
    
    console.log(`\nTransaction sent: ${tx.hash}`);
    console.log("Waiting for confirmation...");
    
    const receipt = await tx.wait();
    console.log(`✅ Lottery started! (Gas used: ${receipt.gasUsed.toString()})`);
    
    const currentLotteryId = await lottery.currentLotteryId();
    console.log(`\n🎟️  Lottery ID: ${currentLotteryId.toString()}`);
    console.log(`\nUsers can now buy tickets!\n`);
    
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
