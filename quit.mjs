// Opens and closes Ktuviti again and again on a real Mac, and reads the Mac's own crash reports. node quit.mjs MINUTES v3.3.4=old.zip v3.4.0=new.zip
// FIRST=1: every round is a first start, from Downloads, with the move to Applications, closed soon after and opened again.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
const [minutes, ...given] = process.argv.slice(2), wait = ms => new Promise(done => setTimeout(done, ms)), app = '/Applications/Ktuviti.app', reports = homedir() + '/Library/Logs/DiagnosticReports'
const run = (...a) => { try { return execFileSync(a[0], a.slice(1), { encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:120000 }).trim() } catch (e) { return 'ERROR ' + (e.stderr || e.message).trim() } }
run('defaults', 'write', 'com.apple.CrashReporter', 'DialogType', 'none') // reports, but no windows
const lives = () => !run('pgrep', '-x', 'Ktuviti').startsWith('ERROR'), list = () => existsSync(reports) ? readdirSync(reports).filter(f => /^Ktuviti/.test(f)) : []
const known = new Set(list()), result = {}
function tell(name) {
  const [head, ...rest] = readFileSync(reports + '/' + name, 'utf8').split('\n'), r = JSON.parse(rest.join('\n')), t = r.threads[r.faultingThread]
  console.log('   report', name, JSON.parse(head).app_version, JSON.stringify(r.exception), JSON.stringify(r.termination ?? {}), 'thread', r.faultingThread, t?.name || t?.queue || '', 'lived', r.procLaunch, 'to', r.captureTime)
  if (r.asi) console.log('   says', JSON.stringify(r.asi).slice(0, 600))
  for (const f of (t?.frames ?? []).slice(0, 26)) console.log('      ', r.usedImages[f.imageIndex]?.name, f.symbol ? f.symbol.slice(0, 150) + ' + ' + f.symbolLocation : '0x' + f.imageOffset.toString(16))
}
for (const x of given) {
  const [tag, zip] = x.split('='); result[tag] = { closed:0, crashed:0, stuck:0 }
  rmSync(app, { recursive:true, force:true }); run('ditto', '-x', '-k', zip, '/Applications'); console.log(tag, run('defaults', 'read', app + '/Contents/Info', 'CFBundleShortVersionString'))
  const end = Date.now() + minutes * 60000, look = when => { const fresh = list().filter(f => !known.has(f)); for (const f of fresh) { known.add(f); result[tag].crashed++; console.log(tag, 'CRASH', when, '|', JSON.parse(readFileSync(reports + '/' + f, 'utf8').split('\n').slice(1).join('\n')).procPath); try { tell(f) } catch (e) { console.log('   unreadable', e.message) } } }
  if (process.env.FIRST) {
    const down = homedir() + '/Downloads/first', data = homedir() + '/Library/Application Support/Ktuviti', moved = () => existsSync(app) && run('pgrep', '-fl', 'MacOS/Ktuviti$').includes('/Applications/')
    for (let n = 0; Date.now() < end; n++) {
      for (const old of [app, data, down]) rmSync(old, { recursive:true, force:true })
      mkdirSync(down, { recursive:true }); run('ditto', '-x', '-k', zip, down); const after = [5000, 1500, 0, 3000][n % 4]
      // As Safari marks a download that the person has allowed. The Mac then starts it from a hidden copy.
      if (process.env.FIRST === '2') run('xattr', '-w', 'com.apple.quarantine', '00c1;' + Math.floor(Date.now() / 1000).toString(16) + ';Safari;11111111-2222-3333-4444-555555555555', down + '/Ktuviti.app')
      const answer = run('open', down + '/Ktuviti.app'); if (!n) { await wait(1500); console.log('   opened:', answer, '| runs as', run('pgrep', '-fl', 'MacOS/Ktuviti$')) }
      let i = 0; for (; i < 120 && !moved(); i++) await wait(250)
      if (i === 120) { result[tag].stuck++; if (result[tag].stuck < 3) console.log('   did not arrive in Applications:', run('pgrep', '-fl', 'Ktuviti').slice(0, 300)) }
      await wait(after); run('pkill', '-TERM', '-x', 'Ktuviti'); await wait(4000); look('at the first start, closed ' + after + ' ms after the move')
      run('open', '-a', app, '--args', '--remote-debugging-port=9333'); await wait(6000); run('osascript', '-e', 'tell application "Ktuviti" to quit'); for (let k = 0; k < 40 && lives(); k++) await wait(250)
      await wait(2500); look('at the second start or when it was closed'); result[tag].closed++
      const diary = data + '/luma-log.txt'; if (existsSync(diary)) result[tag].opened = (result[tag].opened || 0) + readFileSync(diary, 'utf8').split('\n').filter(l => / {2}opened/.test(l)).length
      result[tag].arrived = (result[tag].arrived || 0) + (existsSync(app) ? 1 : 0)
    }
    await wait(4000); look('late'); console.log(tag, JSON.stringify(result[tag])); continue
  }
  for (let n = 0; Date.now() < end; n++) {
    const after = [1200, 2500, 5000, 800, 3500, 8000][n % 6], how = n % 2 ? 'quit' : 'TERM'
    run('open', '-a', app); for (let i = 0; i < 40 && !lives(); i++) await wait(100)
    await wait(after); if (how === 'TERM') run('pkill', '-TERM', '-x', 'Ktuviti'); else run('osascript', '-e', 'tell application "Ktuviti" to quit')
    let i = 0; for (; i < 60 && lives(); i++) await wait(250)
    if (i === 60) { result[tag].stuck++; run('pkill', '-KILL', '-f', app); await wait(1000) }
    await wait(1200); result[tag].closed++
    const fresh = list().filter(f => !known.has(f)); for (const f of fresh) { known.add(f); result[tag].crashed++; console.log(tag, 'CRASH closing by', how, after, 'ms after opening'); try { tell(f) } catch (e) { console.log('   unreadable', e.message) } }
  }
  console.log(tag, JSON.stringify(result[tag])); const diary = homedir() + '/Library/Application Support/Ktuviti/luma-log.txt'
  if (existsSync(diary)) console.log(readFileSync(diary, 'utf8').split('\n').filter(l => !/ {2}opened/.test(l)).slice(-12).join('\n'))
}
console.log('RESULT', JSON.stringify(result))
