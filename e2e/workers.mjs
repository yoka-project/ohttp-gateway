import { readFileSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { Miniflare, Response } from "miniflare"

const [folder] = process.argv.slice(2)
const settings = JSON.parse(readFileSync(join(folder, "settings.json"), "utf8"))
const seen = []
const held = []
let wanted = { count: Infinity }

const entry = `import module from "./app.wasm"
import { serve } from "./worker.mjs"
export default serve(module)
`

async function pictures(request) {
  const { host, pathname } = new URL(request.url)
  seen.push({ host, pathname, headers: [...request.headers].map(([name]) => name).sort() })
  if (pathname === "/moved") return new Response(null, { status: 302, headers: { location: "https://b.example/9" } })
  if (pathname === "/page") return new Response("<html></html>", { headers: { "content-type": "image/png" } })
  const size = Number(pathname.slice(1))
  const picture = Buffer.alloc(size, "yoka")
  picture.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (host !== "slow.example") return new Response(picture, { headers: { "content-length": `${size}` } })
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(picture)
        held.push(controller)
        if (held.length === wanted.count) wanted.reached()
      },
    }),
  )
}

const worker = (name, outboundService) => ({
  config: {
    name,
    compatibilityDate: "2026-10-01",
    manifest: {
      mainModule: "index.mjs",
      modules: {
        "index.mjs": { type: "esm", contents: entry },
        "worker.mjs": { type: "esm", contents: readFileSync(join(folder, "worker.mjs"), "utf8") },
        "app.wasm": { type: "wasm", contents: readFileSync(join(folder, `${name}.wasm`)) },
      },
    },
    env: {
      ...Object.fromEntries(Object.entries(settings[name]).map(([key, value]) => [key, { type: "text", value }])),
      LIMIT: { type: "rate-limit", namespace: name, simple: { limit: 100_000, period: 60 } },
    },
  },
  dev: { outboundService },
})

const flare = new Miniflare({
  host: "127.0.0.1",
  port: 0,
  logRequests: false,
  workers: [worker("relay", { type: "worker", worker: "gateway" }), worker("gateway", { type: "fetcher", handler: pictures })],
})

console.log((await flare.ready).href)
for await (const line of createInterface({ input: process.stdin })) {
  const [command, count] = line.split(" ")
  if (command === "seen") console.log(JSON.stringify(seen.splice(0)))
  if (command === "held") {
    await new Promise((reached) => (held.length >= count ? reached() : (wanted = { count: Number(count), reached })))
    console.log(held.length)
  }
  if (command === "release") {
    for (const controller of held.splice(0)) controller.close()
    console.log("released")
  }
}
await flare.dispose()
