// Walks through the first start of Luma on a Mac like a person and films the screen: download page, Downloads, the Mac's warning, Open Anyway, permissions, subtitles, history.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
mkdirSync('out', { recursive:true })
const wait = ms => new Promise(done => setTimeout(done, ms)), t0 = Date.now(), events = []
const run = (...a) => { try { return execFileSync(a[0], a.slice(1), { encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:120000 }).trim() } catch (e) { return 'ERROR ' + (e.stderr || e.message).trim().slice(0, 400) } }
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a), apple = text => run('osascript', '-e', text)
let shots = 0, film = null
const shot = name => { const file = `out/${String(++shots).padStart(2, '0')}-${name}.jpg`; run('screencapture', '-x', '-C', '-t', 'jpg', file); say('shot', file) }
const note = (kind, more = {}) => { if (film) events.push({ film:film.name, at:+((Date.now() - film.t) / 1000).toFixed(2), kind, ...more }) }
const rec = async name => { const file = `out/${name}.mov`, child = spawn('screencapture', ['-v', '-C', '-x', file], { stdio:['pipe','ignore','ignore'] }); film = { name, child, file, t:Date.now() }; await wait(1500) }
const cut = async () => { const f = film; await wait(700); note('end'); film = null; f.child.kill('SIGINT'); await Promise.race([new Promise(done => f.child.once('exit', done)), wait(25000)]); await wait(500); say('film', f.name, existsSync(f.file) ? Math.round(statSync(f.file).size / 1e5) / 10 + ' MB' : 'MISSING') }
// What a person reads on the screen, or in one part of it: [x, y, width, height]
const wide = () => size[0] === 1920
const read = area => { run('screencapture', '-x', '-t', 'png', '/tmp/now.png'); try { return JSON.parse(run('./look', '/tmp/now.png', ...(area && wide() ? area.map(x => String(Math.max(0, Math.round(x)))) : []))) } catch { return [] } }
// Small letters are sometimes misread ("AllOW", "© Privacy & Security"), so nearly the same is good enough.
const bare = t => t.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[01]/g, c => c === '0' ? 'o' : 'l').replace(/i/g, 'l')
const far = (a, b) => { const d = Array.from({ length:b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const q = d[j]; d[j] = Math.min(q + 1, d[j-1] + 1, p + (a[i-1] !== b[j-1])); p = q } } return d[b.length] }
const like = (name, text) => { const a = bare(name), b = bare(text); return far(a, b) <= Math.floor(a.length / 6) || a.length > 9 && (b.startsWith(a) || b.endsWith(a)) }
const find = (name, area, inside = () => true) => read(area).find(x => like(name, x[0]) && inside(x))
// At least four looks: an old Mac needs seconds for one of them.
const until = async (name, seconds = 20, area, inside) => { const end = Date.now() + seconds * 1000; for (let n = 0; n < 4 || Date.now() < end; n++) { const x = find(name, area, inside); if (x) return x; await wait(300) } say('NOT SEEN', name, '| there:', JSON.stringify(read(area).map(x => x[0])).slice(0, 700)); return null }
const numbers = text => { const t = apple(text); return t.startsWith('ERROR') ? null : t.match(/-?\d+/g)?.map(Number) }
// A question of the Mac: where is this button?
const askers = ['CoreServicesUIAgent', 'UserNotificationCenter', 'universalAccessAuthWarn', 'SecurityAgent']
const button = (name, who = askers) => { for (const p of who) { const at = numbers(`tell application "System Events" to if exists process "${p}" then tell process "${p}" to if exists window 1 then if exists button "${name}" of window 1 then get {position, size} of button "${name}" of window 1`); if (at?.length === 4) return [name, ...at] } return null }
const asked = async (name, seconds = 30, who) => { for (const end = Date.now() + seconds * 1000; Date.now() < end;) { const x = button(name, who); if (x) return x; await wait(400) } say('NOT ASKED', name, '|', askers.map(p => p + ': ' + apple(`tell application "System Events" to if exists process "${p}" then tell process "${p}" to get {role, name, description} of UI elements of windows`).slice(0, 300)).join(' | ')); return null }
const press = async (x, y, label, twice) => { run('cliclick', '-e', '40', `m:${x},${y}`); await wait(300); note('click', { x, y, label, twice }); run('cliclick', twice ? `dc:${x},${y}` : `c:${x},${y}`); say('pressed', label, x, y) }
const go = async (x, label, twice) => { if (!x) return false; await press(Math.round(x[1] + x[3] / 2), Math.round(x[2] + x[4] / 2), label, twice); return true }

