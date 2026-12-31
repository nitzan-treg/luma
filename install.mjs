// The Windows installer, or the package for the Microsoft Store, on a clean Windows of GitHub: install, open, no microphone, both directions, two people at once, saved session, open again, install over it, remove.
// node install.mjs Ktuviti-Windows-x64.exe     The speech is handed over in the window, because this machine has no sound card.
import { chromium } from 'playwright-core'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
const setup = resolve(process.argv[2]), results = [], home = process.env.USERPROFILE, programs = join(process.env.LOCALAPPDATA, 'Programs'), store = /\.(appx|msix)$/.test(setup) // the package for the Microsoft Store
let data = join(process.env.APPDATA, 'Ktuviti'); const past = join(home, 'Documents/Ktuviti/Ktuviti History')
mkdirSync('shots', { recursive:true })
const wait = ms => new Promise(done => setTimeout(done, ms)), say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a), check = (name, ok, more = '') => { results.push([name, !!ok, more]); say(ok ? 'PASS' : 'FAIL', name, more) }
const ps = text => { try { return execFileSync('powershell', ['-NoProfile', '-Command', text], { encoding:'utf8', timeout:120000 }).trim() } catch (e) { return 'ERROR ' + String(e.stderr || e.message).slice(0, 300) } }
const flat = s => s.toLowerCase().replace(/[^א-תa-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), speech = JSON.parse(readFileSync('speech.json', 'utf8'))
const running = () => Number(ps("@(Get-Process 'Ktuviti' -ErrorAction SilentlyContinue).Count"))
const packed = what => ps(`(Get-AppxPackage | Where-Object Name -like '*Ktuviti*').${what}`)
const where = () => store ? [join(packed('InstallLocation') || 'none', 'app/Ktuviti.exe')].find(existsSync) : existsSync(programs) ? readdirSync(programs).map(d => join(programs, d, 'Ktuviti.exe')).find(existsSync) : null
say(ps('(Get-CimInstance Win32_OperatingSystem).Caption + " " + (Get-CimInstance Win32_OperatingSystem).Version'), ps('(Get-CimInstance Win32_Processor).Name'), process.env.NUMBER_OF_PROCESSORS, 'threads', ps('[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB)'), 'GB')

// 1. Install
const install = () => { const t = Date.now(), r = store ? { status:(x => { if (x) say('Add-AppxPackage:', x); return x.startsWith('ERROR') ? 1 : 0 })(ps(`$ProgressPreference='SilentlyContinue'; Add-AppxPackage -ForceUpdateFromAnyVersion -Path '${setup}'`)) } : spawnSync(setup, ['/S'], { timeout:600000 }); return [r.status, Math.round((Date.now() - t) / 1000)] }
let [code, seconds] = install(); await wait(6000); let exe = where()
check('it installs', code === 0 && exe, `exit ${code} after ${seconds} s, ${exe}`)
if (store) { const family = packed('PackageFamilyName'); data = join(process.env.LOCALAPPDATA, 'Packages', family, 'LocalCache/Roaming/Ktuviti'); check('it is in the Start menu', ps(`(Get-StartApps | Where-Object AppID -like '*Ktuviti*').Name`) === 'Ktuviti', family) }
else { const links = [join(home, 'Desktop', 'Ktuviti.lnk'), join(process.env.APPDATA, 'Microsoft/Windows/Start Menu/Programs/Ktuviti.lnk')].map(existsSync); check('icons on the desktop and in the Start menu', links.every(Boolean), links.join()) }
ps("Get-Process 'Ktuviti' -ErrorAction SilentlyContinue | Stop-Process -Force"); await wait(1500)

// 2. Open it
let app, page; const faults = []
const open = async () => {
  // Started like by a person, with an ear for this test
  if (store) ps(`Invoke-CommandInDesktopPackage -PackageFamilyName '${packed('PackageFamilyName')}' -AppId Ktuviti -Command '${exe}' -Args '--remote-debugging-port=9333'`)
  else spawn(exe, ['--remote-debugging-port=9333'], { detached:true, stdio:'ignore' }).unref()
  page = null
  for (let i = 0; i < 60 && !page; i++) { try { app = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout:10000 }); for (let k = 0; k < 40 && !(page = app.contexts()[0]?.pages().find(p => p.url().endsWith('/home.html'))); k++) await wait(250) } catch { await wait(1000) } }
  if (!page) throw Error('Ktuviti did not open, ' + running() + ' processes')
  page.setDefaultTimeout(20000); page.on('pageerror', e => faults.push(e.message)); await page.locator('#start').waitFor(); await wait(1500)
  const go = page.locator('#hello .go'); if (await go.isVisible()) { await page.screenshot({ path:'shots/first-page.png' }).catch(() => {}); await go.click(); await wait(500) }
}
const shot = name => page.screenshot({ path:`shots/${name}.png` }).catch(() => {}), alert = () => page.evaluate(() => { const a = document.querySelector('#alert'); return a.hidden ? '' : a.textContent.trim() }), label = () => page.locator('#start').innerText()
await open(); await shot('opened'); check('it opens', (await label()).includes('Start'), await page.evaluate(() => document.fonts.status))
check('version', true, readFileSync(join(data, 'luma-log.txt'), 'utf8').split('\n')[0])
// 3. No microphone in this machine: it has to say so in plain words, and stay alive
await page.locator('#start').click(); await wait(9000); const words = await alert(), state = await label(); await shot('no-microphone'); check('without any sound device it explains itself and goes on living', running() > 0 && (words.length > 10 || state.includes('Stop')) && !state.includes('Start'), `"${words}" ${state}`); await page.locator('#start').click(); await wait(1500); check('Stop stops it', (await label()).includes('Start'), await label())
// 4. The sound: Hebrew from recordings, English from the voice of Windows
ps(`Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${resolve('english.wav').replace(/\\/g, '/')}'); $s.Speak('The meeting starts at ten in the morning. Please bring the report and two copies of the budget.'); $s.Dispose()`)
const give = async () => page.evaluate(async ([he, en]) => {
  const c = new AudioContext({ sampleRate:48000, sinkId:{ type:'none' } }), decode = async text => c.decodeAudioData(Uint8Array.from(atob(text), x => x.charCodeAt(0)).buffer), sounds = { he:await decode(he), en:await decode(en) }, bus = { mic:c.createGain(), computer:c.createGain() }, later = c.createDelay(1), room = c.createGain()
  await c.resume(); later.delayTime.value = .06; room.gain.value = .4; bus.computer.connect(later).connect(room).connect(bus.mic)
  const hiss = c.createBuffer(1, 96000, 48000), x = hiss.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() - .5) * .001
  const loop = c.createBufferSource(); loop.buffer = hiss; loop.loop = true; loop.connect(bus.mic); loop.start()
  const stream = kind => { const to = c.createMediaStreamDestination(); bus[kind].connect(to); return to.stream }
  navigator.mediaDevices.getUserMedia = async () => stream('mic'); navigator.mediaDevices.getDisplayMedia = async () => stream('computer'); navigator.mediaDevices.enumerateDevices = async () => [{ kind:'audioinput', deviceId:'x', label:'Test', groupId:'' }]; navigator.mediaDevices.dispatchEvent(new Event('devicechange'))
  globalThis.speak = (what, kind, from = 0, to = sounds[what].duration) => { const s = c.createBufferSource(); s.buffer = sounds[what]; s.connect(bus[kind]); s.start(0, from, to - from); return to - from }
}, [readFileSync('speech.wav').toString('base64'), readFileSync('english.wav').toString('base64')])
const rows = () => page.evaluate(() => [...document.querySelectorAll('#lines .said')].filter(row => !row.earlier).map(row => [...row.querySelectorAll('p')].map(p => p.textContent)))
const listen = async plays => {
  await page.evaluate(() => { for (const row of document.querySelectorAll('#lines .said:not(.draft)')) row.earlier = true })
  const began = Date.now(), long = await page.evaluate(plays => Math.max(...plays.map(p => speak(...p))), plays); let first = 0, now = [], last = Date.now()
  while (Date.now() - began < long * 1000 + 25000 && (Date.now() - began < long * 1000 + 1500 || Date.now() - last < 4000)) { await wait(100); const next = await rows(); if (!first && next[0]?.[1]) first = Date.now() - began; if (JSON.stringify(next) !== JSON.stringify(now)) { now = next; last = Date.now() } }
  for (const r of now) say('   ', r.join('  →  ')); const got = new Set(flat(now.map(r => r[0]).join(' '))); return { now, first, late:(last - began - long * 1000) / 1000, share:text => Math.round(100 * flat(text).filter(w => got.has(w)).length / flat(text).length) }
}
const start = async () => { await page.locator('#start').click(); await page.locator('#start').filter({ hasText:'Stop translation' }).waitFor({ timeout:90000 }).catch(() => {}); await wait(1500); return (await label()).includes('Stop') }, stop = async () => { if ((await label()).includes('Stop')) await page.locator('#start').click(); await wait(1500) }
const hears = () => page.evaluate(() => document.querySelector('#hears b').textContent), part = i => [speech[i].at - .2, speech[i].end + .3]
await give(); if (!/עברית/.test(await hears())) await page.locator('#switch').click(); await wait(800)
check('both sources open', await start() && await page.evaluate(() => [...document.querySelectorAll('.tile')].every(x => x.getAttribute('aria-checked') === 'true')), await alert())
let got = await listen([['he', 'mic']]); const all = speech.map(s => s.text).join(' '); await shot('hebrew'); check('Hebrew from the microphone becomes English', got.share(all) > 70 && got.now.every(r => /[a-z]{3}/i.test(r[1])), `${got.share(all)} % of the words, first words after ${got.first - 1000} ms`)
got = await listen([['he', 'computer']]); check('Hebrew from the computer, on loudspeakers', got.share(all) > 70 && got.now.length < 7, `${got.share(all)} % of the words, ${got.now.length} lines, nothing twice`)
const pairs = []; for (const [far, near] of [[1, 2], [2, 0], [0, 1]]) { const g = await listen([['he', 'computer', ...part(far)], ['he', 'mic', ...part(near)]]); pairs.push([g.share(speech[far].text), g.share(speech[near].text), g.late]) }
await shot('two-people'); const mean = k => Math.round(pairs.reduce((s, p) => s + p[k], 0) / 3); check('two people at once', mean(0) > 55 && mean(1) > 55, `computer ${mean(0)} %, room ${mean(1)} %, last change ${pairs.map(p => p[2].toFixed(1)).join(', ')} s after the last word`); await stop()
await page.locator('#switch').click(); await wait(800); const other = await start(); got = await listen([['en', 'mic']]); await shot('english'); const english = 'The meeting starts at ten in the morning. Please bring the report and two copies of the budget.'
check('English becomes Hebrew', other && got.share(english) > 70 && got.now.every(r => /[א-ת]{2}/.test(r[1])), `${got.share(english)} % of the words, first words after ${got.first} ms`); await stop(); await wait(6000)
// 5. What was said is kept, and Ktuviti opens again the way it was left
const pdf = ps("(Get-ChildItem -Recurse -Filter 'Ktuviti *.pdf' $env:USERPROFILE -ErrorAction SilentlyContinue | Select-Object -First 3 | ForEach-Object { $_.FullName + ' ' + $_.Length }) -join '; '"), saved = existsSync(past) ? readdirSync(past) : []; check('the session is saved, also as a PDF', saved.length && pdf.length > 5, saved.join() + ' | ' + pdf)
const close = async () => { await page.locator('#quit').click({ timeout:8000 }).catch(() => {}); for (let i = 0; i < 24 && running(); i++) await wait(500); await app.close().catch(() => {}) }; await close(); check('it closes completely', running() === 0, running() + ' left')
await open(); check('it opens again with the same settings', /English/.test(await hears()), await hears()); await close()
// 6. A newer version over it, then away with it
;[code, seconds] = install(); await wait(5000); ps("Get-Process 'Ktuviti' -ErrorAction SilentlyContinue | Stop-Process -Force"); exe = where(); await open(); check('installing it over the old one works', code === 0 && (await label()).includes('Start'), `after ${seconds} s`); await close()
const diary = readFileSync(join(data, 'luma-log.txt'), 'utf8')
if (store) { ps("Get-AppxPackage | Where-Object Name -like '*Ktuviti*' | Remove-AppxPackage") } else { const folder = resolve(exe, '..'), away = readdirSync(folder).find(f => /^Uninstall/.test(f)); spawnSync(join(folder, away), ['/S'], { timeout:120000 }) }
for (let i = 0; i < 40 && existsSync(exe); i++) await wait(1000)
check('it can be removed, and the saved sessions stay', !existsSync(exe) && readdirSync(past).length === saved.length, String(existsSync(exe)))
const bad = diary.split('\n').filter(l => /  fault  |broke down|helper ended/.test(l)); say('diary:\n' + diary.split('\n').slice(0, 45).join('\n')); check('no fault in the diary, no crash', !bad.length && !faults.length, [...bad, ...faults].slice(0, 4).join(' // '))
say('----'); for (const [name, ok, more] of results) say(ok ? 'PASS' : 'FAIL', name, more)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, results.map(r => `- ${r[1] ? '✅' : '❌'} ${r[0]} ${r[2]}`).join('\n') + '\n')
process.exit(results.every(r => r[1]) ? 0 : 1)
