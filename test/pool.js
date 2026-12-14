const { test, before, beforeEach, after } = require('node:test')
const { equal, rejects, ok, deepEqual } = require('node:assert/strict')
const setup = require('../setup')
const rpc = require('ganache').provider({ logging: { quiet: true } })
let a, b, p, me, id
const call = (method) =>
  rpc.request({ method, params: method === 'evm_revert' ? [id] : [] })
before(async () => {
  const env = await setup(rpc, false)
  ;({ a, b, p } = env)
  me = env.signer.address
  await a.approve(p.target, 100000000)
  await b.approve(p.target, 100000000)
  id = await call('evm_snapshot')
})
beforeEach(async () => {
  await call('evm_revert')
  id = await call('evm_snapshot')
})
after(() => rpc.disconnect())
const seed = () => p.addLiquidity(1000000, 4000000, 1999000)
const reserves = async () => [await p.reserveA(), await p.reserveB()]
const swap = (t, n, min = 0) => p.swap(t.target, n, min, me)
for (const [n, x, y, out] of [
  [1, 1000, 1000, 0],
  [100, 1000, 1000, 90],
  [100000, 1000000, 4000000, 362644],
  [1000, 1000, 1000, 499],
  [10, 100, 200, 18],
])
  test('output ' + [n, x, y], async () =>
    equal(await p.getAmountOut(n, x, y), BigInt(out)),
  )
test('ratio', async () => equal(await p.quote(100, 10, 40), 400n))
test('invalid input', async () => {
  await rejects(p.quote(0, 1, 1))
  await rejects(p.getAmountOut(1, 0, 1))
})
test('inverse', async () => equal(await p.getAmountIn(90, 1000, 1000), 100n))
test('lock', async () => {
  await seed()
  equal(await p.balanceOf(me), 1999000n)
  equal(await p.balanceOf(await p.DEAD()), 1000n)
})
test('second deposit', async () => {
  await seed()
  await p.addLiquidity(100, 400, 200)
  equal(await p.totalSupply(), 2000200n)
})
test('unused B stays', async () => {
  await seed()
  const prev = await b.balanceOf(me)
  await p.addLiquidity(100, 900, 0)
  equal(prev - (await b.balanceOf(me)), 400n)
})
test('unused A stays', async () => {
  await seed()
  const prev = await a.balanceOf(me)
  await p.addLiquidity(900, 400, 0)
  equal(prev - (await a.balanceOf(me)), 100n)
})
test('burn', async () => {
  await seed()
  await p.removeLiquidity(200, 100, 400)
  deepEqual(await reserves(), [999900n, 3999600n])
})
test('last LP', async () => {
  await seed()
  await p.removeLiquidity(1999000, 0, 0)
  deepEqual(await reserves(), [500n, 2000n])
})
test('A to B', async () => {
  await seed()
  await swap(a, 100000, 362644)
  deepEqual(await reserves(), [1100000n, 3637356n])
})
test('B to A', async () => {
  await seed()
  await swap(b, 400000)
  deepEqual(await reserves(), [909339n, 4400000n])
})
test('minimum', async () => {
  await seed()
  await rejects(swap(a, 100000, 362645))
  deepEqual(await reserves(), [1000000n, 4000000n])
})
test('missing approval', async () => {
  await a.approve(p.target, 0)
  await rejects(seed())
  equal(await p.totalSupply(), 0n)
})
test('sync', async () => {
  await seed()
  await a.transfer(p.target, 10)
  equal(await p.reserveA(), 1000000n)
  await p.sync()
  equal(await p.reserveA(), 1000010n)
})
test('skim', async () => {
  await seed()
  await b.transfer(p.target, 99)
  await p.skim(me)
  equal(await b.balanceOf(p.target), 4000000n)
})
let state = 12345
function random() {
  state = (1664525 * state + 1013904223) >>> 0
  return state
}
test('fuzz: bounded inputs', async () => {
  for (let i = 0; i < 100; i++) {
    const y = BigInt(random() + 1)
    ok((await p.getAmountOut(random() + 1, random() + 1, y)) < y)
  }
})
test('invariant: 40 swaps', async () => {
  await seed()
  for (let i = 0; i < 40; i++) {
    const [x, y] = await reserves()
    await swap(random() > 2147483648 ? a : b, 100 + (random() % 100000))
    const [u, v] = await reserves()
    ok(u * v >= x * y)
  }
})
