const ethers = require('ethers')
const { artifacts } = require('hardhat')

module.exports = async function setup(rpc, seed = true) {
  const provider = new ethers.BrowserProvider(rpc, undefined, {
    cacheTimeout: -1,
  })
  provider.pollingInterval = 30
  const signer = await provider.getSigner()
  async function deploy(name, ...args) {
    const c = await artifacts.readArtifact(name)
    const instance = await new ethers.ContractFactory(
      c.abi,
      c.bytecode,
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
