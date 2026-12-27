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
// What a person reads on the screen
const read = () => { run('screencapture', '-x', '-t', 'png', '/tmp/now.png'); try { return JSON.parse(run('./look', '/tmp/now.png')) } catch { return [] } }
const find = (name, inside = () => true, last = false) => { const all = read().filter(x => name.test(x[0].trim()) && inside(x)); return last ? all.at(-1) : all[0] }
const until = async (name, seconds = 20, inside, last) => { for (const end = Date.now() + seconds * 1000; Date.now() < end;) { const x = find(name, inside, last); if (x) return x; await wait(400) } say('NOT SEEN', String(name), '| on the screen:', JSON.stringify(read().map(x => x[0])).slice(0, 700)); return null }
const press = async (x, y, label, twice) => { run('cliclick', '-e', '40', `m:${x},${y}`); await wait(300); note('click', { x, y, label, twice }); run('cliclick', twice ? `dc:${x},${y}` : `c:${x},${y}`); say('pressed', label, x, y) }
const go = async (x, label, twice) => { if (!x) return false; await press(Math.round(x[1] + x[3] / 2), Math.round(x[2] + x[4] / 2), label, twice); return true }

say('macOS', run('sw_vers', '-productVersion'), run('uname', '-m'), 'gatekeeper', run('spctl', '--status')); say(run('swiftc', '-O', 'look.swift', '-o', 'look') || 'eyes ready')
apple(`tell application "Finder" to set desktop picture to POSIX file "${resolve('wallpaper.png')}"`)
for (const key of ['reduceTransparency', 'reduceMotion']) run('defaults', 'write', 'com.apple.universalaccess', key, '-bool', 'false')
run('defaults', 'write', 'com.apple.finder', 'ShowRecentTags', '-bool', 'false'); run('defaults', 'write', 'com.apple.finder', 'FXPreferredViewStyle', 'icnv'); run('killall', 'Dock', 'Finder'); say('second user', run('sudo', 'sysadminctl', '-addUser', 'film', '-fullName', 'Film', '-password', 'luma-film-1', '-admin').slice(-200))
await wait(2500)
const down = homedir() + '/Downloads', files = () => existsSync(down) ? readdirSync(down).filter(x => !x.startsWith('.')) : []

// 1. The page
run('open', '-a', 'Safari', 'https://nitzan-treg.github.io/luma/mac.html'); await until(/^Download Luma/, 60); await wait(1500)
await rec('1-page'); await wait(1200)
await go(await until(/^Download Luma/), 'Download Luma'); const allow = await until(/^Allow$/, 12); if (allow) { note('question'); await wait(1000); await go(allow, 'Allow'); await wait(4000) }
await cut(); shot('loading')
for (let i = 0; i < 150; i++) { const f = files(); if (i % 10 === 0) say(f.join(', ')); if (f.includes('Luma 3.app') || f.includes('Luma-3-Mac.zip') && !f.some(x => x.endsWith('.download'))) break; await wait(2000) }
await wait(6000); say('in Downloads:', files().join(', '), '|', run('xattr', '-l', down + '/' + (files().find(x => x.startsWith('Luma')) || '')).slice(0, 200))

// 2. Downloads, and the warning
await rec('2-downloads'); run('open', down); await wait(2000); shot('finder')
if (!files().includes('Luma 3.app')) { await go(await until(/^Luma-3-Mac/), 'ZIP', true); for (let i = 0; i < 60 && !files().includes('Luma 3.app'); i++) await wait(1000); await wait(2500) }
const icon = await until(/^Luma 3$/, 15); if (icon) await press(Math.round(icon[1] + icon[3] / 2), Math.round(icon[2] + icon[4] / 2 - (icon[2] > 200 ? 0 : 0)), 'Luma 3', true)
const done = await until(/^Done$/, 60); note('warning'); await wait(2500); shot('warning'); await go(done, 'Done'); await wait(1200); await cut()

// 3. Settings
await rec('3-settings'); run('open', '-a', 'System Settings'); await until(/^(Wi.Fi|General)$/, 20); await wait(800); shot('settings')
let box = apple('tell application "System Events" to tell process "System Settings" to get {position, size} of window 1').match(/\d+/g)?.map(Number) ?? [600, 200, 720, 600]
let pane = find(/^Privacy (&|and) Security$/, x => x[1] < box[0] + 220); if (!pane) { run('cliclick', '-e', '40', `m:${box[0] + 110},${box[1] + box[3] / 2 | 0}`); note('scroll'); for (let i = 0; i < 6 && !pane; i++) { run('./look', 'scroll', '-24', '12'); await wait(500); pane = find(/^Privacy (&|and) Security$/, x => x[1] < box[0] + 220) } }
await go(pane, 'Privacy & Security'); await wait(1800); run('cliclick', '-e', '40', `m:${box[0] + box[2] - 200},${box[1] + box[3] / 2 | 0}`); note('scroll')
let any = null; for (let i = 0; i < 14 && !any; i++) { run('./look', 'scroll', '-40', '14'); await wait(450); any = find(/^Open Anyway/, x => x[2] < box[1] + box[3] - 40) }
shot('open-anyway'); await wait(1500); await go(any, 'Open Anyway'); await wait(2500); shot('sure')
const sure = await until(/^Open Anyway$/, 8, x => !any || Math.abs(x[2] - any[2]) > 12 || Math.abs(x[1] - any[1]) > 30); if (sure) { note('question'); await wait(1500); await go(sure, 'Open Anyway again') }
await wait(3000); shot('password'); note('password'); say('asks', JSON.stringify(read().map(x => x[0])).slice(0, 900)); await wait(1500); await cut()
// Not filmed: the name and password of the second user of this rented Mac
const user = find(/^(User ?name|Runner|runner)/i); say('name field', JSON.stringify(user)); run('cliclick', 'kd:shift', 'kp:tab', 'ku:shift', 'w:200', 'kd:cmd', 't:a', 'ku:cmd', 'w:200', 't:film', 'w:300', 'kp:tab', 'w:300', 't:luma-film-1', 'w:400'); shot('typed'); run('cliclick', 'kp:return')
const lives = () => run('ps', '-axo', 'command').split('\n').find(x => /MacOS\/Luma 3$/.test(x))
for (let i = 0; i < 60 && !lives(); i++) await wait(1000)
say('runs from', lives()); await wait(4000); shot('luma'); for (let i = 0; i < 30 && !existsSync('/Applications/Luma 3.app'); i++) await wait(1000)
await wait(6000); say('now from', lives(), '| in Applications', existsSync('/Applications/Luma 3.app'), '| in Downloads', files().join(', ')); shot('luma-later')
writeFileSync('out/events.json', JSON.stringify(events, null, 1)); if (process.env.TRIAL) for (const f of readdirSync('out')) if (f.endsWith('.mov')) rmSync('out/' + f)
say('end')
