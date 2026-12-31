// The first day with Ktuviti, on a real Mac of GitHub: download, open, move to Applications, both questions of the Mac, a call, a class, both, a refusal, a meeting in full screen,
// a film in English with Hebrew subtitles, and the same on a Mac that has hardly any time left, like an old one.
// node rehearse.mjs Ktuviti-Mac.zip     Hebrew is played into BlackHole, a loudspeaker and microphone made of software: what is played there also arrives at its microphone.
import { chromium } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
const zip = resolve(process.argv[2]), app = 'Ktuviti.app', id = 'app.ktuviti', home = '/Applications/' + app, port = 9333, results = []
mkdirSync('shots', { recursive:true })
const wait = ms => new Promise(done => setTimeout(done, ms)), run = (...a) => { try { return execFileSync(a[0], a.slice(1), { encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:120000 }).trim() } catch (e) { return 'ERROR ' + (e.stderr || e.message).trim().slice(0, 600) } }
const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const check = (name, ok, more = '') => { results.push([name, !!ok, more]); say(ok ? 'PASS' : 'FAIL', name, more) }
let shots = 0
const shot = name => run('screencapture', '-x', `shots/${String(++shots).padStart(2, '0')}-${name}.png`)
const apple = text => run('osascript', '-e', text)
const flat = s => s.replace(/[^א-ת0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
const wrong = (a, b) => { const d = Array.from({ length:b.length + 1 }, (_, i) => i); a.forEach((x, i) => { let p = d[0]; d[0] = i + 1; b.forEach((y, j) => { const q = d[j+1]; d[j+1] = Math.min(q + 1, d[j] + 1, p + (x !== y)); p = q }) }); return d.at(-1) / a.length }
const speech = JSON.parse(readFileSync('speech.json', 'utf8')), film = JSON.parse(readFileSync('english.json', 'utf8')), latin = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean)

// The questions of the Mac, read and answered like a person would
const asked = []
let answer = 'Allow', watching = true
void (async () => {
  while (watching) {
    for (const process of ['UserNotificationCenter', 'universalAccessAuthWarn', 'CoreServicesUIAgent']) {
      const text = apple(`tell application "System Events" to if exists process "${process}" then tell process "${process}" to if exists window 1 then return (value of static texts of window 1 as text) & " |" & (name of buttons of window 1 as text)`)
      if (!text || text.startsWith('ERROR') || text === 'missing value') continue
      if (asked.at(-1)?.text !== text) { asked.push({ process, text }); say('the Mac asks:', text); shot('question') }
      const names = answer === 'Allow' ? ['Allow', 'OK', 'Open'] : ['Don’t Allow', "Don't Allow"]
      for (const name of names) apple(`tell application "System Events" to tell process "${process}" to if exists button "${name}" of window 1 then click button "${name}" of window 1`)
    }
    await wait(700)
  }
})()

say('macOS', run('sw_vers', '-productVersion'), run('uname', '-m'), run('sysctl', '-n', 'machdep.cpu.brand_string'), run('sysctl', '-n', 'hw.ncpu'), 'cores', run('sysctl', '-n', 'hw.memsize') / 2 ** 30, 'GB')
say('sound out:', run('SwitchAudioSource', '-c'), '| in:', run('SwitchAudioSource', '-c', '-t', 'input'))

// 1. As downloaded
const down = homedir() + '/Downloads'
mkdirSync(down, { recursive:true }); run('ditto', '-x', '-k', zip, down)
check('the download opens', existsSync(`${down}/${app}`))
const seal = run('codesign', '--verify', '--deep', '--strict', '--verbose=1', `${down}/${app}`); check('the seal is whole', !seal.startsWith('ERROR'), seal)
say('Gatekeeper says:', run('spctl', '--assess', '--type', 'execute', '-vv', `${down}/${app}`)); say('kinds of code:', run('lipo', '-archs', `${down}/${app}/Contents/MacOS/Ktuviti`))
run('open', `${down}/${app}`)
const lives = () => { const p = run('pgrep', '-fl', 'MacOS/Ktuviti$'); return !p.startsWith('ERROR') && p.includes('/Applications/') }
for (let i = 0; i < 60 && !lives(); i++) await wait(1000)
check('it moves itself to Applications', existsSync(home) && lives(), run('pgrep', '-fl', 'MacOS/Ktuviti$')); await wait(5000); shot('first-opened')
run('pkill', '-TERM', '-x', 'Ktuviti'); await wait(4000)

// 2. Opened as usual, with an ear for this test
const open = async () => {
  run('open', '-a', home, '--args', '--remote-debugging-port=' + port)
  for (let i = 0; i < 60; i++) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
      for (let k = 0; k < 40; k++) { const page = browser.contexts()[0]?.pages().find(p => p.url().endsWith('/home.html')); if (page) { page.setDefaultTimeout(15000); await page.locator('#start').waitFor(); const go = page.locator('#hello .go'); if (await go.isVisible()) { shot('first-page'); await go.click() } return page } await wait(500) }
    } catch { await wait(1000) }
  }
  throw Error('Ktuviti did not open')
}
const quit = async () => { run('pkill', '-TERM', '-x', 'Ktuviti'); for (let i = 0; i < 20 && !run('pgrep', '-f', home).startsWith('ERROR'); i++) await wait(500); await wait(1500) }
let page = await open()
const on = () => page.evaluate(() => [...document.querySelectorAll('.tile')].map(x => x.getAttribute('aria-checked')).join())
const choose = async want => { for (const i of [0, 1]) if (want[i]) { const now = (await on()).split(','); if (now[i] !== 'true') await page.locator('.tile').nth(i).click() } for (const i of [0, 1]) if (!want[i] && (await on()).split(',')[i] === 'true') await page.locator('.tile').nth(i).click(); return on() }
const start = async () => { const t = Date.now(); await page.locator('#start').click(); await page.locator('#start').filter({ hasText:'Stop translation' }).waitFor({ timeout:150000 }).catch(() => {}); return Date.now() - t }
const stop = async () => { if ((await page.locator('#start').innerText()).includes('Stop')) await page.locator('#start').click(); await wait(800) }
// play: how the speech is played. during: something that happens meanwhile.
const listen = async (name, play = ['afplay', 'speech.wav'], during = null, spoken = speech) => {
  const english = spoken === film, plain = english ? latin : flat, other = english ? /[א-ת]/ : /[a-z]/i
  await page.evaluate(() => { document.querySelector('#sure').click(); globalThis.heardAt = []; globalThis.pictures = []; const seen = new Set(); globalThis.eye?.disconnect(); globalThis.eye = new MutationObserver(() => { pictures.push([Date.now(), [...document.querySelectorAll('#lines .said')].slice(-7).map(row => row.querySelector('p').textContent).join(' ')]); for (const row of document.querySelectorAll('#lines .said')) { const text = [...row.querySelectorAll('p')].map(p => p.textContent).join(' → '); if (!seen.has(text)) { seen.add(text); heardAt.push([Date.now(), text, !row.classList.contains('draft')]) } } }); eye.observe(document.querySelector('#lines'), { subtree:true, childList:true, characterData:true, attributes:true }) })
  const began = Date.now(), player = spawn(play[0], play.slice(1)), over = new Promise(done => player.on('exit', done)), load = []
  const meter = setInterval(() => load.push(run('ps', '-Ao', '%cpu,rss,command').split('\n').filter(l => l.includes(home)).map(l => l.trim().split(/\s+/)).reduce((s, x) => [s[0] + +x[0], s[1] + x[1] / 1024], [0, 0])), 4000)
  await wait(9000); await during?.(); shot(name); await Promise.race([over, wait(90000).then(() => say('the player did not end'))]); await wait(5000); clearInterval(meter)
  const events = await page.evaluate(() => heardAt), lines = await page.evaluate(() => [...document.querySelectorAll('#lines .said')].map(row => [...row.querySelectorAll('p')].map(p => p.textContent)))
  const he = lines.map(l => l[0]).join(' '), rate = wrong(plain(spoken.map(s => s.text).join(' ')), plain(he))
  for (const l of lines) say('   ', l.join('  →  '))
  say('    when:', events.filter((e, i, all) => i < 3 || e[2] && !all.slice(0, i).some(x => x[2] && x[1] === e[1])).map(e => ((e[0] - began) / 1000).toFixed(1) + (e[2] ? ' done ' : ' ') + e[1].split(' → ')[0].slice(0, 22)).join(' | '), '| spoken from', spoken.map(x => x.at.toFixed(1) + ' to ' + x.end.toFixed(1)).join(', '))
  const first = events[0] ? events[0][0] - began - spoken[0].at * 1000 : null
  // How old are the newest words on the screen while somebody speaks, and how late does the end of the last sentence come?
  const words = spoken.flatMap(x => { const w = plain(x.text); return w.map((v, n) => [v, began + 1000 * (x.at + (x.end - x.at) * (n + 1) / w.length)]) }), ages = []; let place = -1, n = 0
  const pictures = await page.evaluate(() => globalThis.pictures)
  for (let t = began + 1000 * spoken[0].at + 2500; t < began + 1000 * spoken.at(-1).end; t += 250) {
    for (; n < pictures.length && pictures[n][0] <= t; n++) { const m = plain(pictures[n][1]).slice(-6); let best = -1, most = 1.4; for (let j = Math.min(words.length - 1, place + 60); j >= Math.max(0, place - 12); j--) { let score = 0; for (let q = 0; q < m.length && j - q >= 0; q++) if (words[j - q][0] === m[m.length - 1 - q]) score++; if (score > most) { most = score; best = j } } place = Math.max(place, best) }
    const due = words.filter(x => x[1] <= t).length - 1; ages.push(due <= place ? 0 : t - words[place + 1][1])
  }
  ages.sort((a, b) => a - b); const age = k => (ages[Math.min(ages.length - 1, Math.floor(ages.length * k))] / 1000).toFixed(1), end = ((pictures.at(-1)?.[0] ?? 0) - began) / 1000 - spoken.at(-1).end
  check(name + (english ? ': English is heard and written in Hebrew' : ': Hebrew is heard and written in English'), rate < .4 && lines.every(l => l.length > 1 && other.test(l[1])) && end < 20, `${Math.round(rate * 100)} % wrong ${english ? 'English' : 'Hebrew'} words, newest words are ${age(.5)} s old, in the worst tenth ${age(.9)} s, at most ${age(1)} s, finished ${end.toFixed(1)} s after the end, first words ${first} ms after the voice began, processor ${Math.round(Math.max(0, ...load.map(x => x[0])))} % of one core, memory ${Math.round(Math.max(0, ...load.map(x => x[1])))} MB`)
  return { rate, events }
}
const busy = on => { if (on) for (let i = 0; i < +run('sysctl', '-n', 'hw.ncpu'); i++) others.push(spawn('sh', ['-c', 'while :; do :; done'])); else for (const x of others.splice(0)) x.kill('SIGKILL') }, others = []
const alert = () => page.evaluate(() => { const a = document.querySelector('#alert'); return a.hidden ? '' : a.textContent })

