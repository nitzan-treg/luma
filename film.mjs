// Walks through the first start of Luma on a Mac like a person: download page, Downloads, the Mac's warning, Open Anyway, permissions, subtitles. Films the screen.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
mkdirSync('out', { recursive:true })
const wait = ms => new Promise(done => setTimeout(done, ms)), t0 = Date.now(), log = []
const run = (...a) => { try { return execFileSync(a[0], a.slice(1), { encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:60000 }).trim() } catch (e) { return 'ERROR ' + (e.stderr || e.message).trim().slice(0, 500) } }
const say = (...a) => { console.log(((Date.now() - t0) / 1000).toFixed(1), ...a) }
const apple = text => run('osascript', '-e', text)
let shots = 0
const shot = name => { const file = `out/${String(++shots).padStart(2, '0')}-${name}.png`; run('screencapture', '-x', '-C', file); say('shot', file) }
const tree = process => apple(`tell application "System Events" to tell process "${process}" to get {role, name, description, position, size} of entire contents of window 1`).slice(0, 3000)

say(run('sw_vers', '-productVersion'), run('displayplacer', 'list').slice(0, 6000))
say('gatekeeper', run('spctl', '--status'), '| sip', run('csrutil', 'status'))
// Look like an ordinary Mac again
run('defaults', 'write', 'com.apple.universalaccess', 'reduceTransparency', '-bool', 'false'); run('defaults', 'write', 'com.apple.universalaccess', 'reduceMotion', '-bool', 'false')
say('pictures', run('ls', '/System/Library/Desktop Pictures').split('\n').slice(0, 60).join(' | '))
say('password', run('sudo', 'dscl', '.', '-passwd', '/Users/runner', 'luma'))
shot('desktop')
run('open', '-a', 'Safari', 'https://nitzan-treg.github.io/luma/'); await wait(12000); shot('page')
say('Safari', tree('Safari'))
const link = apple('tell application "System Events" to tell process "Safari" to get {position, size} of (first UI element of entire contents of window 1 whose description contains "Download Luma")'); say('link', link)
const n = link.match(/\d+/g)?.map(Number)
if (n?.length === 4) { run('cliclick', '-e', '60', `m:${n[0] + (n[2] >> 1)},${n[1] + (n[3] >> 1)}`, 'w:400', 'c:.'); }
await wait(3000); shot('after-download-click'); say('Safari 2', tree('Safari'))
apple('tell application "System Events" to tell process "Safari" to click (first button of entire contents of window 1 whose name is "Allow")'); await wait(2500); shot('downloading')
const down = homedir() + '/Downloads'
for (let i = 0; i < 60; i++) { await wait(3000); const f = existsSync(down) ? readdirSync(down) : []; if (i % 5 === 0) say(f.join(', ')); if (f.some(x => x === 'Luma 3.app') || f.some(x => x === 'Luma-3-Mac.zip') && !f.some(x => x.endsWith('.download'))) break }
await wait(6000); say('in Downloads', readdirSync(down).join(', ')); shot('downloaded')
say('mark', run('xattr', '-l', existsSync(down + '/Luma 3.app') ? down + '/Luma 3.app' : down + '/Luma-3-Mac.zip'))
run('open', down); await wait(3000); shot('finder')
if (!existsSync(down + '/Luma 3.app')) { run('open', down + '/Luma-3-Mac.zip'); await wait(25000); shot('unpacked') }
run('open', down + '/Luma 3.app'); for (const s of [4, 6, 10, 15]) { await wait(s * 1000); shot('warning-' + s) }
for (const p of ['CoreServicesUIAgent', 'UserNotificationCenter']) say(p, tree(p))
apple('tell application "System Events" to tell process "CoreServicesUIAgent" to click button "Done" of window 1'); await wait(1500)
run('open', 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension'); await wait(6000); shot('privacy'); say('Settings', tree('System Settings'))
run('cliclick', 'm:700,500'); for (let i = 0; i < 12; i++) { run('cliclick', 'kp:page-down'); await wait(200) }
await wait(1000); shot('privacy-down')
const any = apple('tell application "System Events" to tell process "System Settings" to get {position, size} of (first button of entire contents of window 1 whose name contains "Open Anyway" or description contains "Open Anyway")'); say('Open Anyway', any)
const m = any.match(/\d+/g)?.map(Number)
if (m?.length === 4) run('cliclick', '-e', '60', `m:${m[0] + (m[2] >> 1)},${m[1] + (m[3] >> 1)}`, 'w:300', 'c:.')
else apple('tell application "System Events" to tell process "System Settings" to click (first button of entire contents of window 1 whose name contains "Open Anyway")')
await wait(4000); shot('open-anyway-1'); for (const p of ['CoreServicesUIAgent', 'SecurityAgent', 'System Settings']) say(p, tree(p).slice(0, 900))
apple('tell application "System Events" to tell process "CoreServicesUIAgent" to click (first button of window 1 whose name contains "Open Anyway")'); await wait(4000); shot('open-anyway-2'); for (const p of ['CoreServicesUIAgent', 'SecurityAgent', 'LocalAuthenticationRemoteService', 'coreautha']) say(p, tree(p).slice(0, 900))
run('cliclick', 't:luma', 'w:300'); await wait(800); shot('password'); run('cliclick', 'kp:return'); await wait(5000); shot('after-password')
await wait(15000); shot('luma-1'); await wait(15000); shot('luma-2')
say(run('pgrep', '-fl', 'Luma 3$')); say('applications', existsSync('/Applications/Luma 3.app')); say(run('ps', 'aux').split('\n').filter(x => /Luma/.test(x)).join('\n').slice(0, 1500))
writeFileSync('out/done.txt', 'yes')
