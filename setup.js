const fs = require('fs'),
  solc = require('solc'),
  ethers = require('ethers')
const sources = {}
for (const name of ['MiniAMM', 'DemoToken'])
  sources[name] = { content: fs.readFileSync('src/' + name + '.sol', 'utf8') }
const build = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: 'Solidity',
      sources,
      settings: {
        evmVersion: 'shanghai',
        outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
      },
    }),
    {
      import: (path) => ({
        contents: fs.readFileSync('node_modules/' + path, 'utf8'),
      }),
    },
  ),
)
if (!build.contracts) throw Error(JSON.stringify(build.errors))
module.exports = async function setup(rpc, seed = true) {
  const provider = new ethers.BrowserProvider(rpc, undefined, {
    cacheTimeout: -1,
  })
  provider.pollingInterval = 30
  const signer = await provider.getSigner()
  async function deploy(name, ...args) {
    const c = build.contracts[name][name]
    const instance = await new ethers.ContractFactory(
      c.abi,
      c.evm.bytecode.object,
      signer,
    ).deploy(...args)
    return instance.waitForDeployment()
  }
  const a = await deploy('DemoToken', 'A'),
    b = await deploy('DemoToken', 'B')
  const p = await deploy('MiniAMM', a.target, b.target)
  if (seed) {
    await (await a.approve(p.target, 1000000)).wait()
    await (await b.approve(p.target, 4000000)).wait()
    await (await p.addLiquidity(1000000, 4000000, 1999000)).wait()
  }
  return { a, b, p, signer, provider }
}
