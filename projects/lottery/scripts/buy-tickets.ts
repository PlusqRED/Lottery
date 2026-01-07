import { ethers, network } from "hardhat";

const main = async () => {
  const lotteryAddress = process.env.LOTTERY_ADDRESS || "";
  const usdtAddress = process.env.USDT_ADDRESS || "";
  
  if (!lotteryAddress || !usdtAddress) {
    console.error("❌ Please provide LOTTERY_ADDRESS and USDT_ADDRESS environment variables");
    console.log("Usage: LOTTERY_ADDRESS=0x... USDT_ADDRESS=0x... npx hardhat run scripts/buy-tickets.ts --network localhost");
    process.exit(1);
  }

  console.log(`\n🎫 Buying Lottery Tickets on ${network.name}\n`);

  const lottery = await ethers.getContractAt("CryptoLottery", lotteryAddress);
  const usdt = await ethers.getContractAt("MockERC20", usdtAddress);
  
  // Get signers (buyer will be account index 1)
  const [deployer, buyer] = await ethers.getSigners();
  console.log(`Buyer Address: ${buyer.address}`);
  
  // Get current lottery ID
  const currentLotteryId = await lottery.currentLotteryId();
  console.log(`Current Lottery ID: ${currentLotteryId.toString()}`);
  
  if (currentLotteryId.eq(0)) {
    console.error("❌ No lottery is active. Start a lottery first!");
    process.exit(1);
  }

  const lotteryInfo = await lottery.viewLottery(currentLotteryId);
  const ticketPrice = lotteryInfo.priceTicketInUsdt;
  
  console.log(`Ticket Price: ${ethers.utils.formatEther(ticketPrice)} USDT`);
  
  // Number of tickets to buy (can be configured)
  const numTickets = process.env.NUM_TICKETS ? parseInt(process.env.NUM_TICKETS) : 5;
  console.log(`Number of Tickets: ${numTickets}`);
  
  // Generate random ticket numbers (between 1000000 and 1999999)
  const ticketNumbers = [];
  for (let i = 0; i < numTickets; i++) {
    const randomNum = 1000000 + Math.floor(Math.random() * 1000000);
    ticketNumbers.push(randomNum);
  }
  
  console.log(`Ticket Numbers: ${ticketNumbers.join(", ")}`);
  
  // Calculate total cost (with potential discount)
  const discountDivisor = lotteryInfo.discountDivisor;
  let totalCost = ticketPrice.mul(numTickets);
  
  if (numTickets > 1) {
    const discount = totalCost.mul(numTickets).div(discountDivisor);
    totalCost = totalCost.sub(discount);
  }
  
  console.log(`Total Cost: ${ethers.utils.formatEther(totalCost)} USDT`);
  
  try {
    // Mint USDT for buyer if on local network
    if (network.name === "localhost" || network.name === "hardhat") {
      console.log("\n💰 Minting USDT for buyer...");
      await usdt.connect(buyer).mintTokens(totalCost.mul(2)); // Mint 2x what's needed
      await usdt.connect(buyer).approve(lotteryAddress, totalCost.mul(2));
      console.log("✅ USDT minted and approved");
    }
    
    // Check buyer balance
    const buyerBalance = await usdt.balanceOf(buyer.address);
    console.log(`Buyer USDT Balance: ${ethers.utils.formatEther(buyerBalance)} USDT`);
    
    if (buyerBalance.lt(totalCost)) {
      console.error("❌ Insufficient USDT balance!");
      process.exit(1);
    }
    
    // Buy tickets
    console.log("\n🎟️  Buying tickets...");
    const tx = await lottery.connect(buyer).buyTickets(currentLotteryId, ticketNumbers);
    console.log(`Transaction sent: ${tx.hash}`);
    
    const receipt = await tx.wait();
    console.log(`✅ Tickets purchased! (Gas used: ${receipt.gasUsed.toString()})`);
    
    // Get buyer's tickets
    const userTickets = await lottery.viewUserInfoForLotteryId(
      buyer.address,
      currentLotteryId,
      0,
      100
    );
    
    console.log(`\n📊 Buyer Statistics:`);
    console.log(`Total Tickets Owned: ${userTickets[0].length}`);
    console.log(`Ticket IDs: ${userTickets[0].map((id: any) => id.toString()).join(", ")}`);
    console.log(`Ticket Numbers: ${userTickets[1].map((num: any) => num.toString()).join(", ")}`);
    
    // Check updated lottery info
    const updatedLotteryInfo = await lottery.viewLottery(currentLotteryId);
    console.log(`\nTotal Amount Collected: ${ethers.utils.formatEther(updatedLotteryInfo.amountCollectedInUsdt)} USDT`);
    
    console.log("\n✅ Purchase completed!\n");
    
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
