// test/lottery.smoke.test.js
const { expect } = require("chai");
const { ethers, network } = require("hardhat");

async function increaseTime(seconds) {
  await network.provider.send("evm_increaseTime", [seconds]);
  await network.provider.send("evm_mine");
}

describe("ArbitrumUSDTTicketLottery - smoke", function () {
  const ROLE_ADDRESS = "0x5B38Da6a701c568545dCfcB03FcB875f56beddC4";

  let deployer, user;
  let usdt, rng, lottery;

  beforeEach(async function () {
    [deployer, user] = await ethers.getSigners();

    // Deploy Mock USDT
    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    usdt = await MockUSDT.deploy();
    await usdt.waitForDeployment();

    // Deploy Mock RNG
    const MockRNG = await ethers.getContractFactory("MockRandomNumberGenerator");
    rng = await MockRNG.deploy();
    await rng.waitForDeployment();

    // Deploy Lottery
    const Lottery = await ethers.getContractFactory("ArbitrumUSDTTicketLottery");
    lottery = await Lottery.deploy(await usdt.getAddress(), await rng.getAddress());
    await lottery.waitForDeployment();

    // Set roles
    await (await lottery.setOperatorTreasuryInjector(ROLE_ADDRESS, ROLE_ADDRESS, ROLE_ADDRESS)).wait();

    // Sanity: paymentToken must be our usdt
    expect(await lottery.paymentToken()).to.equal(await usdt.getAddress());
  });

  it("start -> buy -> close -> draw -> (optional) claim", async function () {
    // ---- startLottery params (must satisfy contract constraints)
    const latestBlock = await ethers.provider.getBlock("latest");
    const now = latestBlock.timestamp;

    const endTime = now + 4 * 60 * 60; // 4 hours
    const priceTicket = 1_000_000; // 1 USDT (6 decimals)
    const discountDivisor = 300;
    const rewardsBreakdown = [1000, 1500, 2000, 2000, 1500, 2000]; // sum 10_000
    const treasuryFee = 500; // 5%

    // Must be called by operator; on hardhat node signer[0] is 0x5B38...
    expect(deployer.address).to.equal(ROLE_ADDRESS);

    await (await lottery.startLottery(endTime, priceTicket, discountDivisor, rewardsBreakdown, treasuryFee)).wait();

    const lotteryId = await lottery.viewCurrentLotteryId();
    expect(lotteryId).to.equal(1n);

    const lot = await lottery.viewLottery(lotteryId);
    // Status enum: Pending=0, Open=1, Close=2, Claimable=3
    expect(lot.status).to.equal(1);

    // Fund user + approve
    await (await usdt.transfer(user.address, 200n * 1_000_000n)).wait(); // 200 USDT
    await (await usdt.connect(user).approve(await lottery.getAddress(), 200n * 1_000_000n)).wait();

    // buyTickets
    const ticketNumbers = [1000001, 1234567, 1999999];
    await (await lottery.connect(user).buyTickets(lotteryId, ticketNumbers)).wait();

    // Fetch user's ticket IDs
    const info = await lottery.viewUserInfoForLotteryId(user.address, lotteryId, 0, 10);
    const ticketIds = info[0];
    expect(ticketIds.length).to.equal(3);

    // Move time past endTime
    await increaseTime(4 * 60 * 60 + 30);

    // close + draw
    await (await lottery.closeLottery(lotteryId)).wait();
    await (await lottery.drawFinalNumberAndMakeLotteryClaimable(lotteryId, false)).wait();

    const lotAfter = await lottery.viewLottery(lotteryId);
    expect(lotAfter.status).to.equal(3); // Claimable
    expect(lotAfter.finalNumber).to.not.equal(0);

    // Optional: attempt to claim if any bracket wins
    // (Most runs will have no winning ticket - that's OK)
    let claimedCount = 0;

    for (let i = 0; i < ticketIds.length; i++) {
      const tid = ticketIds[i];

      // Search highest bracket first
      let winningBracket = -1;
      let reward = 0n;

      for (let b = 5; b >= 0; b--) {
        const r = await lottery.viewRewardForTicketId(lotteryId, tid, b);
        if (r > 0n) {
          winningBracket = b;
          reward = r;
          break;
        }
      }

      if (winningBracket >= 0) {
        const balBefore = await usdt.balanceOf(user.address);
        await (await lottery.connect(user).claimTickets(lotteryId, [tid], [winningBracket])).wait();
        const balAfter = await usdt.balanceOf(user.address);

        expect(balAfter).to.equal(balBefore + reward);
        claimedCount++;
      }
    }

    // Smoke expectation: contract flow should complete; claim is probabilistic.
    expect(claimedCount).to.be.at.least(0);
  });
});
