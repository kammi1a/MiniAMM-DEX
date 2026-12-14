# MiniAMM

A classroom constant-product exchange for a single ERC-20 pair. The pool is also the LP token. Unlike Uniswap V2, this project has no factory, router, flash swaps or price oracle.

## Run locally

Use Node.js 22 LTS and npm. From this directory:

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:3000. Hardhat compiles Solidity using local solc 0.8.26 and starts a temporary Hardhat Network node on 127.0.0.1:8545 (31337), deploys two test tokens and seeds the pool. Stop with Ctrl+C. Restarting creates a new chain. Reload the page after restart. The standalone web/index.html opened via file:// simulates the same calculations without blockchain transactions.

The default signer is an unlocked local test account. Use only on an isolated development machine. Never expose RPC or use real assets. Optional MetaMask mode requires a dedicated test account on this local network. The local deployer supplies demo tokens and test gas to empty balances on connection. The UI requests approvals for the required amounts when needed. A and B use four decimals. LP is shown in classroom units of 10,000 raw shares, independent of MLP metadata. All contract examples below use raw units.

## Derivation

Let x and y be input and output reserves, d the input, and q the output. Only the fee-adjusted input determines q.

```text
k = x y
(x + 0.997 d)(y - q) = x y
x y + 0.997 d y - (x + 0.997 d) q = x y
(x + 0.997 d) q = 0.997 d y
q = (997 d y) / (1000 x + 997 d)
amountOut = floor(q)
```

The pool receives all of d. Consequently (x + d)(y - floor(q)) >= x y. This statement applies to swaps. Burning LP shares reduces both reserves.

## Trade size and price

Each row starts from 1,000,000 A and 4,000,000 B. The bars show the spot price **after** an independent A to B swap, calculated as (y - amountOut)/(x + d). One block is about 0.2 B per A.

```text
Input A     Spot B/A
      0     ████████████████████  4.000
 10,000     ████████████████████  3.921
100,000     █████████████████     3.307
500,000     █████████             1.780
```

A larger trade takes a larger fraction of B while increasing A. The interface plots the current constant-product curve, not a historical time series.

## Liquidity and security

* The first deposit mints floor(sqrt(A B)) units, including 1,000 permanently assigned to DEAD. This makes share inflation more costly by leaving a locked claim. Later deposits use only the amounts matching the reserve ratio. Burns pay proportional amounts rounded down.
* Minimum output, minimum shares and both withdrawal minima revert on an unacceptable result. They limit slippage but cannot rule out sandwich trades within that tolerance.
* All five pool-mutating methods use nonReentrant. Inputs are pulled with SafeERC20. Reserves change before outbound transfers. A failed transfer reverts the operation.
* Direct transfers leave pricing unchanged until anyone calls sync. Anyone can instead claim excess via skim. Never transfer assets directly as a deposit.
* Assumes standard tokens. Transfer fees and rebases are unsupported. Extreme products can overflow and revert. No deadline, external price check or independent audit. For local study only.

## Verification

The Hardhat and Mocha test suite uses local EVM snapshots, five fixed quotes, proportional and capped deposits, withdrawals, both swap directions, rejected transactions and donations. A seeded generator checks 100 bounded quotes and 40 consecutive swaps. These are finite checks, not a proof. The instructor's hidden suite is separate.
