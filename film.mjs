// Walks through the first start of Luma on a Mac like a person and films the screen: download page, Downloads, the Mac's warning, Open Anyway, permissions, subtitles, history.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
mkdirSync('out', { recursive:true })
const wait = ms => new Promise(done => setTimeout(done, ms)), t0 = Date.now(), events = []
const run = (...a) => { try { return execFileSync(a[0], a.slice(1), { encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:90000 }).trim() } catch (e) { return 'ERROR ' + (e.stderr || e.message).trim().slice(0, 400) } }
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a), apple = text => run('osascript', '-e', text)
let shots = 0, film = null
const shot = name => { const file = `out/${String(++shots).padStart(2, '0')}-${name}.png`; run('screencapture', '-x', '-C', file); say('shot', file) }
const note = (kind, more = {}) => { if (film) events.push({ film:film.name, at:(Date.now() - film.t) / 1000, kind, ...more }) }
const rec = async name => { const file = `out/${name}.mov`, child = spawn('screencapture', ['-v', '-C', '-x', file], { stdio:['pipe','inherit','inherit'] }); film = { name, child, file, t:Date.now() }; await wait(1500) }
const cut = async () => { const f = film; await wait(700); note('end'); film = null; f.child.kill('SIGINT'); await Promise.race([new Promise(done => f.child.once('exit', done)), wait(20000)]); await wait(500); say('film', f.name, existsSync(f.file) ? Math.round(statSync(f.file).size / 1e6 * 10) / 10 + ' MB' : 'MISSING') }
// Everything a person could see or press in the windows of one program
const see = process => { const text = run('osascript', '-l', 'JavaScript', '-e', `const p=Application('System Events').processes.byName(${JSON.stringify(process)}),out=[];for(const w of p.windows()){let all=[];try{all=w.entireContents()}catch(e){}for(const e of [w,...all]){try{const r=e.role();if(!/Button|StaticText|Link|Image|Sheet|TextField|TextArea|MenuItem|Heading/.test(r))continue;let v='';try{v=String(e.value()??'')}catch(x){}out.push([r.slice(2),[e.name(),e.description(),v].filter(Boolean).join(' / ').slice(0,90),...e.position(),...e.size()])}catch(x){}}}JSON.stringify(out)`); try { return JSON.parse(text) } catch { say('cannot see', process, text.slice(0, 200)); return [] } }
const find = (process, role, name) => see(process).find(x => role.test(x[0]) && name.test(x[1]))
const until = async (process, role, name, seconds = 20) => { for (const end = Date.now() + seconds * 1000; Date.now() < end;) { const x = find(process, role, name); if (x) return x; await wait(500) } say('NOT FOUND', process, String(name)); return null }
const mid = x => [Math.round(x[2] + x[4] / 2), Math.round(x[3] + x[5] / 2)]
const press = async (x, y, label, twice) => { run('cliclick', '-e', '45', `m:${x},${y}`); await wait(350); note('click', { x, y, label, twice }); run('cliclick', twice ? `dc:${x},${y}` : `c:${x},${y}`); say('pressed', label, x, y) }
const go = async (item, label, twice) => { if (!item) return false; await press(...mid(item), label, twice); return true }

say('macOS', run('sw_vers', '-productVersion'), run('uname', '-m'), 'gatekeeper', run('spctl', '--status'))
apple(`tell application "Finder" to set desktop picture to POSIX file "${resolve('wallpaper.png')}"`)
for (const key of ['reduceTransparency', 'reduceMotion']) run('defaults', 'write', 'com.apple.universalaccess', key, '-bool', 'false')
run('killall', 'Dock'); say('second user', run('sudo', 'sysadminctl', '-addUser', 'film', '-fullName', 'Film', '-password', 'luma-film-1', '-admin').slice(-200))
await wait(2500)
const down = homedir() + '/Downloads', files = () => existsSync(down) ? readdirSync(down).filter(x => !x.startsWith('.')) : []

// 1. The page
run('open', '-a', 'Safari', 'https://nitzan-treg.github.io/luma/mac.html'); await wait(25000)
await rec('1-page'); await wait(1500)
await press(960, 398, 'Download Luma'); await wait(2500); shot('after-click')
const allow = await until('Safari', /Button/, /^Allow/, 8); if (allow) { note('question'); await wait(800); await go(allow, 'Allow'); await wait(4000) }
await cut(); shot('loading'); if (!allow) say('Safari shows', JSON.stringify(see('Safari')).slice(0, 2500))
for (let i = 0; i < 90; i++) { const f = files(); if (i % 6 === 0) say(f.join(', ')); if (f.includes('Luma 3.app') || f.includes('Luma-3-Mac.zip') && !f.some(x => x.endsWith('.download'))) break; await wait(3000) }
await wait(8000); say('in Downloads:', files().join(', ')); shot('downloaded')
say('mark', run('xattr', '-l', down + '/' + (files().find(x => x.startsWith('Luma')) || '')).slice(0, 300))

