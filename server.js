const fs = require('fs'),
  http = require('http'),
  setup = require('./setup')
const chain = require('ganache').server({
  logging: { quiet: true },
  chain: { chainId: 31337 },
})
async function main() {
  await chain.listen(8545, '127.0.0.1')
  const { a, b, p } = await setup(chain.provider)
  const config = {
    a: a.target,
    b: b.target,
    p: p.target,
    token: a.interface.format(),
    pool: p.interface.format(),
  }
  const files = {
    '/': 'web/index.html',
    '/ethers.js': 'node_modules/ethers/dist/ethers.umd.min.js',
  }
  http
    .createServer((req, res) => {
      if (req.url === '/config') return res.end(JSON.stringify(config))
      if (!Object.hasOwn(files, req.url)) {
        res.writeHead(404)
        return res.end()
      }
      res.setHeader(
        'Content-Type',
        req.url === '/' ? 'text/html; charset=utf-8' : 'text/javascript',
      )
      res.end(fs.readFileSync(files[req.url]))
    })
    .listen(3000, '127.0.0.1', () =>
      console.log('Open http://127.0.0.1:3000 • local test chain only'),
    )
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
