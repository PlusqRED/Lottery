// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
pragma abicoder v2;

/*
    Goals:
    - Preserve core mechanics and flows (start -> buy -> close -> draw -> claim).
    - Use USDT (6 decimals) as the payment token.
    - Keep external RNG interface compatible (operator triggers close/draw; RNG provides random result).
    - Fix the suspicious range check in viewRewardForTicketId (read-only) to a correct one.
*/

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/* =========================
   Interfaces (in-file)
   ========================= */

interface IArbitrumLottery {
    /**
     * @notice Buy tickets for the current lottery
     * @param lotteryId lottery id
     * @param ticketNumbers array of ticket numbers between 1,000,000 and 1,999,999
     * @dev Callable by EOAs only
     */
    function buyTickets(uint256 lotteryId, uint32[] calldata ticketNumbers) external;

    /**
     * @notice Claim a set of winning tickets for a lottery
     * @param lotteryId lottery id
     * @param ticketIds array of ticket ids
     * @param brackets array of brackets for the ticket ids
     * @dev Callable by EOAs only
     */
    function claimTickets(
        uint256 lotteryId,
        uint256[] calldata ticketIds,
        uint32[] calldata brackets
    ) external;

    /**
     * @notice Close lottery (requests randomness)
     * @param lotteryId lottery id
     * @dev Callable by operator
     */
    function closeLottery(uint256 lotteryId) external;

    /**
     * @notice Consume RNG output, compute rewards per bracket, and make lottery claimable
     * @param lotteryId lottery id
     * @param autoInjection if true, unallocated bracket amounts are rolled into next lottery
     * @dev Callable by operator
     */
    function drawFinalNumberAndMakeLotteryClaimable(uint256 lotteryId, bool autoInjection) external;

    /**
     * @notice Inject additional funds into current open lottery
     * @param lotteryId lottery id
     * @param amount amount to inject in payment token (USDT)
     * @dev Callable by owner or injector
     */
    function injectFunds(uint256 lotteryId, uint256 amount) external;

    /**
     * @notice Start the lottery
     * @param endTime end time of the lottery
     * @param priceTicketInUSDT price of a ticket in USDT base units (6 decimals)
     * @param discountDivisor divisor for bulk discount curve
     * @param rewardsBreakdown breakdown of rewards per bracket (must sum to 10,000)
     * @param treasuryFee treasury fee (10,000 = 100%, 100 = 1%)
     * @dev Callable by operator
     */
    function startLottery(
        uint256 endTime,
        uint256 priceTicketInUSDT,
        uint256 discountDivisor,
        uint256[6] calldata rewardsBreakdown,
        uint256 treasuryFee
    ) external;

    /**
     * @notice View current lottery id
     */
    function viewCurrentLotteryId() external view returns (uint256);
}

interface IRandomNumberGenerator {
    /**
     * Requests randomness from a user-provided seed
     */
    function getRandomNumber(uint256 seed) external;

    /**
     * View latest lotteryId numbers
     */
    function viewLatestLotteryId() external view returns (uint256);

    /**
     * Views random result
     */
    function viewRandomResult() external view returns (uint32);
}

/* =========================
   Contract
   ========================= */

