const { subtask } = require('hardhat/config')
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, TASK_NODE_SERVER_READY } =
  require('hardhat/builtin-tasks/task-names')

// Use the compiler pinned in package-lock.json, including when offline.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({ solcVersion }, hre, runSuper) => {
  if (solcVersion !== '0.8.26') return runSuper()
  return {
    compilerPath: require.resolve('solc/soljson.js'),
    isSolcJs: true,
    version: solcVersion,
    longVersion: require('solc').version(),
  }
})

// Deploy into the same node that serves MetaMask requests.
subtask(TASK_NODE_SERVER_READY).setAction(async ({ provider }) => {
  await require('./server')(provider)
})

module.exports = {
  solidity: { version: '0.8.26', settings: { evmVersion: 'shanghai' } },
  paths: { sources: './src' },
  networks: { hardhat: { chainId: 31337 } },
  mocha: { timeout: 60000 },
}
