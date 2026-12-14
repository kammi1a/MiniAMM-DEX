// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title MiniAMM — a constant-product market maker (Uniswap V2 idea) for ONE pair of tokens (STUDENT STARTER)
/// @notice x * y = k. Liquidity providers deposit both tokens and receive LP shares (this contract IS the LP token).
///         Traders swap one token for the other and pay a 0.3% fee that stays in the pool.
contract MiniAMM is ERC20, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============================================================
    //  PROVIDED PART (identical to the student starter file)
    // ============================================================
    uint256 public constant MINIMUM_LIQUIDITY = 1000;   // shares locked forever at the first deposit
    address public constant DEAD = address(0xdEaD);     // where the locked shares live
    uint256 public constant FEE_NUMERATOR = 997;        // 0.3% fee  ->  trader keeps 997/1000 of the input
    uint256 public constant FEE_DENOMINATOR = 1000;

    IERC20 public immutable tokenA;
    IERC20 public immutable tokenB;
    uint256 public reserveA;    // the pool's INTERNAL accounting of tokenA (not balanceOf!)
    uint256 public reserveB;

    event LiquidityAdded(address indexed provider, uint256 amountA, uint256 amountB, uint256 shares);
    event LiquidityRemoved(address indexed provider, uint256 amountA, uint256 amountB, uint256 shares);
    event Swap(address indexed sender, address indexed tokenIn, uint256 amountIn, uint256 amountOut, address indexed to);

    constructor(IERC20 a, IERC20 b) ERC20("MiniAMM LP", "MLP") {
        require(address(a) != address(0) && address(b) != address(0), "zero token");
        require(address(a) != address(b), "identical tokens");
        tokenA = a;
        tokenB = b;
    }


    /// @notice Return the proportional deposit on the other side, rounded down.
    function quote(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        require(amountIn > 0 && reserveIn > 0 && reserveOut > 0, "invalid quote");
        return amountIn * reserveOut / reserveIn;
    }

    /// @notice Estimate output after the fee. Tiny inputs may return zero.
    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        require(amountIn > 0 && reserveIn > 0 && reserveOut > 0, "invalid swap");
        uint256 net = amountIn * FEE_NUMERATOR;
        return net * reserveOut / (reserveIn * FEE_DENOMINATOR + net);
    }

    /// @notice Deposit up to both limits and mint at least minShares to the caller.
    function addLiquidity(uint256 amountADesired, uint256 amountBDesired, uint256 minShares)
        external nonReentrant returns (uint256 usedA, uint256 usedB, uint256 shares)
    {
        require(amountADesired > 0 && amountBDesired > 0, "zero deposit");
        uint256 supply = totalSupply();
        usedA = amountADesired;
        usedB = amountBDesired;
        if (supply == 0) {
            uint256 initial = Math.sqrt(usedA * usedB);
            require(initial > MINIMUM_LIQUIDITY, "small deposit");
            shares = initial - MINIMUM_LIQUIDITY;
        } else {
            uint256 optimalB = quote(usedA, reserveA, reserveB);
            if (optimalB <= usedB) usedB = optimalB;
            else usedA = quote(usedB, reserveB, reserveA);
            shares = Math.min(usedA * supply / reserveA, usedB * supply / reserveB);
        }
        require(shares > 0 && shares >= minShares, "insufficient shares");
        tokenA.safeTransferFrom(msg.sender, address(this), usedA);
        tokenB.safeTransferFrom(msg.sender, address(this), usedB);
        if (supply == 0) _mint(DEAD, MINIMUM_LIQUIDITY);
        _mint(msg.sender, shares);
        reserveA += usedA;
        reserveB += usedB;
        emit LiquidityAdded(msg.sender, usedA, usedB, shares);
    }

    /// @notice Burn the caller's shares for both assets subject to separate minimums.
    function removeLiquidity(uint256 shares, uint256 minAmountA, uint256 minAmountB)
        external nonReentrant returns (uint256 amountA, uint256 amountB)
    {
        require(shares > 0, "zero shares");
        amountA = shares * reserveA / totalSupply();
        amountB = shares * reserveB / totalSupply();
        require(amountA > 0 && amountB > 0, "dust");
        require(amountA >= minAmountA && amountB >= minAmountB, "slippage");
        _burn(msg.sender, shares);
        reserveA -= amountA;
        reserveB -= amountB;
        tokenA.safeTransfer(msg.sender, amountA);
        tokenB.safeTransfer(msg.sender, amountB);
        emit LiquidityRemoved(msg.sender, amountA, amountB, shares);
    }

    /// @notice Exchange an exact input and send at least minAmountOut to the recipient.
    function swap(IERC20 tokenIn, uint256 amountIn, uint256 minAmountOut, address to)
        external nonReentrant returns (uint256 amountOut)
    {
        bool fromA = tokenIn == tokenA;
        require(fromA || tokenIn == tokenB, "unknown token");
        require(to != address(0), "zero recipient");
        amountOut = fromA ? getAmountOut(amountIn, reserveA, reserveB)
                          : getAmountOut(amountIn, reserveB, reserveA);
        require(amountOut > 0 && amountOut >= minAmountOut, "slippage");
        tokenIn.safeTransferFrom(msg.sender, address(this), amountIn);
        if (fromA) {
            reserveA += amountIn;
            reserveB -= amountOut;
            tokenB.safeTransfer(to, amountOut);
        } else {
            reserveB += amountIn;
            reserveA -= amountOut;
            tokenA.safeTransfer(to, amountOut);
        }
        emit Swap(msg.sender, address(tokenIn), amountIn, amountOut, to);
    }

    /// @notice Compute input for a target output using the assignment's plus-one rule.
    function getAmountIn(uint256 amountOut, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        require(amountOut > 0 && reserveIn > 0 && amountOut < reserveOut, "invalid target");
        return reserveIn * amountOut * FEE_DENOMINATOR / ((reserveOut - amountOut) * FEE_NUMERATOR) + 1;
    }

    /// @notice Include direct transfers in the recorded reserves.
    function sync() external nonReentrant {
        reserveA = tokenA.balanceOf(address(this));
        reserveB = tokenB.balanceOf(address(this));
    }

    /// @notice Send only excess balances to the specified recipient.
    function skim(address to) external nonReentrant {
        require(to != address(0), "zero recipient");
        uint256 a = tokenA.balanceOf(address(this)) - reserveA;
        uint256 b = tokenB.balanceOf(address(this)) - reserveB;
        if (a > 0) tokenA.safeTransfer(to, a);
        if (b > 0) tokenB.safeTransfer(to, b);
    }
}
