import { ethers, network } from "hardhat";
import config from "../config";

const currentNetwork = network.name;

const main = async (withVRFOnTestnet: boolean = true) => {
  console.log(`\n🚀 Deploying to network: ${currentNetwork}\n`);

  // Validate network is configured
  const supportedNetworks = ["testnet", "mainnet", "arbitrum", "arbitrumTestnet", "hardhat", "localhost"];
  if (!supportedNetworks.includes(currentNetwork)) {
    throw new Error(`Network "${currentNetwork}" is not supported. Supported networks: ${supportedNetworks.join(", ")}`);
  }

  const CryptoLottery = await ethers.getContractFactory("CryptoLottery");
  let usdtTokenAddress: string;

  // For local development, deploy mock USDT token
  if (currentNetwork === "hardhat" || currentNetwork === "localhost") {
    console.log("Deploying MockERC20 (USDT) for local testing...");
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    const mockUsdt = await MockERC20.deploy("Mock USDT", "USDT", ethers.utils.parseEther("1000000"));
    await mockUsdt.deployed();
    usdtTokenAddress = mockUsdt.address;
    console.log("MockERC20 (USDT) deployed to:", usdtTokenAddress);

    // Deploy Mock RNG for local testing
    console.log("Deploying MockRandomNumberGenerator for local testing...");
    const MockRandomNumberGenerator = await ethers.getContractFactory("MockRandomNumberGenerator");
    const randomNumberGenerator = await MockRandomNumberGenerator.deploy();
    await randomNumberGenerator.deployed();
    console.log("MockRandomNumberGenerator deployed to:", randomNumberGenerator.address);

    const cryptoLottery = await CryptoLottery.deploy(
      usdtTokenAddress,
      randomNumberGenerator.address
    );
    await cryptoLottery.deployed();
    console.log("CryptoLottery deployed to:", cryptoLottery.address);

    // Set lottery address
    await randomNumberGenerator.setLotteryAddress(cryptoLottery.address);

    // For local testing, use deployer as operator/treasury/injector
    const [deployer] = await ethers.getSigners();
    await cryptoLottery.setOperatorAndTreasuryAndInjectorAddresses(
      deployer.address,
      deployer.address,
      deployer.address
    );
    console.log("Set deployer as operator/treasury/injector:", deployer.address);

    console.log(`\n✅ Local deployment completed!\n`);
    return;
  }

  // Validate config has required addresses for non-local networks
  if (!config.UsdtToken[currentNetwork]) {
    throw new Error(`UsdtToken address not configured for network: ${currentNetwork}`);
  }

  usdtTokenAddress = config.UsdtToken[currentNetwork];

  if (currentNetwork == "testnet" || currentNetwork == "arbitrumTestnet") {
    let randomNumberGenerator;

    if (withVRFOnTestnet) {
      console.log("RandomNumberGenerator with VRF is deployed..");
      const RandomNumberGenerator = await ethers.getContractFactory("RandomNumberGenerator");

      randomNumberGenerator = await RandomNumberGenerator.deploy(
        config.VRFCoordinator[currentNetwork],
        config.LinkToken[currentNetwork]
      );
      await randomNumberGenerator.deployed();
      console.log("RandomNumberGenerator deployed to:", randomNumberGenerator.address);

      // Set fee
      await randomNumberGenerator.setFee(config.FeeInLink[currentNetwork]);

      // Set key hash
      await randomNumberGenerator.setKeyHash(config.KeyHash[currentNetwork]);
    } else {
      console.log("RandomNumberGenerator without VRF is deployed..");

      const RandomNumberGenerator = await ethers.getContractFactory("MockRandomNumberGenerator");
      randomNumberGenerator = await RandomNumberGenerator.deploy();
      await randomNumberGenerator.deployed();

      console.log("RandomNumberGenerator deployed to:", randomNumberGenerator.address);
    }

    const cryptoLottery = await CryptoLottery.deploy(
      usdtTokenAddress,
      randomNumberGenerator.address
    );

    await cryptoLottery.deployed();
    console.log("CryptoLottery deployed to:", cryptoLottery.address);

    // Set lottery address
    await randomNumberGenerator.setLotteryAddress(cryptoLottery.address);

    // Set operator & treasury addresses
    await cryptoLottery.setOperatorAndTreasuryAndInjectorAddresses(
      config.OperatorAddress[currentNetwork],
      config.TreasuryAddress[currentNetwork],
      config.InjectorAddress[currentNetwork]
    );
  } else if (currentNetwork == "mainnet" || currentNetwork == "arbitrum") {
    const RandomNumberGenerator = await ethers.getContractFactory("RandomNumberGenerator");
    const randomNumberGenerator = await RandomNumberGenerator.deploy(
      config.VRFCoordinator[currentNetwork],
      config.LinkToken[currentNetwork]
    );

    await randomNumberGenerator.deployed();
    console.log("RandomNumberGenerator deployed to:", randomNumberGenerator.address);

    // Set fee
    await randomNumberGenerator.setFee(config.FeeInLink[currentNetwork]);

    // Set key hash
    await randomNumberGenerator.setKeyHash(config.KeyHash[currentNetwork]);

    const cryptoLottery = await CryptoLottery.deploy(
      usdtTokenAddress,
      randomNumberGenerator.address
    );

    await cryptoLottery.deployed();
    console.log("CryptoLottery deployed to:", cryptoLottery.address);

    // Set lottery address
    await randomNumberGenerator.setLotteryAddress(cryptoLottery.address);

    // Set operator & treasury adresses
    await cryptoLottery.setOperatorAndTreasuryAndInjectorAddresses(
      config.OperatorAddress[currentNetwork],
      config.TreasuryAddress[currentNetwork],
      config.InjectorAddress[currentNetwork]
    );
  }

  console.log(`\n✅ Deployment completed successfully on ${currentNetwork}!\n`);
};

main(true)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
