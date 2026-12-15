// Servidor estático do protótipo: os mesmos arquivos em qualquer endereço
// (commander., pokemon., telao.countergamehouse.com.br apontados para 127.0.0.1).
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const port = Number(process.env.PORT || 8787)
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  const file = path === '/' ? 'telao.html' : path.slice(1)
  try {
    const body = await readFile(join(dir, file))
    res.writeHead(200, { 'content-type': extname(file) === '.html' ? 'text/html; charset=utf-8' : 'text/javascript' })
    res.end(body)
  }
  catch {
    res.writeHead(404).end()
  }
}).listen(port, () => console.log(`protótipo em http://*:${port}`))