contract ArbitrumUSDTTicketLottery is ReentrancyGuard, IArbitrumLottery, Ownable {
    using SafeERC20 for IERC20;

    /* =========================
       Roles / addresses
       ========================= */

    address public injectorAddress;
    address public operatorAddress;
    address public treasuryAddress;

    /* =========================
       Lottery state
       ========================= */

    uint256 public currentLotteryId;
    uint256 public currentTicketId;

    uint256 public maxNumberTicketsPerBuyOrClaim = 100;

    // USDT is typically 6 decimals. Store all monetary values in token base units.
    // Defaults: min = 0.005 USDT, max = 50 USDT
    uint256 public minTicketPrice = 5_000;        // 0.005 * 1e6
    uint256 public maxTicketPrice = 50 * 1e6;     // 50 * 1e6

    uint256 public pendingInjectionNextLottery;

    uint256 public constant MIN_DISCOUNT_DIVISOR = 300;
    uint256 public constant MIN_LENGTH_LOTTERY = 4 hours - 5 minutes;
    uint256 public constant MAX_LENGTH_LOTTERY = 4 days + 5 minutes;
    uint256 public constant MAX_TREASURY_FEE = 3000; // 30%

    IERC20 public paymentToken; // USDT on Arbitrum
    IRandomNumberGenerator public randomGenerator;

    enum Status {
        Pending,
        Open,
        Close,
        Claimable
    }

    struct Lottery {
        Status status;
        uint256 startTime;
        uint256 endTime;
        uint256 ticketPrice;          // in USDT base units
        uint256 discountDivisor;
        uint256[6] rewardsBreakdown;  // sum to 10,000
        uint256 treasuryFee;          // 500 = 5%
        uint256[6] tokenPerBracket;   // USDT per bracket
        uint256[6] countWinnersPerBracket;
        uint256 firstTicketId;
        uint256 firstTicketIdNextLottery;
        uint256 amountCollected;      // in USDT base units
        uint32 finalNumber;
    }

    struct Ticket {
        uint32 number; // 1,000,000 - 1,999,999
        address owner;
    }

    mapping(uint256 => Lottery) private lotteries;
    mapping(uint256 => Ticket) private tickets;

    // bracket calculator prefixes: 1, 11, 111, ...
    mapping(uint32 => uint32) private bracketCalculator;

    // lotteryId => transformedNumber => count
    mapping(uint256 => mapping(uint32 => uint256)) private numberTicketsPerLotteryId;

    // user => lotteryId => ticketIds
    mapping(address => mapping(uint256 => uint256[])) private userTicketIdsPerLotteryId;

    /* =========================
       Modifiers
       ========================= */

    modifier notContract() {
        require(!_isContract(msg.sender), "Contract not allowed");
        require(msg.sender == tx.origin, "Proxy contract not allowed");
        _;
    }

    modifier onlyOperator() {
        require(msg.sender == operatorAddress, "Not operator");
        _;
    }

    modifier onlyOwnerOrInjector() {
        require(msg.sender == owner() || msg.sender == injectorAddress, "Not owner or injector");
        _;
    }

    /* =========================
       Events
       ========================= */

    event AdminTokenRecovery(address token, uint256 amount);

    event LotteryClose(uint256 indexed lotteryId, uint256 firstTicketIdNextLottery);
    event LotteryInjection(uint256 indexed lotteryId, uint256 injectedAmount);

    event LotteryOpen(
        uint256 indexed lotteryId,
        uint256 startTime,
        uint256 endTime,
        uint256 ticketPrice,
        uint256 firstTicketId,
        uint256 injectedAmount
    );

    event LotteryNumberDrawn(uint256 indexed lotteryId, uint256 finalNumber, uint256 countWinningTickets);

    event NewOperatorAndTreasuryAndInjectorAddresses(address operator, address treasury, address injector);
    event NewRandomGenerator(address indexed randomGenerator);

    event TicketsPurchase(address indexed buyer, uint256 indexed lotteryId, uint256 numberTickets);
    event TicketsClaim(address indexed claimer, uint256 amount, uint256 indexed lotteryId, uint256 numberTickets);

    /* =========================
       Constructor
       ========================= */

    /**
     * @param usdtTokenAddress USDT token address on Arbitrum
     * @param randomGeneratorAddress RNG contract address deployed on Arbitrum
     */
    constructor(address usdtTokenAddress, address randomGeneratorAddress) Ownable(msg.sender) {
        require(usdtTokenAddress != address(0), "USDT token is zero");
        require(randomGeneratorAddress != address(0), "RNG is zero");

        paymentToken = IERC20(usdtTokenAddress);
        randomGenerator = IRandomNumberGenerator(randomGeneratorAddress);

        bracketCalculator[0] = 1;
        bracketCalculator[1] = 11;
        bracketCalculator[2] = 111;
        bracketCalculator[3] = 1111;
        bracketCalculator[4] = 11111;
        bracketCalculator[5] = 111111;
    }

    /* =========================
       External: core actions
       ========================= */

    function buyTickets(uint256 lotteryId, uint32[] calldata ticketNumbers)
        external
        override
        notContract
        nonReentrant
    {
        require(ticketNumbers.length != 0, "No ticket specified");
        require(ticketNumbers.length <= maxNumberTicketsPerBuyOrClaim, "Too many tickets");

        Lottery storage lot = lotteries[lotteryId];

        require(lot.status == Status.Open, "Lottery is not open");
        require(block.timestamp < lot.endTime, "Lottery is over");

        uint256 amountToTransfer = _calculateTotalPriceForBulkTickets(
            lot.discountDivisor,
            lot.ticketPrice,
            ticketNumbers.length
        );

        paymentToken.safeTransferFrom(msg.sender, address(this), amountToTransfer);
        lot.amountCollected += amountToTransfer;

        for (uint256 i = 0; i < ticketNumbers.length; i++) {
            uint32 thisTicketNumber = ticketNumbers[i];
            require(thisTicketNumber >= 1_000_000 && thisTicketNumber <= 1_999_999, "Outside range");

            // Update number of tickets per "transformed number" for each bracket
            numberTicketsPerLotteryId[lotteryId][1 + (thisTicketNumber % 10)]++;
            numberTicketsPerLotteryId[lotteryId][11 + (thisTicketNumber % 100)]++;
            numberTicketsPerLotteryId[lotteryId][111 + (thisTicketNumber % 1000)]++;
            numberTicketsPerLotteryId[lotteryId][1111 + (thisTicketNumber % 10000)]++;
            numberTicketsPerLotteryId[lotteryId][11111 + (thisTicketNumber % 100000)]++;
            numberTicketsPerLotteryId[lotteryId][111111 + (thisTicketNumber % 1000000)]++;

            userTicketIdsPerLotteryId[msg.sender][lotteryId].push(currentTicketId);
            tickets[currentTicketId] = Ticket({number: thisTicketNumber, owner: msg.sender});
            currentTicketId++;
        }

        emit TicketsPurchase(msg.sender, lotteryId, ticketNumbers.length);
    }

    function claimTickets(
        uint256 lotteryId,
        uint256[] calldata ticketIds,
        uint32[] calldata brackets
    ) external override notContract nonReentrant {
        require(ticketIds.length == brackets.length, "Not same length");
        require(ticketIds.length != 0, "Length must be >0");
        require(ticketIds.length <= maxNumberTicketsPerBuyOrClaim, "Too many tickets");

        Lottery storage lot = lotteries[lotteryId];
        require(lot.status == Status.Claimable, "Lottery not claimable");

        uint256 rewardToTransfer = 0;

        for (uint256 i = 0; i < ticketIds.length; i++) {
            require(brackets[i] < 6, "Bracket out of range");

            uint256 thisTicketId = ticketIds[i];

            require(lot.firstTicketIdNextLottery > thisTicketId, "TicketId too high");
            require(lot.firstTicketId <= thisTicketId, "TicketId too low");
            require(msg.sender == tickets[thisTicketId].owner, "Not the owner");

            // mark claimed
            tickets[thisTicketId].owner = address(0);

            uint256 rewardForTicket = _calculateRewardForTicket(lotteryId, thisTicketId, brackets[i]);
            require(rewardForTicket != 0, "No prize for this bracket");

            // Ensure the user is claiming in the highest bracket they qualify for
            if (brackets[i] != 5) {
                require(
                    _calculateRewardForTicket(lotteryId, thisTicketId, brackets[i] + 1) == 0,
                    "Bracket must be higher"
                );
            }

            rewardToTransfer += rewardForTicket;
        }

        paymentToken.safeTransfer(msg.sender, rewardToTransfer);

        emit TicketsClaim(msg.sender, rewardToTransfer, lotteryId, ticketIds.length);
    }

    function closeLottery(uint256 lotteryId) external override onlyOperator nonReentrant {
        Lottery storage lot = lotteries[lotteryId];

        require(lot.status == Status.Open, "Lottery not open");
        require(block.timestamp > lot.endTime, "Lottery not over");

        lot.firstTicketIdNextLottery = currentTicketId;

        // Request randomness - RNG contract should record lotteryId internally
        randomGenerator.getRandomNumber(uint256(keccak256(abi.encodePacked(lotteryId, currentTicketId))));

        lot.status = Status.Close;

        emit LotteryClose(lotteryId, currentTicketId);
    }

    function drawFinalNumberAndMakeLotteryClaimable(uint256 lotteryId, bool autoInjection)
        external
        override
        onlyOperator
        nonReentrant
    {
        Lottery storage lot = lotteries[lotteryId];

        require(lot.status == Status.Close, "Lottery not close");
        require(lotteryId == randomGenerator.viewLatestLotteryId(), "Numbers not drawn");

        uint32 finalNumber = randomGenerator.viewRandomResult();

        // Amount available for winners = collected * (1 - treasuryFee)
        uint256 amountToShareToWinners = (lot.amountCollected * (10_000 - lot.treasuryFee)) / 10_000;

        uint256 amountToWithdrawToTreasury = 0;

        uint256 numberWinnersInPreviousBracket = 0;

        // Compute winners + reward per bracket (from highest bracket 5 to 0)
        for (uint32 i = 0; i < 6; i++) {
            uint32 j = 5 - i;

            uint32 transformedWinningNumber = bracketCalculator[j] + (finalNumber % (uint32(10) ** (j + 1)));

            uint256 winnersForThisBracket = numberTicketsPerLotteryId[lotteryId][transformedWinningNumber]
                - numberWinnersInPreviousBracket;

            lot.countWinnersPerBracket[j] = winnersForThisBracket;

            if (winnersForThisBracket != 0) {
                if (lot.rewardsBreakdown[j] != 0) {
                    lot.tokenPerBracket[j] =
                        ((lot.rewardsBreakdown[j] * amountToShareToWinners) / winnersForThisBracket) / 10_000;

                    numberWinnersInPreviousBracket = numberTicketsPerLotteryId[lotteryId][transformedWinningNumber];
                } else {
                    lot.tokenPerBracket[j] = 0;
                }
            } else {
                lot.tokenPerBracket[j] = 0;

                // No winners in this bracket => this slice becomes treasury/rollover
                amountToWithdrawToTreasury += (lot.rewardsBreakdown[j] * amountToShareToWinners) / 10_000;
            }
        }

        lot.finalNumber = finalNumber;
        lot.status = Status.Claimable;

        if (autoInjection) {
            pendingInjectionNextLottery = amountToWithdrawToTreasury;
            amountToWithdrawToTreasury = 0;
        }

        // Treasury also receives its fee (collected - amountToShareToWinners)
        amountToWithdrawToTreasury += (lot.amountCollected - amountToShareToWinners);

        paymentToken.safeTransfer(treasuryAddress, amountToWithdrawToTreasury);

        emit LotteryNumberDrawn(lotteryId, finalNumber, numberWinnersInPreviousBracket);
    }

    function injectFunds(uint256 lotteryId, uint256 amount) external override onlyOwnerOrInjector {
        Lottery storage lot = lotteries[lotteryId];
        require(lot.status == Status.Open, "Lottery not open");

        paymentToken.safeTransferFrom(msg.sender, address(this), amount);
        lot.amountCollected += amount;

        emit LotteryInjection(lotteryId, amount);
    }

    function startLottery(
        uint256 endTime,
        uint256 priceTicketInUSDT,
        uint256 discountDivisor,
        uint256[6] calldata rewardsBreakdown,
        uint256 treasuryFee
    ) external override {
        require(
            currentLotteryId == 0 || lotteries[currentLotteryId].status == Status.Claimable,
            "Not time to start lottery"
        );

        uint256 duration = endTime - block.timestamp;
        require(duration > MIN_LENGTH_LOTTERY && duration < MAX_LENGTH_LOTTERY, "Lottery length outside of range");

        require(priceTicketInUSDT >= minTicketPrice && priceTicketInUSDT <= maxTicketPrice, "Ticket price out of range");
        require(discountDivisor >= MIN_DISCOUNT_DIVISOR, "Discount divisor too low");
        require(treasuryFee <= MAX_TREASURY_FEE, "Treasury fee too high");

        uint256 sum = rewardsBreakdown[0]
            + rewardsBreakdown[1]
            + rewardsBreakdown[2]
            + rewardsBreakdown[3]
            + rewardsBreakdown[4]
            + rewardsBreakdown[5];
        require(sum == 10_000, "Rewards must equal 10000");

        currentLotteryId++;

        lotteries[currentLotteryId] = Lottery({
            status: Status.Open,
            startTime: block.timestamp,
            endTime: endTime,
            ticketPrice: priceTicketInUSDT,
            discountDivisor: discountDivisor,
            rewardsBreakdown: rewardsBreakdown,
            treasuryFee: treasuryFee,
            tokenPerBracket: [uint256(0), uint256(0), uint256(0), uint256(0), uint256(0), uint256(0)],
            countWinnersPerBracket: [uint256(0), uint256(0), uint256(0), uint256(0), uint256(0), uint256(0)],
            firstTicketId: currentTicketId,
            firstTicketIdNextLottery: currentTicketId,
            amountCollected: pendingInjectionNextLottery,
            finalNumber: 0
        });

        emit LotteryOpen(
            currentLotteryId,
            block.timestamp,
            endTime,
            priceTicketInUSDT,
            currentTicketId,
            pendingInjectionNextLottery
        );

        pendingInjectionNextLottery = 0;
    }

    function viewCurrentLotteryId() external view override returns (uint256) {
        return currentLotteryId;
    }

    /* =========================
       Admin / configuration
       ========================= */

    function changeRandomGenerator(address newRandomGenerator) external onlyOwner {
        require(lotteries[currentLotteryId].status == Status.Claimable, "Lottery not claimable");
        require(newRandomGenerator != address(0), "RNG is zero");

        // Light sanity check similar to original: ensure RNG can be called and returns something.
        IRandomNumberGenerator(newRandomGenerator).getRandomNumber(
            uint256(keccak256(abi.encodePacked(currentLotteryId, currentTicketId)))
        );
        IRandomNumberGenerator(newRandomGenerator).viewRandomResult();

        randomGenerator = IRandomNumberGenerator(newRandomGenerator);
        emit NewRandomGenerator(newRandomGenerator);
    }

    function setOperatorTreasuryInjector(
        address newOperator,
        address newTreasury,
        address newInjector
    ) external onlyOwner {
        require(newOperator != address(0), "Operator zero");
        require(newTreasury != address(0), "Treasury zero");
        require(newInjector != address(0), "Injector zero");

        operatorAddress = newOperator;
        treasuryAddress = newTreasury;
        injectorAddress = newInjector;

        emit NewOperatorAndTreasuryAndInjectorAddresses(newOperator, newTreasury, newInjector);
    }

    function setTicketPriceBounds(uint256 newMinPrice, uint256 newMaxPrice) external onlyOwner {
        require(newMinPrice <= newMaxPrice, "minPrice must be <= maxPrice");
        minTicketPrice = newMinPrice;
        maxTicketPrice = newMaxPrice;
    }

    function setMaxNumberTicketsPerBuyOrClaim(uint256 maxTickets) external onlyOwner {
        require(maxTickets != 0, "Must be > 0");
        maxNumberTicketsPerBuyOrClaim = maxTickets;
    }

    function recoverWrongTokens(address tokenAddress, uint256 tokenAmount) external onlyOwner {
        require(tokenAddress != address(paymentToken), "Cannot recover payment token");
        IERC20(tokenAddress).safeTransfer(msg.sender, tokenAmount);
        emit AdminTokenRecovery(tokenAddress, tokenAmount);
    }

    /* =========================
       Views (compat + UX)
       ========================= */

    function viewLottery(uint256 lotteryId) external view returns (Lottery memory) {
        return lotteries[lotteryId];
    }

    function viewNumbersAndStatusesForTicketIds(uint256[] calldata ticketIds)
        external
        view
        returns (uint32[] memory, bool[] memory)
    {
        uint256 length = ticketIds.length;
        uint32[] memory ticketNumbers = new uint32[](length);
        bool[] memory ticketStatuses = new bool[](length);

        for (uint256 i = 0; i < length; i++) {
            ticketNumbers[i] = tickets[ticketIds[i]].number;
            // true means claimed (owner == 0)
            ticketStatuses[i] = (tickets[ticketIds[i]].owner == address(0));
        }

        return (ticketNumbers, ticketStatuses);
    }

    function viewUserInfoForLotteryId(
        address user,
        uint256 lotteryId,
        uint256 cursor,
        uint256 size
    )
        external
        view
        returns (uint256[] memory ids, uint32[] memory nums, bool[] memory sts, uint256 nextCursor)
    {
        uint256[] storage userTickets = userTicketIdsPerLotteryId[user][lotteryId];
        uint256 n = userTickets.length;

        // Early exit: return empty arrays and the same cursor
        if (cursor >= n) {
            return (new uint256[](0), new uint32[](0), new bool[](0), cursor);
        }

        uint256 length = size;
        uint256 avail = n - cursor;
        if (length > avail) length = avail;

        ids = new uint256[](length);
        nums = new uint32[](length);
        sts = new bool[](length);

        // Use a rolling cursor to avoid cursor + i (reduces stack pressure)
        uint256 c = cursor;

        for (uint256 i = 0; i < length; ) {
            uint256 ticketId = userTickets[c];

            ids[i] = ticketId;
            nums[i] = tickets[ticketId].number;
            sts[i] = (tickets[ticketId].owner == address(0));

            unchecked {
                ++i;
                ++c;
            }
        }

        nextCursor = c;
        return (ids, nums, sts, nextCursor);
    }

    /**
     * @notice View reward for a ticket in a bracket (0..5). Returns 0 if not claimable or out of range.
     * @dev Fixes the broken range condition from the provided snippet.
     */
    function viewRewardForTicketId(uint256 lotteryId, uint256 ticketId, uint32 bracket)
        external
        view
        returns (uint256)
    {
        Lottery storage lot = lotteries[lotteryId];

        if (lot.status != Status.Claimable) return 0;
        if (bracket >= 6) return 0;

        // Correct range check: ticketId must be within [firstTicketId, firstTicketIdNextLottery)
        if (ticketId < lot.firstTicketId) return 0;
        if (ticketId >= lot.firstTicketIdNextLottery) return 0;

        return _calculateRewardForTicket(lotteryId, ticketId, bracket);
    }

    function calculateTotalPriceForBulkTickets(uint256 discountDivisor, uint256 priceTicket, uint256 numberTickets)
        external
        pure
        returns (uint256)
    {
        require(discountDivisor >= MIN_DISCOUNT_DIVISOR, "Must be >= MIN_DISCOUNT_DIVISOR");
        require(numberTickets != 0, "Number of tickets must be > 0");
        return _calculateTotalPriceForBulkTickets(discountDivisor, priceTicket, numberTickets);
    }

    /* =========================
       Internal helpers
       ========================= */

    function _calculateRewardForTicket(uint256 lotteryId, uint256 ticketId, uint32 bracket)
        internal
        view
        returns (uint256)
    {
        uint32 userNumber = lotteries[lotteryId].finalNumber;
        uint32 winningTicketNumber = tickets[ticketId].number;

        uint32 transformedWinningNumber =
            bracketCalculator[bracket] + (winningTicketNumber % (uint32(10) ** (bracket + 1)));

        uint32 transformedUserNumber =
            bracketCalculator[bracket] + (userNumber % (uint32(10) ** (bracket + 1)));

        if (transformedWinningNumber == transformedUserNumber) {
            return lotteries[lotteryId].tokenPerBracket[bracket];
        }
        return 0;
    }

    function _calculateTotalPriceForBulkTickets(uint256 discountDivisor, uint256 priceTicket, uint256 numberTickets)
        internal
        pure
        returns (uint256)
    {
        // Curve (linear discount): n tickets cost = p*n*(d+1-n)/d
        return (priceTicket * numberTickets * (discountDivisor + 1 - numberTickets)) / discountDivisor;
    }

    function _isContract(address a) internal view returns (bool) {
        uint256 size;
        assembly {
            size := extcodesize(a)
        }
        return size > 0;
    }
}
