// scripts/deploy.js
const { ethers } = require("hardhat");

async function main() {
  const ROLE_ADDRESS = "0x5B38Da6a701c568545dCfcB03FcB875f56beddC4";

  const [deployer] = await ethers.getSigners();

  // Deploy Mock USDT
  const MockUSDT = await ethers.getContractFactory("MockUSDT");
  const usdt = await MockUSDT.deploy();
  await usdt.waitForDeployment();

  // Deploy Mock RNG
  const MockRNG = await ethers.getContractFactory("MockRandomNumberGenerator");
  const rng = await MockRNG.deploy();
  await rng.waitForDeployment();

  // Deploy Lottery
  const Lottery = await ethers.getContractFactory("ArbitrumUSDTTicketLottery");
  const lottery = await Lottery.deploy(await usdt.getAddress(), await rng.getAddress());
  await lottery.waitForDeployment();

  // Set roles (operator/treasury/injector)
  await (await lottery.setOperatorTreasuryInjector(ROLE_ADDRESS, ROLE_ADDRESS, ROLE_ADDRESS)).wait();

  console.log("Deployer:", deployer.address);
  console.log("USDT:", await usdt.getAddress());
  console.log("RNG:", await rng.getAddress());
  console.log("Lottery:", await lottery.getAddress());
  console.log("Roles set to:", ROLE_ADDRESS);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
