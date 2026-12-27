// The link on Apple's own iPhone simulator, in the real Safari of a phone: open, Start, download, listen, English. node iphone.mjs SITE_FOLDER
// The recording is played into the page as its microphone, through the phone's own sound system.
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, appendFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
const root = resolve(process.argv[2]), wait = ms => new Promise(done => setTimeout(done, ms)), say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a), speech = JSON.parse(readFileSync('speech.json', 'utf8'))
mkdirSync('shots', { recursive:true })
const kinds = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.wasm':'application/wasm', '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.png':'image/png' }
createServer(async (ask, reply) => {
  let name = decodeURIComponent(new URL(ask.url, 'http://x').pathname); if (name.endsWith('/')) name += 'index.html'
  try { const path = name === '/speech.wav' ? resolve('speech.wav') : resolve(join(root, name)); if (name !== '/speech.wav' && !path.startsWith(root + sep)) throw 0; const data = await readFile(path); reply.writeHead(200, { 'content-type':kinds[extname(path)] || 'application/octet-stream', 'content-length':data.length }).end(data) } catch { reply.writeHead(404).end() }
}).listen(8080, '127.0.0.1')
const driver = spawn('safaridriver', ['-p', '4444', '--diagnose'], { stdio:'inherit' }); await wait(2500)
const call = async (method, path, body) => { const r = await fetch('http://127.0.0.1:4444' + path, { method, body:body && JSON.stringify(body), headers:{ 'content-type':'application/json' } }), d = await r.json(); if (d.value?.error) throw Error(d.value.error + ': ' + d.value.message); return d.value }
let session
for (let i = 0; !session; i++) session = await call('POST', '/session', { capabilities:{ alwaysMatch:{ browserName:'safari', platformName:'iOS', 'safari:useSimulator':true, 'safari:deviceType':'iPhone', 'webkit:alwaysAllowAutoplay':true } } }).catch(async e => { say(e.message); if (i > 5) throw e; await wait(10000) })
say('phone:', JSON.stringify(session.capabilities)); const s = '/session/' + session.sessionId
const js = (script, ...args) => call('POST', s + '/execute/sync', { script, args }), shot = async name => execFileSync('sh', ['-c', `base64 -d > shots/iphone-${name}.png`], { input:await call('GET', s + '/screenshot') })
// The driver's own tap sometimes misses on a simulator. Then a finger at the middle of the button, then the button itself.
const click = async (css, worked) => {
  const ways = {
    tap:async () => { const e = await call('POST', s + '/element', { using:'css selector', value:css }); await call('POST', `${s}/element/${Object.values(e)[0]}/click`, {}) },
    // Where does a touch arrive? The simulator's own bars can shift it. A second touch then goes where it has to.
    finger:async () => {
      await js(`globalThis.touched = []; for (const type of ['pointerdown','click']) document.addEventListener(type, e => touched.push([type, Math.round(e.clientX), Math.round(e.clientY), e.target.id || e.target.className || e.target.tagName, e.isTrusted]), true)`)
      const at = async (x, y) => { await call('POST', s + '/actions', { actions:[{ type:'pointer', id:'finger', parameters:{ pointerType:'touch' }, actions:[{ type:'pointerMove', duration:0, x, y }, { type:'pointerDown', button:0 }, { type:'pause', duration:90 }, { type:'pointerUp', button:0 }] }] }); await wait(1200); const got = await js('return globalThis.touched.splice(0)'); say('touch at', x, y, 'arrived as', JSON.stringify(got)); return got }
      const { x, y } = await js(`const r = document.querySelector('${css}').getBoundingClientRect(); return { x:Math.round(r.x + r.width / 2), y:Math.round(r.y + r.height / 2) }`), got = (await at(x, y))[0]
      if (got && Math.abs(got[2] - y) > 4) await at(2 * x - got[1], 2 * y - got[2])
      else if (!got) for (const more of [60, 100, -60]) if ((await at(x, y + more)).length) break
    },
    old:async () => { const { x, y } = await js(`const r = document.querySelector('${css}').getBoundingClientRect(); return { x:Math.round(r.x + r.width / 2), y:Math.round(r.y + r.height / 2) }`); await call('POST', s + '/actions', { actions:[{ type:'pointer', id:'finger', parameters:{ pointerType:'touch' }, actions:[{ type:'pointerMove', duration:0, x, y }, { type:'pointerDown', button:0 }, { type:'pause', duration:80 }, { type:'pointerUp', button:0 }] }] }) },
    direct:() => js(`document.querySelector('${css}').click()`)
  }
  for (const [name, way] of Object.entries(ways)) { await way().catch(e => say(name, e.message)); await wait(2500); if (await js('return ' + worked)) return say(css, 'answered to', name) }
  throw Error(css + ' does not answer')
}
await call('POST', s + '/url', { url:'http://localhost:8080/' }); await wait(4000); await shot('1-opened')
say('page:', await js(`return JSON.stringify({ wrong:document.querySelector('#wrong')?.textContent, tip:document.querySelector('#home')?.innerText, storage:!!navigator.storage?.getDirectory, isolated:crossOriginIsolated, ua:navigator.userAgent })`))
await js(`const media = navigator.mediaDevices; media.getUserMedia = async want => { const sound = new AudioContext(), to = sound.createMediaStreamDestination(), node = sound.createBufferSource(); node.buffer = await sound.decodeAudioData(await (await fetch('/speech.wav')).arrayBuffer()); node.connect(to); globalThis.play = () => { node.start(); globalThis.playAt = Date.now() }; await sound.resume(); return to.stream }; addEventListener('error', e => (globalThis.bad ??= []).push(e.message))`)
let t = Date.now(); await click('#start', `document.querySelector('#start span').textContent !== 'Start translation'`); let text = ''
for (let i = 0; i < 240 && text !== 'Stop'; i++) { await wait(1000); text = await js(`return document.querySelector('#start span').textContent`); if (i % 10 === 0) say(text, '|', await js(`return document.querySelector('#hint').textContent + document.querySelector('#alert').textContent`)); if (i === 6) await shot('2-loading') }
say('listening after', Date.now() - t, 'ms'); await js('play()'); await wait(9000); await shot('3-listening'); await wait((speech.at(-1).end + 3) * 1000 - 9000 + 4000)
const lines = await js(`return [...document.querySelectorAll('#lines .said')].map(row => [...row.querySelectorAll('p')].map(p => p.textContent))`); for (const l of lines) say('   ', l.join('  →  ')); await click('#start', `document.querySelector('#start span').textContent === 'Start again'`); await shot('4-stopped')
const flat = x => x.replace(/[^א-ת0-9 ]/g, ' ').split(/\s+/).filter(Boolean), have = flat(lines.map(l => l[0]).join(' ')), want = flat(speech.map(x => x.text).join(' ')), hit = want.filter(w => have.includes(w)).length / want.length
say('errors:', await js(`return JSON.stringify(globalThis.bad ?? [])`)); const ok = text === 'Stop' && hit > .6 && lines.some(l => l[1]); say(ok ? 'PASS' : 'FAIL', 'iPhone simulator:', Math.round(hit * 100), '% of the Hebrew words heard')
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${ok ? '✅' : '❌'} iPhone simulator, Safari: ${Math.round(hit * 100)} % of the Hebrew words heard\n`)
await call('DELETE', s).catch(() => {}); driver.kill(); process.exit(ok ? 0 : 1)