const job = process.argv[2]
say(run('swiftc', '-O', 'look.swift', '-o', 'look') || 'eyes ready'); if (run('uname', '-m') === 'arm64') say('screens', run('./look', 'size'))
const screen = run('osascript', '-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); const f = $.NSScreen.mainScreen.frame; JSON.stringify([f.size.width, f.size.height, $.NSScreen.mainScreen.backingScaleFactor])'), size = screen.startsWith('[') ? JSON.parse(screen) : [1920, 1080, 1]
say('macOS', run('sw_vers', '-productVersion'), run('uname', '-m'), 'screen', String(size), 'gatekeeper', run('spctl', '--status'))
apple(`tell application "Finder" to set desktop picture to POSIX file "${resolve('wallpaper.png')}"`)
for (const key of ['reduceTransparency', 'reduceMotion']) run('defaults', 'write', 'com.apple.universalaccess', key, '-bool', 'false')
run('defaults', 'write', 'com.apple.finder', 'ShowRecentTags', '-bool', 'false'); run('defaults', 'write', 'com.apple.finder', 'FXPreferredViewStyle', 'icnv'); run('killall', 'Dock', 'Finder'); say('second user', run('sudo', 'sysadminctl', '-addUser', 'film', '-fullName', 'Film', '-password', 'luma-film-1', '-admin').slice(-200))
await wait(2500)
const down = homedir() + '/Downloads', files = () => existsSync(down) ? readdirSync(down).filter(x => !x.startsWith('.')) : []