// 2. Downloads
await rec('2-downloads'); run('open', down); await wait(2500); shot('finder')
let item = await until('Finder', /TextField|Image|StaticText/, /^Luma[ -]3/, 10); say('in Finder', JSON.stringify(item))
if (!files().includes('Luma 3.app')) { await go(item, 'ZIP', true); for (let i = 0; i < 40 && !files().includes('Luma 3.app'); i++) await wait(1500); await wait(3000); item = await until('Finder', /TextField|Image|StaticText/, /^Luma 3/, 10) }
await go(item, 'Luma 3', true); await wait(4000); shot('opened')
// 3. The warning
let done = null; for (const p of ['CoreServicesUIAgent', 'UserNotificationCenter']) { done = done ?? await until(p, /Button/, /^(Done|OK)/, 25); if (done) { say(p, JSON.stringify(see(p)).slice(0, 900)); break } }
await wait(1500); shot('warning'); note('warning'); await wait(1500); await go(done, 'Done'); await wait(1500); await cut()

// 4. Settings
await rec('3-settings'); run('open', '-a', 'System Settings'); await wait(4000); shot('settings')
await go(await until('System Settings', /StaticText/, /^Privacy (&|and) Security/, 15), 'Privacy & Security'); await wait(2500); shot('privacy')
const panel = see('System Settings'); say('panel', JSON.stringify(panel).slice(0, 1500))
const win = apple('tell application "System Events" to tell process "System Settings" to get {position, size} of window 1').match(/\d+/g)?.map(Number) ?? [600, 200, 720, 600]
run('cliclick', '-e', '45', `m:${win[0] + win[2] - 180},${win[1] + win[3] - 160}`); note('scroll')
for (let i = 0; i < 24; i++) { apple('tell application "System Events" to key code 121'); await wait(120) } // page down
let anyway = await until('System Settings', /Button/, /Open Anyway/, 6)
if (!anyway || anyway[3] > win[1] + win[3] - 30 || anyway[3] < win[1]) { run('swift', '-e', 'import CoreGraphics; import Foundation; for _ in 0..<40 { CGEvent(scrollWheelEvent2Source:nil, units:.pixel, wheelCount:1, wheel1:-90, wheel2:0, wheel3:0)!.post(tap:.cghidEventTap); usleep(25000) }'); await wait(1200); anyway = find('System Settings', /Button/, /Open Anyway/) }
shot('open-anyway'); say('Open Anyway', JSON.stringify(anyway)); await wait(1200); await go(anyway, 'Open Anyway'); await wait(3500); shot('sure')
for (const p of ['CoreServicesUIAgent', 'UserNotificationCenter']) { const b = find(p, /Button/, /Open Anyway/); if (b) { say(p, JSON.stringify(see(p)).slice(0, 900)); note('question'); await wait(1200); await go(b, 'Open Anyway again'); break } }
await wait(3500); shot('password'); note('password'); await wait(1500); await cut()
for (const p of ['SecurityAgent', 'coreautha', 'LocalAuthenticationRemoteService', 'CoreServicesUIAgent', 'System Settings']) say(p, JSON.stringify(see(p)).slice(0, 700))
// Not filmed: the name and password of a second user of this rented Mac
run('cliclick', 'kd:cmd', 't:a', 'ku:cmd', 'w:200', 't:film', 'w:200', 'kp:tab', 'w:200', 't:luma-film-1', 'w:300'); shot('typed'); run('cliclick', 'kp:return')
for (let i = 0; i < 40 && run('pgrep', '-f', 'MacOS/Luma 3').startsWith('ERROR'); i++) await wait(1000)
await wait(8000); shot('luma'); say('runs from', run('ps', '-axo', 'command').split('\n').filter(x => /MacOS\/Luma 3$/.test(x)).join(' | ')); say('in Applications', existsSync('/Applications/Luma 3.app'), '| in Downloads', files().join(', '))
await wait(10000); shot('luma-later')
writeFileSync('out/events.json', JSON.stringify(events, null, 1)); say('end')
