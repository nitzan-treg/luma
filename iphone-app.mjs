// Ktuviti as an app in Apple's iPhone simulator (GitHub, iphone.yml). node iphone-app.mjs PATH/Ktuviti.app [MINUTES]
// The build for tests fetches pieces of script from here and hands back what came out (Hand in App.swift). The recording takes the place of the microphone.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
const [app, minutes = '2'] = process.argv.slice(2), PKG = 'app.ktuviti', wait = ms => new Promise(done => setTimeout(done, ms)), say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a), results = []
const sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding:'utf8', maxBuffer:1e8, env:{ ...process.env, SIMCTL_CHILD_KTUVITI_HAND:'http://127.0.0.1:9555/' } })
const check = (ok, what) => { results.push([!!ok, what]); say(ok ? 'PASS' : 'FAIL', what); return ok }
mkdirSync('shots', { recursive:true }); const shot = name => { try { sim('io', 'booted', 'screenshot', `shots/${name}.png`) } catch (e) { say('no picture', e.message.slice(0, 120)) } }
const jobs = []; let current = null
createServer((ask, reply) => {
  if (ask.method === 'GET') { current = jobs.shift() ?? null; reply.end(current?.code ?? ''); return }
  let body = ''; ask.on('data', d => body += d).on('end', () => { reply.end('ok'); const job = current; current = null; try { const r = JSON.parse(body); 'error' in r ? job?.fail(Error(r.error)) : job?.done(r.value) } catch (e) { job?.fail(e) } })
}).listen(9555, '127.0.0.1')
const js = code => new Promise((done, fail) => { const job = { code, done, fail }; jobs.push(job); setTimeout(() => fail(Error('no answer to: ' + code.slice(0, 80))), 90000) })
const click = async css => { await js(`document.querySelector(${JSON.stringify(css)}).click(); return 1`); await wait(700) }
const microphone = name => js(`
  const raw = atob(${JSON.stringify(readFileSync(name + '.wav').toString('base64'))}), bytes = Uint8Array.from(raw, c => c.charCodeAt(0)), media = navigator.mediaDevices
  globalThis.real ??= media.getUserMedia.bind(media)
  media.getUserMedia = async want => {
    try { const own = await real(want); globalThis.asked = 'the real microphone was opened: ' + own.getTracks()[0].label; globalThis.kept = own /* stays open, as it does for a person: iOS puts an app without a microphone to sleep as soon as another one is in front */ } catch (e) { globalThis.asked = 'real microphone: ' + e.name + ' ' + e.message }
    const sound = new AudioContext(), to = sound.createMediaStreamDestination(), data = await sound.decodeAudioData(bytes.buffer.slice(0)); await sound.resume()
    globalThis.play = (again = 1) => { let at = sound.currentTime + .1; globalThis.began = Date.now() + 100; globalThis.long = data.duration + 2; for (let i = 0; i < again; i++) { const node = sound.createBufferSource(); node.buffer = data; node.connect(to); node.start(at); at += data.duration + 2 } }
    return to.stream
  }
  if (!globalThis.watching) { globalThis.watching = true; globalThis.rows = []; globalThis.wrong = []; addEventListener('error', e => wrong.push(e.message)); addEventListener('unhandledrejection', e => wrong.push(String(e.reason))); new MutationObserver(() => { const last = [...document.querySelectorAll('#lines .said')].at(-1); if (last) rows.push([Date.now(), [...last.querySelectorAll('p')].map(p => p.textContent)]) }).observe(document.getElementById('lines'), { childList:true, subtree:true, characterData:true }) }
  return true`)