const runs = () => run('ps', '-axo', 'command').split('\n').find(x => /MacOS\/Luma 3$/.test(x))
// While the Mac still asks, the program is already there, but without a window.
const lives = () => +apple('tell application "System Events" to if exists process "Luma 3" then return count of windows of process "Luma 3"') > 0 && runs(), there = '/Applications/Luma 3.app'
const start = async () => {
  // 1. The page
  run('open', '-a', 'Safari', 'https://nitzan-treg.github.io/luma/mac.html'); await until('Download Luma', 60, [600, 100, 720, 500]); await wait(1500); shot('page')
  await rec('1-page'); await wait(1200)
  await go(find('Download Luma', [600, 100, 720, 500]) ?? ['', 900, 380, 120, 24], 'Download Luma'); await wait(2500); shot('may-download')
  const allow = await until('Allow', 12, [700, 400, 520, 260]); note('question'); await wait(800); await go(allow ?? ['', 1117, 563, 40, 20], 'Allow'); await wait(5000); await cut(); shot('loading')
  for (let i = 0; i < 180; i++) { const f = files(); if (i % 10 === 0) say(f.join(', ')); if (f.includes('Luma 3.app') || f.includes('Luma-3-Mac.zip') && !f.some(x => x.endsWith('.download'))) break; if (i === 12 && !f.length) { shot('no-download'); await go(find('Allow', [700, 400, 520, 260]) ?? ['', 1117, 563, 40, 20], 'Allow once more') } await wait(2000) }
  await wait(6000); say('in Downloads:', files().join(', '), '|', run('xattr', '-l', down + '/' + (files().find(x => x.startsWith('Luma')) || '')).slice(0, 200))

  // 2. Downloads, and the warning
  await rec('2-downloads'); run('open', down); await wait(3000); shot('finder')
  const list = [655, 230, 765, 60]
  if (!files().includes('Luma 3.app')) { await go(await until('Luma-3-Mac', 10, list), 'ZIP', true); for (let i = 0; i < 60 && !files().includes('Luma 3.app'); i++) await wait(1000); await wait(2500) }
  const icon = await until('Luma 3', 10, list) ?? ['', 703, 244, 44, 20]; await go(icon, 'Luma 3', true)
  let done = await asked('Done', 150); if (!done) { shot('no-warning'); await go(icon, 'Luma 3 again', true); done = await asked('Done', 120) }
  note('warning'); await wait(3000); shot('warning'); await go(done, 'Done'); await wait(1500); await cut()

  // 3. Settings
  await rec('3-settings'); run('open', '-a', 'System Settings'); await wait(5000); shot('settings')
  const box = numbers('tell application "System Events" to tell process "System Settings" to get {position, size} of window 1')  ?? [602, 232, 715, 624]; say('settings at', String(box))
  const left = [box[0], box[1] + 40, 215, box[3] - 40], right = [box[0] + 215, box[1] + 40, box[2] - 215, box[3] - 40]
  let pane = find('Privacy & Security', left); if (!pane) { run('cliclick', '-e', '40', `m:${box[0] + 110},${box[1] + box[3] / 2 | 0}`); note('scroll'); for (let i = 0; i < 6 && !pane; i++) { run('./look', 'scroll', '-24', '12'); await wait(500); pane = find('Privacy & Security', left) } }
  await go(pane, 'Privacy & Security'); await wait(2500); run('cliclick', '-e', '40', `m:${box[0] + box[2] - 200},${box[1] + box[3] / 2 | 0}`); note('scroll')
  let any = null; for (let i = 0; i < 9 && !any; i++) { run('./look', 'scroll', '-40', '14'); await wait(500); any = find('Open Anyway', right, x => x[2] < box[1] + box[3] - 30) }
  shot('open-anyway'); if (!any) say('NOT SEEN Open Anyway |', JSON.stringify(read(right).map(x => x[0]))); await wait(1200); await go(any, 'Open Anyway')
  const sure = await asked('Open Anyway', 200); if (sure) { note('question'); await wait(2000); shot('sure'); await go(sure, 'Open Anyway again') }
  await wait(5000); shot('password'); note('password'); await wait(1500); await cut()
  // Not filmed: the name and password of the second user of this rented Mac
  say('password question:', apple('tell application "System Events" to tell process "SecurityAgent" to get {role, name, description, value} of UI elements of window 1'), '| front:', apple('tell application "System Events" to get name of every process whose frontmost is true'))
  await rec('4-first'); run('cliclick', 'kd:shift', 'kp:tab', 'ku:shift', 'w:300', 'kd:cmd', 't:a', 'ku:cmd', 'w:200', 't:film', 'w:300', 'kp:tab', 'w:300', 't:luma-film-1', 'w:500'); shot('typed'); note('typed'); const ok = find('OK', [box[0] + 100, box[1], 620, 520]); if (ok) await go(ok, 'OK'); else { say('NOT SEEN OK', JSON.stringify(read().map(x => x[0]))); run('cliclick', 'kp:return') }
  for (let i = 0; i < 180 && !lives(); i++) { if (i === 10 || i === 60) { shot('after-ok'); say('after OK:', runs(), JSON.stringify(read().map(x => x[0])).slice(0, 600)) } await wait(1000) }
  if (!lives()) { shot('not-opened'); say('NOT OPENED by the password. Opening it without the quarantine mark, to film the rest.'); run('cliclick', 'kp:esc'); run('xattr', '-dr', 'com.apple.quarantine', down + '/Luma 3.app'); run('open', down + '/Luma 3.app'); for (let i = 0; i < 60 && !lives(); i++) await wait(1000) }
  say('runs from', runs()); note('luma'); await wait(4000); shot('luma'); for (let i = 0; i < 150 && !(existsSync(there) && runs()?.startsWith('/Applications/')); i++) await wait(1000)
  await wait(9000); say('now from', runs(), '| in Applications', existsSync(there), '| in Downloads', files().join(', ')); shot('luma-later'); await cut()
}
// 4. Luma: Start, both questions, a lesson with subtitles over it, the history
const luma = async () => {
  say(run('curl', '-sSL', '-o', '/tmp/luma.zip', `https://github.com/nitzan-treg/luma/releases/download/${process.argv[3]}/Luma-3-Mac.zip`) || 'loaded', run('ditto', '-x', '-k', '/tmp/luma.zip', '/Applications'), existsSync(there))
  const place = () => { const at = numbers('tell application "System Events" to tell process "Luma 3" to get {position, size} of window 1'); return at?.length === 4 ? at : [702, 200, 516, 680] }
  const dock = () => { const at = numbers('tell application "System Events" to tell process "Dock" to get {position, size} of UI element "Luma 3" of list 1'); return at?.length === 4 ? ['', ...at] : null }
  run('open', '-a', 'Safari', resolve('lesson.html')); await wait(6000); apple(`tell application "System Events" to tell process "Safari" to set {position, size} of window 1 to {{${size[0] * .05 | 0}, 40}, {${size[0] * .9 | 0}, ${size[1] - 130}}}`); await wait(1500)
  run('open', there); for (let i = 0; i < 60 && !lives(); i++) await wait(1000); await wait(9000); shot('ready'); say('window', String(place()), 'dock', String(dock()))
  await rec('5-luma'); await wait(1500); await go(await until('Start translation', 15, place()), 'Start translation')
  for (let i = 0; i < 2; i++) { const yes = await asked('Allow', 45); if (!yes) break; note('question'); await wait(2500); shot('question'); await go(yes, 'Allow'); await wait(2500) }
  await until('Stop translation', 90, place()); note('listening'); await wait(1500); shot('listening')
  const at = place(); say('window', String(at)); note('window', { at }); await press(at[0] + 43, at[1] + 26, 'minimize'); await wait(1800); await press(size[0] * .5 | 0, size[1] * .3 | 0, 'the lesson'); await wait(700); shot('minimized')
  note('voice'); const voice = spawn('afplay', ['speech.wav']); for (let i = 1; i < 4; i++) { await wait(6000); shot('subtitles-' + i) } await new Promise(done => voice.exitCode === null ? voice.on('exit', done) : done()); note('silence'); await wait(5000); shot('subtitles-4')
  const icon = dock(); if (icon) await go(icon, 'Luma in the Dock'); else run('open', '-a', 'Luma 3'); await wait(2500); shot('back'); if (!find('Expand history', place())) { run('open', '-a', 'Luma 3'); await wait(1500) }
  await go(await until('Expand history', 10, place()), 'Expand history'); await wait(1500); note('history'); await wait(5500); shot('history'); await go(await until('Done', 10, place()), 'Done'); await wait(1800); await go(await until('Stop translation', 10, place()), 'Stop translation'); await wait(2000); shot('stopped'); await cut()
}
await (job === 'luma' ? luma : start)()
writeFileSync('out/events.json', JSON.stringify({ size, events }, null, 1));
for (const f of readdirSync('out')) if (f.endsWith('.mov')) { say(run('node_modules/ffmpeg-static/ffmpeg', '-v', 'error', '-y', '-i', 'out/' + f, '-vf', 'fps=30', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '30', 'out/' + f.replace('.mov', '.mp4')) || f + ' packed'); rmSync('out/' + f) }
say('end')
