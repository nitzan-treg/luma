// Ktuviti on an Android phone made of software (GitHub, android.yml). node android.mjs APK ANDROID_VERSION [MINUTES]
// Real touches through adb. The recording takes the place of the microphone inside the page, everything else is the finished app.
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const [file, api = '?', minutes = '3'] = process.argv.slice(2), PKG = 'app.ktuviti', wait = ms => new Promise(done => setTimeout(done, ms)), say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const adb = (...a) => execFileSync('adb', a, { maxBuffer:1e8, encoding:'utf8', timeout:600000 }), sh = line => adb('shell', line), results = []
const check = (ok, what) => { results.push([!!ok, what]); say(ok ? 'PASS' : 'FAIL', what); return ok }
mkdirSync('shots', { recursive:true })
const shot = name => { try { writeFileSync(`shots/${api}-${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer:1e8 })) } catch (e) { say('no picture', e.message.slice(0, 100)) } }
// Google wants to see how the person starts and stops the listening: two films of the screen (api 36 only, the pictures of the other phone are enough)
const film = (name, seconds) => { if (api !== '36') return { end:async () => {} }; const run = spawn('adb', ['shell', 'screenrecord', '--time-limit', String(seconds), '--bit-rate', '6000000', `/sdcard/${name}.mp4`], { stdio:'ignore' }), over = new Promise(done => run.on('exit', done)); return { end:async () => { try { sh('pkill -INT screenrecord') } catch {} await Promise.race([over, wait(8000)]); await wait(1500); try { adb('pull', `/sdcard/${name}.mp4`, `shots/${name}.mp4`) } catch (e) { say('no film', e.message.slice(0, 120)) } } } }
/* What stands on the phone's own screens: questions, the notice */
// Android's own tool for looking at the screen now and then falls over by itself. That says nothing about the app, so it gets four tries.
const dump = () => { for (let n = 0; ; n++) try { return sh('uiautomator dump /sdcard/ui.xml > /dev/null') } catch (error) { if (n > 2) throw error; sh('sleep 2') } }
const seen = () => { try { dump(); return [...sh('cat /sdcard/ui.xml').matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].map(([, text, about, a, b, c, d]) => ({ text:text || about, x:(+a + +c) / 2, y:(+b + +d) / 2 })) } catch { return [] } }
const press = async (words, tries = 12) => { for (let i = 0; i < tries; i++) { const all = seen(), it = all.find(x => words.test(x.text)); if (it) { sh(`input tap ${Math.round(it.x)} ${Math.round(it.y)}`); await wait(900); return it.text } await wait(1000) } say('not found:', String(words), '| on the screen:', seen().map(x => x.text).filter(Boolean).slice(0, 12).join(' · ')) }
/* The page inside the app, through the door that only the test build has */
let socket, count = 0, asked = new Map(), wrong = []
async function attach() {
  for (let i = 0; i < 60; i++) {
    try {
      const pid = sh(`pidof ${PKG}`).trim().split(' ')[0]; if (!pid) throw 0
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
      const page = (await (await fetch('http://127.0.0.1:9333/json', { signal:AbortSignal.timeout(4000) })).json()).find(x => x.type === 'page'); if (!page) throw 0
      socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; setTimeout(fail, 5000) })
      socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { asked.get(m.id)?.(m); asked.delete(m.id) } else if (m.method === 'Runtime.exceptionThrown') wrong.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) ?? m.params.exceptionDetails.text) }
      await send('Runtime.enable'); return
    } catch { await wait(1000) }
  }
  throw Error('the page does not answer')
}
const send = (method, params = {}) => new Promise((done, fail) => { const id = ++count; asked.set(id, done); socket.send(JSON.stringify({ id, method, params })); setTimeout(() => asked.delete(id) && fail(Error(method + ' without an answer')), 60000) })
const js = async code => { const { result } = await send('Runtime.evaluate', { expression:`(async () => { ${code} })()`, awaitPromise:true, returnByValue:true, userGesture:true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text); return result.result.value }
// A real finger on the middle of something in the page
const places = new Map() // where the page begins on the screen, upright and on its side
const tap = async css => {
  const r = await js(`const e = document.querySelector(${JSON.stringify(css)}), r = e.getBoundingClientRect(); return { x:r.x + r.width / 2, y:r.y + r.height / 2, dpr:devicePixelRatio, top:screen.height - innerHeight }`)
  const way = await js('return innerWidth > innerHeight'); if (!places.has(way)) { dump(); const m = sh('cat /sdcard/ui.xml').match(/class="android\.webkit\.WebView"[^>]*?bounds="\[(\d+),(\d+)\]/); if (m) places.set(way, [+m[1], +m[2]]) }
  const [left, top] = places.get(way) ?? [0, 0]
  sh(`input tap ${Math.round(r.x * r.dpr + left)} ${Math.round(r.y * r.dpr + top)}`); await wait(700)
}
const microphone = name => js(`
  const raw = atob(${JSON.stringify(readFileSync(name + '.wav').toString('base64'))}), bytes = Uint8Array.from(raw, c => c.charCodeAt(0)), media = navigator.mediaDevices
  globalThis.real ??= media.getUserMedia.bind(media)
  media.getUserMedia = async want => {
    const own = await real(want); own.getTracks().forEach(t => t.stop()) // the question to the person stays the real one
    const sound = new AudioContext(), to = sound.createMediaStreamDestination(), data = await sound.decodeAudioData(bytes.buffer.slice(0))
    globalThis.play = (again = 1) => { let at = sound.currentTime + .1; globalThis.began = Date.now() + 100; globalThis.long = data.duration + 2; for (let i = 0; i < again; i++) { const node = sound.createBufferSource(); node.buffer = data; node.connect(to); node.start(at); at += data.duration + 2 } }
    return to.stream
  }
  if (!globalThis.watching) { globalThis.watching = true; globalThis.rows = []; new MutationObserver(() => { const last = [...document.querySelectorAll('#lines .said')].at(-1); if (last) rows.push([Date.now(), [...last.querySelectorAll('p')].map(p => p.textContent)]) }).observe(document.getElementById('lines'), { childList:true, subtree:true, characterData:true }) }
  return true`)
const memory = () => { const out = {}; for (const line of sh('dumpsys meminfo').split('\n')) { const m = line.match(/^\s*([\d,]+)K: (\S*(?:ktuviti|webview\S*sandboxed)\S*)/i); if (m && !(m[2] in out)) out[m[2].replace(/com\.google\.android\.webview:?/, 'web:').slice(0, 60)] = Math.round(+m[1].replaceAll(',', '') / 1024) } return out }
const lines = () => js(`return [...document.querySelectorAll('#lines .said')].map(row => [...row.querySelectorAll('p')].map(p => p.textContent))`)
const start = () => js(`return document.querySelector('#start span').textContent`)
const until = async (test, seconds) => { for (let i = 0; i < seconds * 2; i++) { if (await test()) return true; await wait(500) } return false }
const flat = x => x.toLowerCase().replace(/[^א-תa-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean), share = (truth, got) => { const have = flat(got); const want = flat(truth); return want.filter(w => have.includes(w)).length / want.length }
const truth = name => JSON.parse(readFileSync(name + '.json', 'utf8'))

let failed = null
try {
  say('phone:', sh('getprop ro.product.model').trim(), '| Android', sh('getprop ro.build.version.release').trim(), '| web view', sh('dumpsys package com.google.android.webview | grep versionName | head -1').trim(), '| memory', sh('head -1 /proc/meminfo').trim(), '| processors', sh('nproc').trim())
  const begin = Date.now(); if (file.endsWith('.aab')) {
    // As the Play Store does it: out of the bundle come several files that fit this phone, and they are installed together
    const java = (...a) => execFileSync('java', ['-jar', 'bundletool.jar', ...a], { stdio:'inherit', timeout:900000 })
    execFileSync('keytool', ['-genkeypair', '-keystore', 'try.p12', '-storetype', 'PKCS12', '-storepass', 'only-for-this-phone', '-alias', 'try', '-dname', 'CN=Test', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '30']) // in the store Google signs
    java('build-apks', '--ks=try.p12', '--ks-key-alias=try', '--ks-pass=pass:only-for-this-phone', '--bundle=' + file, '--output=phone.apks', '--connected-device'); java('install-apks', '--apks=phone.apks')
    say('files on the phone:', sh('pm path ' + PKG).trim().split('\n').map(x => x.split('/').pop()).join(', '))
  } else adb('install', '-r', file); say('installed in', Math.round((Date.now() - begin) / 1000), 's')
  sh('settings put global window_animation_scale 0.5'); sh('svc power stayon false'); sh('settings put system screen_off_timeout 1800000'); sh('logcat -c')
  // A phone made of software is busy right after it starts: its own programs hang, and Google's services start again and take every open app with them. Wait until it is calm.
  sh('settings put global hide_error_dialogs 1'); { let last = '', since = Date.now(); const from = since; while (Date.now() - since < 45000 && Date.now() - from < 240000) { const now = sh('pidof com.google.android.gms.persistent com.google.android.gms com.google.android.apps.nexuslauncher; true').trim(); if (now !== last) { last = now; since = Date.now() } await wait(3000) } say('the phone is calm after', Math.round((Date.now() - from) / 1000), 's') } sh('logcat -c')
  sh(`am start -n ${PKG}/.MainActivity`); await attach(); await wait(3500); shot('1-first')
  const look = await js(`return { hello:!document.querySelector('#hello').hidden, title:document.querySelector('#helloTitle').textContent, handset:document.body.classList.contains('handset'), isolated:crossOriginIsolated, cores:navigator.hardwareConcurrency, wide:innerWidth, high:innerHeight, dpr:devicePixelRatio, ua:navigator.userAgent }`); say(JSON.stringify(look))
  check(look.hello && look.handset, 'the first page is there, and it knows that this is a phone'); await tap('#hello .go'); check(await js(`return document.querySelector('#hello').hidden`), 'a finger closes the first page'); await wait(600); shot('2-start')
  check(await js(`return document.documentElement.scrollWidth <= innerWidth && document.querySelector('#start').getBoundingClientRect().bottom <= innerHeight`), 'everything fits on the screen')

  await microphone('speech'); const first = film('film-start', 100); let t = Date.now(); await tap('#start'); await wait(1200); shot('3-question')
  const answer = await press(/while using the app|only this time/i); check(answer, 'Android asks about the microphone: ' + answer)
  const listens = await until(async () => await start() === 'Stop', 120); say('listening after', Math.round((Date.now() - t) / 100) / 10, 's'); check(listens, 'it listens after ' + Math.round((Date.now() - t) / 1000) + ' s')
  await wait(2500); const more = seen().find(x => /allow ktuviti to send|notifications/i.test(x.text)); check(more || +api < 33, 'Android asks about the notice'); if (more) { shot('4-notice-question'); say('question about notices:', await press(/^allow$/i, 4)) }
  await attach().catch(() => {}); t = Date.now()
  await js('play(1); return 1'); await wait(9000); shot('5-listening'); const he = truth('speech'); await wait((he.at(-1).end + 6) * 1000 - 9000)
  let got = await lines(); for (const l of got) say('   ', l.join('  →  ')); let hit = share(he.map(x => x.text).join(' '), got.map(l => l[0]).join(' ')); check(hit > .6 && got.some(l => l[1]), `Hebrew: ${Math.round(hit * 100)} % of the words heard, and translated`); shot('6-hebrew')
  // How old is the newest text? The last change of the text against the end of the last sentence
  const late = await js(`return rows.at(-1)[0] - began`); say('last change of the text', Math.round(late / 100) / 10 - he.at(-1).end, 's after the last word'); check(late / 1000 - he.at(-1).end < 8, 'the text keeps up with the voice')
  say('memory in MB:', JSON.stringify(memory())); say('processor:', sh('top -b -n 1 -m 8 -o %CPU,RES,NAME').split('\n').slice(-8).map(x => x.trim()).join(' | '))
  const service = sh('dumpsys activity services app.ktuviti'), notes = sh('dumpsys notification --noredact'); if (!check(/isForeground=true/.test(service) && /pkg=app\.ktuviti/.test(notes), 'the notice "Ktuviti is listening" is there')) say(service.split('\n').filter(x => /oreground|ServiceRecord/.test(x)).join(' | ').slice(0, 600), '| notices:', notes.split('\n').filter(x => /ktuviti/.test(x)).join(' | ').slice(0, 600))

  // Another app in front, then a dark screen: it goes on
  await first.end(); let before = (await lines()).length; sh('input keyevent KEYCODE_HOME'); await wait(1500); await js('play(1); return 1'); await wait((he.at(-1).end + 6) * 1000); got = await lines(); say('lines before', before, 'after', got.length)
  hit = share(he.map(x => x.text).join(' '), got.slice(before).map(l => l[0]).join(' ')); check(hit > .6, `with another app in front: ${Math.round(hit * 100)} % of the words`)
  before = got.length; sh('input keyevent KEYCODE_POWER'); await wait(2500); say('screen:', sh('dumpsys power | grep -m1 mWakefulness=').trim()); await js('play(1); return 1'); await wait((he.at(-1).end + 6) * 1000); got = await lines(); hit = share(he.map(x => x.text).join(' '), got.slice(before).map(l => l[0]).join(' ')); check(hit > .6, `with a dark screen: ${Math.round(hit * 100)} % of the words`)
  sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await wait(1500)

  // Android throws the window away and makes a new one, as it does when the colors of the phone change
  before = (await lines()).length; const bars = 'com.android.internal.systemui.navbar.threebutton'; sh('logcat -c'); sh(`cmd overlay enable-exclusive --category ${bars}`); await wait(5000)
  const anew = /relaunch.*app\.ktuviti/i.test(sh('logcat -d')); say('the window was made anew:', anew); shot('6-made-anew'); check(await start() === 'Stop' && (await lines()).length === before, 'a new window goes on where the old one was' + (anew ? '' : ' (this Android did not make a new one)'))
  places.clear(); await js('play(1); return 1'); await wait((he.at(-1).end + 6) * 1000); got = await lines(); hit = share(he.map(x => x.text).join(' '), got.slice(before).map(l => l[0]).join(' ')); check(hit > .6, `in the new window: ${Math.round(hit * 100)} % of the words`)

  // The Stop button in the notice
  const second = film('film-notice', 60); await wait(1500); sh('input keyevent KEYCODE_HOME'); await wait(2500); sh('cmd statusbar expand-notifications'); await wait(2500); shot('7-notice'); let stopped = await press(/stop translation/i, 3)
  if (!stopped) { const it = seen().find(x => /ktuviti is listening/i.test(x.text)); if (it) { sh(`input swipe ${it.x} ${it.y} ${it.x} ${it.y + 500} 300`); await wait(1500); shot('7-notice-open') } stopped = await press(/stop translation/i, 3) }
  sh('cmd statusbar collapse'); check(stopped && await until(async () => await start() === 'Start translation', 8), 'Stop in the notice stops it'); if (await start() === 'Stop') await js(`document.querySelector('#start').click()`)
  sh(`am start -n ${PKG}/.MainActivity`); await wait(1800); shot('8-stopped'); await second.end(); check(!/isForeground=true/.test(sh('dumpsys activity services app.ktuviti')), 'the notice goes away')

  // History, a word, search, the back button
  await tap('#historyButton'); await wait(1200); shot('9-history'); check(await js(`return document.querySelector('#session').classList.contains('open') && document.querySelectorAll('#lines .said').length > 4`), 'the history opens with the lines')
  await tap('#lines .said:last-of-type p[lang=en]'); await wait(1500); shot('10-word'); check(await js(`return document.querySelectorAll('.mate').length > 1`), 'a finger on a word lights it up in both languages')
  await js(`const s = document.querySelector('#seek'); s.value = 'water'; s.dispatchEvent(new Event('input')); return 1`); await wait(1500); const found = await js(`return document.querySelector('#count').textContent`); say('search for "water":', found); check(/line/.test(found), 'search finds a word')
  sh('input keyevent KEYCODE_BACK'); await wait(900); check(!await js(`return document.querySelector('#session').classList.contains('open')`), 'the back button closes the history')
  await tap('#lookButton'); await wait(500); shot('11-formatting'); sh('input keyevent KEYCODE_BACK'); await wait(500); check(await js(`return document.querySelector('#lookPop').hidden`), 'the back button closes Formatting')
  await tap('#gear'); await wait(600); shot('12-settings'); sh('input keyevent KEYCODE_BACK'); await wait(500)

  // On its side
  sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1'); await wait(2500); shot('13-side'); check(await js(`return innerWidth > innerHeight && document.querySelector('#start').getBoundingClientRect().bottom <= innerHeight`), 'it fits when the phone lies on its side'); sh('settings put system user_rotation 0'); await wait(2000)

  // Closed and opened again: the history is still there, the first page is not
  sh(`am force-stop ${PKG}`); await wait(1500); sh(`am start -n ${PKG}/.MainActivity`); await attach(); await wait(3000); await js(`document.querySelector('#historyButton').click(); return 1`); await wait(1500)
  const after = await js(`return { hello:!document.querySelector('#hello').hidden, lines:document.querySelectorAll('#lines .said').length }`); check(!after.hello && after.lines > 4, `after closing and opening: ${after.lines} lines, no first page`); await js(`document.querySelector('#collapse').click(); return 1`)

  // The other direction, for longer
  await microphone('english'); await tap('#switch'); await wait(1200); shot('14-switched'); await tap('#start'); check(await until(async () => await start() === 'Stop', 120), 'English: it listens'); const en = truth('english'), times = Math.max(1, Math.round(+minutes * 60 / (en.at(-1).end + 3)))
  await js(`rows.length = 0; play(${times}); return 1`); await wait(12000); shot('15-english'); await wait(times * (en.at(-1).end + 3) * 1000 - 12000 + 8000); got = await lines(); for (const l of got.slice(0, 8)) say('   ', l.join('  →  '))
  hit = share(en.map(x => x.text).join(' '), got.map(l => l[0]).join(' ')); check(hit > .7 && got.some(l => /[א-ת]/.test(l[1] ?? '')), `English for ${minutes} minutes: ${Math.round(hit * 100)} % of the words, and translated`); shot('16-english-end')
  const end = await js(`return (rows.at(-1)[0] - began) / 1000`); say('last change', (end - ((times - 1) * await js('return long') + en.at(-1).end)).toFixed(1), 's after the last word'); say('memory in MB:', JSON.stringify(memory())); await tap('#start'); await wait(800); check(await start() === 'Start translation', 'Stop stops')
} catch (e) { failed = e; say('BROKE OFF', e.stack); shot('broke-off') }
const log = sh('logcat -d'); writeFileSync(`shots/${api}-logcat.txt`, log); const rows = log.split('\n'), bad = rows.filter((l, i) => /FATAL EXCEPTION/.test(l) ? /Process: (app\.ktuviti|com\.google\.android\.webview)/.test(rows.slice(i, i + 3).join(' ')) : /ANR in app\.ktuviti|lowmemorykiller.*(ktuviti|webview)|Render process.*(crash|gone)|onRenderProcessGone/i.test(l)); check(!bad.length, 'no crash in the phone’s own diary ' + bad.slice(0, 3).join(' | '))
check(!wrong.length, 'no errors in the page ' + wrong.slice(0, 3).join(' | '))
const lost = results.filter(([ok]) => !ok).length + (failed ? 1 : 0); say(`${results.length - lost} of ${results.length} passed`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Android ${api}\n` + results.map(([ok, what]) => `- ${ok ? '✅' : '❌'} ${what}`).join('\n') + '\n')
process.exit(lost ? 1 : 0)