const lines = () => js(`return [...document.querySelectorAll('#lines .said')].map(row => [...row.querySelectorAll('p')].map(p => p.textContent))`), start = () => js(`return document.querySelector('#start span').textContent`)
const until = async (test, seconds) => { for (let i = 0; i < seconds * 2; i++) { if (await test()) return true; await wait(500) } return false }
const flat = x => x.toLowerCase().replace(/[^א-תa-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean), share = (truth, got) => { const have = flat(got), want = flat(truth); return want.filter(w => have.includes(w)).length / want.length }, truth = name => JSON.parse(readFileSync(name + '.json', 'utf8'))
const memory = () => { try { return execFileSync('sh', ['-c', `ps axo rss,command | grep -E 'WebContent|Ktuviti.app/Ktuviti|WebKit.GPU' | grep -v grep | awk '{printf "%d MB %s | ", $1/1024, substr($0, index($0,$2), 0) $NF}'`], { encoding:'utf8' }) } catch { return '?' } }
let failed = null
try {
  const phones = JSON.parse(sim('list', 'devices', 'available', '-j')).devices, all = Object.entries(phones).filter(([os]) => /iOS/.test(os)).flatMap(([os, list]) => list.filter(d => /^iPhone/.test(d.name)).map(d => ({ ...d, os:os.split('.').pop() }))), phone = all.filter(d => /iPhone 1[67]e?$/.test(d.name)).at(-1) ?? all.at(-1)
  say('phone:', phone.name, phone.os); sim('boot', phone.udid); sim('bootstatus', phone.udid, '-b'); sim('install', phone.udid, app); try { sim('privacy', phone.udid, 'grant', 'microphone', PKG) } catch (e) { say('permission', e.message.slice(0, 100)) }
  sim('launch', phone.udid, PKG); await wait(9000); shot('1-first'); for (let i = 0; i < 3; i++) if (await js('return document.readyState').catch(e => say(e.message)) === 'complete') break
  const look = await js(`return { hello:!document.querySelector('#hello').hidden, handset:document.body.classList.contains('handset'), secure:isSecureContext, isolated:crossOriginIsolated, cores:navigator.hardwareConcurrency, wide:innerWidth, high:innerHeight, top:getComputedStyle(document.documentElement).getPropertyValue('--x') || document.querySelector('#top')?.getBoundingClientRect().top, ua:navigator.userAgent }`); say(JSON.stringify(look))
  check(look.hello && look.handset && look.secure, 'the first page is there, it knows that this is a phone, and may use the microphone'); await click('#hello .go'); shot('2-start')
  check(await js(`return document.documentElement.scrollWidth <= innerWidth && document.querySelector('#start').getBoundingClientRect().bottom <= innerHeight && document.querySelector('#top').getBoundingClientRect().top >= 40`), 'everything fits on the screen and keeps clear of the camera')
  await microphone('speech'); let t = Date.now(); await click('#start'); const listens = await until(async () => await start() === 'Stop', 150); say(await js('return globalThis.asked ?? "never asked"')); check(listens, 'it listens after ' + Math.round((Date.now() - t) / 1000) + ' s'); if (!listens) say('note:', await js(`return document.querySelector('#alert').textContent + ' | ' + document.querySelector('#hint').textContent`))
  await js('play(1); return 1'); await wait(9000); shot('3-listening'); const he = truth('speech'); await wait((he.at(-1).end + 6) * 1000 - 9000)
  let got = await lines(); for (const l of got) say('   ', l.join('  →  ')); let hit = share(he.map(x => x.text).join(' '), got.map(l => l[0]).join(' ')); check(hit > .6 && got.some(l => l[1]), `Hebrew: ${Math.round(hit * 100)} % of the words heard, and translated`); shot('4-hebrew')
  const late = await js(`return (rows.at(-1)[0] - began) / 1000`); check(late - he.at(-1).end < 8, `the text keeps up: last change ${(late - he.at(-1).end).toFixed(1)} s after the last word`); say('memory:', memory())
  // Another app in front
  let before = got.length; sim('launch', phone.udid, 'com.apple.Preferences'); await wait(2500); shot('5-other-app'); await js('play(1); return 1').catch(e => say(e.message)); await wait((he.at(-1).end + 6) * 1000); got = await lines().catch(() => []); hit = share(he.map(x => x.text).join(' '), got.slice(before).map(l => l[0]).join(' ')); check(hit > .6, `with another app in front: ${Math.round(hit * 100)} % of the words`); sim('launch', phone.udid, PKG); await wait(2000)
  await click('#start'); check(await until(async () => await start() === 'Start translation', 10), 'Stop stops'); await click('#historyButton'); await wait(900); shot('6-history'); check(await js(`return document.querySelectorAll('#lines .said').length > 2`), 'the history opens with the lines')
  await js(`const p = [...document.querySelectorAll('#lines .said p[lang=en]')].at(-1), r = p.getBoundingClientRect(); p.dispatchEvent(new PointerEvent('pointerover', { bubbles:true })); p.dispatchEvent(new MouseEvent('click', { bubbles:true, clientX:r.left + 40, clientY:r.top + 12 })); return 1`); await wait(1500); shot('7-word'); check(await js(`return document.querySelectorAll('.mate').length > 1`), 'a finger on a word lights it up in both languages'); await click('#collapse')
  await click('#lookButton'); shot('8-formatting'); await click('#lookButton'); await click('#gear'); shot('9-settings'); await click('#done')
  // Closed and opened again
  sim('terminate', phone.udid, PKG); await wait(1500); sim('launch', phone.udid, PKG); await wait(5000); await click('#historyButton'); await wait(1200); const after = await js(`return { hello:!document.querySelector('#hello').hidden, lines:document.querySelectorAll('#lines .said').length }`); check(!after.hello && after.lines > 2, `after closing and opening: ${after.lines} lines, no first page`); await click('#collapse')
  await microphone('english'); await click('#switch'); await click('#start'); check(await until(async () => await start() === 'Stop', 150), 'English: it listens'); const en = truth('english'), times = Math.max(1, Math.round(+minutes * 60 / (en.at(-1).end + 3))); await js(`rows.length = 0; play(${times}); return 1`); await wait(12000); shot('10-english'); await wait(times * (en.at(-1).end + 3) * 1000 - 12000 + 8000); got = await lines(); for (const l of got.slice(0, 8)) say('   ', l.join('  →  '))
  hit = share(en.map(x => x.text).join(' '), got.map(l => l[0]).join(' ')); check(hit > .7 && got.some(l => /[א-ת]/.test(l[1] ?? '')), `English for ${minutes} minutes: ${Math.round(hit * 100)} % of the words, and translated`); const end = await js(`return (rows.at(-1)[0] - began) / 1000`); say('last change', (end - ((times - 1) * await js('return long') + en.at(-1).end)).toFixed(1), 's after the last word'); say('memory:', memory())
  const wrong = await js('return globalThis.wrong'); check(!wrong.length, 'no errors in the page ' + wrong.slice(0, 3).join(' | '))
} catch (e) { failed = e; say('BROKE OFF', e.stack); shot('broke-off') }
const lost = results.filter(([ok]) => !ok).length + (failed ? 1 : 0); say(`${results.length - lost} of ${results.length} passed`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### iPhone app\n' + results.map(([ok, what]) => `- ${ok ? '✅' : '❌'} ${what}`).join('\n') + '\n')
process.exit(lost ? 1 : 0)