// 3. A call: only the sound of the computer. The Mac asks for it once.
shot('ready'); await choose([false, true]); let ms = await start(); await wait(1500); shot('call-started'); check('computer sound opens', await on() === 'false,true' && !await alert(), `after ${ms} ms ${await alert()}`)
check('the Mac asked about sound only, not about the screen', asked.some(q => /audio/i.test(q.text)) && !asked.some(q => /record.*screen/i.test(q.text)), asked.map(q => q.text).join(' // ')); await listen('call'); await stop()
// 3b. Headphones: the call goes to another output than everything else, and the main output changes in the middle. Ktuviti has to hear all of it.
const main = where => run('SwitchAudioSource', '-s', where), outputs = run('SwitchAudioSource', '-a', '-t', 'output'); say('outputs:', outputs.replace(/\n/g, ', '))
if (outputs.includes('BlackHole 16ch')) {
  await choose([false, true]); await start(); await wait(1500)
  await listen('output-changes', ['afplay', 'speech.wav'], () => { say('main output now:', main('BlackHole 16ch')); return wait(500) }); check('still listening after the output changed', await on() === 'false,true' && !await alert(), await alert())
  await listen('call-on-other-output', ['./play', 'speech.wav', 'BlackHole2ch_UID']); await stop(); main('BlackHole 2ch'); await wait(1500)
} else check('a second output for the headphones', false, outputs)
// 4. A class: only the microphone
await choose([true, false]); ms = await start(); check('microphone opens', await on() === 'true,false' && !await alert(), `after ${ms} ms ${await alert()}`); await listen('class'); await stop()
// 5. Both, the way Ktuviti starts by itself, while another program fills the screen
await choose([true, true]); ms = await start(); check('both open', await on() === 'true,true' && !await alert(), `after ${ms} ms ${await alert()}`); await listen('both')
run('open', '-a', 'TextEdit', 'speech.txt'); await wait(4000)
apple('tell application "System Events" to tell process "TextEdit" to set value of attribute "AXFullScreen" of window 1 to true'); await wait(3000); await listen('full-screen'); apple('tell application "System Events" to tell process "TextEdit" to set value of attribute "AXFullScreen" of window 1 to false'); await wait(2000); await stop(); run('pkill', '-x', 'TextEdit')
// 5b. Two people at once, one in the room and one in a call on loudspeakers. Both have to be written, and this Mac has to keep up. BlackHole cannot keep them apart, so the sound is handed over in the window.
await stop()
await page.evaluate(async wav => {
  const c = new AudioContext({ sampleRate:48000, sinkId:{ type:'none' } }), sound = await c.decodeAudioData(Uint8Array.from(atob(wav), x => x.charCodeAt(0)).buffer), bus = { mic:c.createGain(), computer:c.createGain() }, later = c.createDelay(1), room = c.createGain()
  await c.resume(); later.delayTime.value = .06; room.gain.value = .4; bus.computer.connect(later).connect(room).connect(bus.mic)
  const hiss = c.createBuffer(1, 96000, 48000), data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = (Math.random() - .5) * .001
  const loop = c.createBufferSource(); loop.buffer = hiss; loop.loop = true; loop.connect(bus.mic); loop.start()
  const give = kind => { const to = c.createMediaStreamDestination(); bus[kind].connect(to); return to.stream }
  navigator.mediaDevices.getUserMedia = async () => give('mic'); navigator.mediaDevices.getDisplayMedia = async () => give('computer')
  globalThis.speak = (kind, from, to) => { const x = c.createBufferSource(); x.buffer = sound; x.connect(bus[kind]); x.start(0, from, to - from) }
}, readFileSync('speech.wav').toString('base64'))
await choose([true, true]); await start(); await wait(1500)
const parts = [], loads = [], meter = setInterval(() => loads.push(run('ps', '-Ao', '%cpu,command').split('\n').filter(l => l.includes(home)).reduce((s, l) => s + parseFloat(l), 0)), 3000)
for (const [far, near] of [[1, 2], [2, 0], [0, 1]]) {
  await page.evaluate(() => { for (const row of document.querySelectorAll('#lines .said:not(.draft)')) row.earlier = true })
  await page.evaluate(([a, b]) => { speak('computer', a.at - .2, a.end + .3); speak('mic', b.at - .2, b.end + .3) }, [speech[far], speech[near]])
  const ends = Date.now() + 1000 * Math.max(speech[far].end - speech[far].at, speech[near].end - speech[near].at) + 500; await wait(ends - Date.now())
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#lines .said')].filter(row => !row.earlier).map(row => [row.className, ...[...row.querySelectorAll('p')].map(p => p.textContent)]))
  let now = await rows(), last = Date.now(); for (let i = 0; i < 40 && Date.now() - last < 4000; i++) { await wait(500); const next = await rows(); if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; last = Date.now() } }
  const got = new Set(flat(now.map(r => r[1]).join(' '))), share = i => { const w = flat(speech[i].text); return w.filter(x => got.has(x)).length / w.length }
  for (const r of now) say('   ', r.slice(1).join('  →  ')); parts.push([share(far), share(near), (last - ends) / 1000, now.every(r => r[2])])
}
clearInterval(meter)
const middle = k => Math.round(100 * parts.reduce((s, x) => s + x[k], 0) / parts.length)
check('two people at once, one in the room and one on loudspeakers', middle(0) > 50 && middle(1) > 50 && parts.every(x => x[3]), `right words of the call ${middle(0)} %, of the room ${middle(1)} %, last change ${parts.map(x => x[2].toFixed(1)).join(', ')} s after the last word, processor ${Math.round(Math.max(0, ...loads))} %`)
// 5c. Learning English: a film in English, both sources on as from the first day, Hebrew beside it. Then once more while other programs take half of this Mac.
await quit(); page = await open(); await page.locator('#switch').click(); await wait(600); check('Switch: hears English, writes Hebrew', await page.locator('#say').innerText() === 'Hears English, writes Hebrew'); shot('english-chosen')
await start(); await wait(1500); await listen('film', ['afplay', 'english.wav'], () => wait(9000), film); shot('film-over')
busy(true); await wait(2000); await listen('film-on-a-slow-mac', ['afplay', 'english.wav'], () => wait(9000), film); await stop()
await page.locator('#switch').click(); await wait(600); await start(); await wait(1500); await listen('class-on-a-slow-mac'); busy(false); await stop()
// 5d. What was said is in the person's own folder, without another question. Settings and history as they look on a Mac.
await page.locator('#gear').click(); await wait(1200); shot('settings'); await page.locator('#done').click(); await page.locator('#historyButton').click(); await wait(1500); shot('history')
// A click on a word lights it up with its translation. How long does the first one take, with the list still to be loaded, and the others?
{
  const spots = await page.evaluate(() => [...document.querySelectorAll('#lines .said:not(.draft) > p')].flatMap(p => { const n = [...p.childNodes].find(x => x.nodeType === 3 && x.data.trim()); return n ? [...n.data.matchAll(/[A-Za-zא-ת]{4,}/g)].map(m => { const r = new Range(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const q = r.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, m[0]] }) : [] }).filter(x => x[1] > 150 && x[1] < innerHeight - 40).filter((x, i, all) => i % Math.ceil(all.length / 12) === 0)), got = []
  for (const [x, y, word] of spots) {
    const seen = page.evaluate(() => new Promise(done => { let t = 0; addEventListener('click', () => { t = performance.now() }, { capture:true, once:true }); const both = () => { const row = document.querySelector('.picked'), all = [...document.querySelectorAll('.mate')].map(b => b.getBoundingClientRect()); return !!row && [...row.querySelectorAll('p')].filter(p => { const q = p.getBoundingClientRect(); return all.some(b => b.left + b.width / 2 > q.left - 4 && b.left + b.width / 2 < q.right + 4) }).length === 2 }, look = () => { if (t && both()) return done(Math.round(performance.now() - t)); if (t && performance.now() - t > 1500) return done(-1); requestAnimationFrame(look) }; look() }))
    await wait(60); await page.mouse.click(x, y); got.push([word, await seen])
  }
  shot('click'); const good = got.filter(x => x[1] >= 0); check('a click on a word shows its translation', got.length > 5 && good.length >= got.length * .7, `${good.length} of ${got.length}, first ${got[0]?.[1]} ms, the others at most ${Math.max(...good.slice(1).map(x => x[1]))} ms: ${got.map(x => x[0] + (x[1] < 0 ? ' -' : '')).join(', ')}`)
}
await page.locator('#collapse').click(); await wait(9000)
const place = homedir() + '/Ktuviti', kept = existsSync(place) ? readdirSync(place, { recursive:true }).map(String) : []; check('everything is saved in the folder Ktuviti', kept.some(f => f.endsWith('.pdf')) && kept.some(f => f.endsWith('.jsonl')), kept.length + ' files, ' + kept.filter(f => f.endsWith('.pdf')).length + ' PDF'); check('no other question of the Mac', asked.every(q => /audio|microphone/i.test(q.text)), asked.map(q => q.text.slice(0, 60)).join(' // '))
// 6. Closed and opened again: nothing is asked twice
const before = asked.length; await quit(); page = await open(); ms = await start(); check('opened again: no question, both sources', asked.length === before && await on() === 'true,true' && !await alert(), `${ms} ms ${await alert()}`); await stop()
// 7. Refused: it says so, goes on with the microphone, and leads to the right page
await quit(); say(run('tccutil', 'reset', 'AudioCapture', id)); answer = 'Refuse'; page = await open(); ms = await start(); await wait(2500); shot('refused')
check('refused: says so and goes on with the microphone', await on() === 'true,false' && /System Audio Recording/.test(await alert()), `${ms} ms ${await alert()}`)
await page.locator('#allow').click().catch(() => {}); const questions = asked.length; await wait(26000); shot('settings-page'); check('refused: it does not ask again and again', asked.length === questions, asked.slice(questions).map(q => q.text).join(' // ')); await stop(); await quit()
watching = false
// The Mac's own reports: Ktuviti must not have broken down anywhere, also not while closing.
await wait(6000)
const reports = homedir() + '/Library/Logs/DiagnosticReports', broken = existsSync(reports) ? readdirSync(reports).filter(f => /^Ktuviti/.test(f)) : []
check('no crash report', !broken.length, broken.join(', '))
const diary = homedir() + '/Library/Application Support/Ktuviti/luma-log.txt'; if (existsSync(diary)) say('diary:\n' + readFileSync(diary, 'utf8').split('\n').filter(l => !l.includes('a minute')).slice(0, 60).join('\n'))
say('----'); for (const [name, ok, more] of results) say(ok ? 'PASS' : 'FAIL', name, more)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, results.map(r => `- ${r[1] ? '✅' : '❌'} ${r[0]} ${r[2]}`).join('\n') + '\n')
process.exit(results.every(r => r[1]) ? 0 : 1)
