// Демо сайта учёта на GitHub Pages: настоящий сервер (FastAPI, backend/app) работает в браузере через Pyodide.
// Все запросы к /api/… перехватываются здесь и уходят в Python без сети. База и загруженные файлы —
// в памяти вкладки до перезагрузки.
(() => {
  // Данные существуют только до выгрузки этой страницы, даже при общем домене демо.
  function temporaryStore() {
    const values = new Map()
    return {
      getItem: key => values.get(String(key)) ?? null,
      setItem: (key, value) => values.set(String(key), String(value)),
      removeItem: key => values.delete(String(key))
    }
  }
  window.demoLocal = temporaryStore()
  window.demoSession = temporaryStore()
  window.resetDemo = () => {
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.resetDemo()
  })
  const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/'
  const VERSION = '20261209-design2-temporary'
  const variant = '2' === '2'
  const DATA = variant ? '/home/pyodide/data-variant-2' : '/home/pyodide/data'
  const realFetch = window.fetch.bind(window)

  // ---------- экран загрузки и плашка «Демо» ----------
  const css = document.createElement('style')
  css.textContent = `
    #demo-loader{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;overflow:auto;
      background:radial-gradient(ellipse at 50% 43%,#16241f 0%,#0d1616 33%,#080d11 72%);
      color:#edf8f3;font:15px/1.5 system-ui,sans-serif;text-align:center;padding:16px}
    #demo-loader .box{width:min(100%,520px)}
    #demo-loader .brands{position:relative;perspective:600px;overflow:hidden;overflow:clip;
      width:min(100%,300px);height:clamp(104px,28vw,142px);margin:0 auto 32px}
    #demo-loader .brand{position:absolute;inset:0;display:block;box-sizing:border-box;
      width:100%;height:100%;padding:6px;object-fit:contain;backface-visibility:hidden}
    #demo-loader .brand-first{animation:uchet-flip-first 3s ease-in-out infinite}
    #demo-loader .brand-second{opacity:0;animation:uchet-flip-second 3s ease-in-out infinite}
    @keyframes uchet-flip-first{
      0%,26%,100%{transform:rotateY(0deg);opacity:1}
      37%{transform:rotateY(90deg);opacity:0}
      94%{transform:rotateY(-90deg);opacity:0}
    }
    @keyframes uchet-flip-second{
      0%,37%{transform:rotateY(-90deg);opacity:0}
      48%,83%{transform:rotateY(0deg);opacity:1}
      94%,100%{transform:rotateY(90deg);opacity:0}
    }
    #demo-loader .retry{margin:8px 0 0;padding:0;border:0;background:none;color:#b9efc8;
      font:inherit;font-size:13px;text-decoration:underline;cursor:pointer}
    #demo-loader .retry[hidden]{display:none}
    #demo-loader.load-error .brand{animation:none}
    #demo-loader .load-info{max-width:300px;margin:auto}
    #demo-loader .msg{color:#b2c4bf;font-size:13px;min-height:20px}
    #demo-loader .bar{container-type:inline-size;height:6px;box-sizing:border-box;background:#212124;border:1px solid #303036;border-radius:3px;overflow:hidden;margin:12px 0 9px}
    #demo-loader .bar i{display:block;height:100%;width:0;
      background:var(--flame,linear-gradient(90deg,#F6C52B,#F08A24 24%,#E2414F 50%,#8E4B9E 74%,#3F64B0)) 0 0/100cqw 100% no-repeat;
      transition:width .45s ease-out}
    #demo-loader .err{color:#ffb6a8;white-space:pre-wrap;text-align:left;font-size:13px}
    #demo-badge{position:fixed;left:8px;bottom:8px;z-index:99998;font:12px system-ui,sans-serif;
      background:#fff3c4;color:#5c4400;border:1px solid #e8cf6a;border-radius:6px;padding:3px 8px;opacity:.9;max-width:calc(100vw - 16px);box-sizing:border-box}
    #demo-badge button{font:inherit;line-height:inherit;display:inline;color:#1d4ed8;background:none;border:0;padding:0;margin-left:6px;cursor:pointer;text-decoration:underline}
    #demo-badge button.fill{color:inherit;margin:0;text-decoration:underline dotted}
    @media (prefers-reduced-motion: reduce){
      #demo-loader .bar i{transition:none}
      #demo-loader .brand{animation:none}
    }`
  document.head.appendChild(css)
  const loader = document.createElement('div')
  loader.id = 'demo-loader'
  loader.innerHTML = '<div class="box"><div class="brands" aria-hidden="true">' +
    '<img class="brand brand-first" src="./logo/sga.svg?v=2" fetchpriority="high" alt="">' +
    '<img class="brand brand-second" src="./logo/stroitech.svg?v=2" fetchpriority="high" alt=""></div>' +
    '<div class="load-info"><b>Учёт объектов</b>' +
    '<div class="bar" role="progressbar" aria-label="Загрузка приложения" aria-valuenow="0"><i></i></div>' +
    '<div class="msg" role="status">Загрузка…</div>' +
    '<button class="retry" type="button" hidden>Обновить страницу</button></div></div>'
  const bar = loader.querySelector('.bar')
  const message = loader.querySelector('.msg')
  const retry = loader.querySelector('.retry')
  retry.onclick = () => location.reload()
  const slowLoad = setTimeout(() => {
    message.textContent = 'Первый запуск может занять больше времени.'
    retry.hidden = false
  }, 18000)
  const step = (pct, msg) => {
    bar.firstElementChild.style.width = pct + '%'
    bar.setAttribute('aria-valuenow', pct)
    if (msg) message.textContent = msg
  }

  const showLoader = () => document.body.appendChild(loader)
  document.body ? showLoader() : document.addEventListener('DOMContentLoaded', showLoader)

  // ---------- запуск Python ----------
  let py, handle
  const ready = (async () => {
    step(5)
    await new Promise((ok, bad) => {
      const s = document.createElement('script')
      s.src = PYODIDE + 'pyodide.js'; s.onload = ok; s.onerror = () => bad(new Error('не загрузился ' + s.src))
      document.head.appendChild(s)
    })
    step(20, 'Запуск Python в браузере…')
    py = await window.loadPyodide({ indexURL: PYODIDE })
    step(40, 'Загрузка библиотек…')
    const [, zip] = await Promise.all([
      py.loadPackage(['fastapi', 'sqlalchemy', 'pydantic', 'micropip', 'pycryptodome']),
      realFetch(new URL('backend.zip?v=' + VERSION, location.href)).then((r) => {
        if (!r.ok) throw new Error('backend.zip: ' + r.status)
        return r.arrayBuffer()
      }),
    ])
    step(75, 'Подготовка демо-базы…')
    const FS = py.FS
    py.unpackArchive(zip, 'zip', { extractDir: '/home/pyodide' })
    FS.mkdirTree(DATA)
    py.runPython(`import shutil
shutil.copyfile('/home/pyodide/demo.db', '${DATA}/uchet.db')`)
    step(90, 'Запуск приложения…')
    await py.runPythonAsync(`import micropip, glob
await micropip.install(['emfs:' + w for w in glob.glob('/home/pyodide/wheels/*.whl')])
import sys; sys.path.insert(0, '/home/pyodide'); import bridge`)
    if (variant) window.demoJoId = String(py.runPython(`
bridge.load_balance_holders()
import sqlite3, contextlib
def seed_jo():
    name = 'ООО "ЖИЛИЩНЫЙ ОТВЕТ"'
    with contextlib.closing(sqlite3.connect('${DATA}/uchet.db')) as db, db:
        db.execute("INSERT INTO firm(name,kind) VALUES (?,?) ON CONFLICT(name) DO NOTHING", (name, 'балансодержатель'))
        return db.execute("SELECT id FROM firm WHERE name=?", (name,)).fetchone()[0]
seed_jo()`))
    handle = py.globals.get('bridge').handle
    // Только предустановленные бланки. Данные не выполняются как код.
    const renderLetter = py.runPython(`
import json as _docjson
from app.igdi_letters import _fill as _docfill
def _render_doc(kind, payload, logo):
    if kind not in ('gazprom','mrsk','application','rostelecom'):
        raise ValueError('Неизвестный бланк')
    return _docfill(kind, _docjson.loads(payload), with_logo=logo)
_render_doc`)
    window.demoLetter = (kind, values, logo) => {
      const file = renderLetter(kind, JSON.stringify(values), logo)
      try { return file.toJs() } finally { file.destroy() }
    }
    step(100, 'Готово')
    clearTimeout(slowLoad)
    loader.remove()
    addBadge()
  })()
  ready.catch((e) => {
    console.error(e)
    clearTimeout(slowLoad)
    loader.classList.add('load-error')
    retry.hidden = false
    loader.querySelector('.box').insertAdjacentHTML('beforeend',
      '<p class="err"></p><p>Обновите страницу. Нужен современный браузер (Chrome, Edge, Firefox, Safari).</p>')
    loader.querySelector('.err').textContent = 'Не удалось запустить демо: ' + (e && e.message || e)
  })

  // ---------- cookie сессии в памяти вкладки ----------
  let cookie = ''
  const takeCookie = (v) => {
    const [pair, ...attrs] = v.split(';')
    const gone = attrs.some((a) => /^\s*max-age\s*=\s*0\s*$/i.test(a)) ||
      attrs.some((a) => /^\s*expires\s*=/i.test(a) && Date.parse(a.split('=').slice(1).join('=')) < Date.now())
    const [name] = pair.split('=')
    const jar = new Map(cookie ? cookie.split('; ').map((c) => [c.split('=')[0], c]) : [])
    gone ? jar.delete(name.trim()) : jar.set(name.trim(), pair.trim())
    cookie = [...jar.values()].join('; ')
  }

  // ---------- перехват запросов к /api/ ----------
  const apiPath = (url) => {
    const u = new URL(url, location.href)
    if (u.origin !== location.origin) return null
    const i = u.pathname.indexOf('/api/')
    return i < 0 ? null : { path: decodeURIComponent(u.pathname.slice(i)), query: u.search.slice(1) }
  }
  window.fetch = async (input, init) => {
    const target = apiPath(input instanceof Request ? input.url : String(input))
    if (!target) return realFetch(input, init)
    await ready
    const req = new Request(new URL(input instanceof Request ? input.url : String(input), location.href), init)
    let body = new Uint8Array(await req.arrayBuffer())
    if (target.path === '/api/login' && req.method === 'POST') { // демо: пароль, скопированный с плашки с пробелом, тоже подходит
      try {
        const j = JSON.parse(new TextDecoder().decode(body))
        j.login = String(j.login || '').trim(); j.password = String(j.password || '').trim()
        body = new TextEncoder().encode(JSON.stringify(j))
      } catch { /* не JSON — как есть */ }
    }
    const headers = [...req.headers]
    if (cookie) headers.push(['cookie', cookie])
    const res = await handle(req.method, target.path, target.query, py.toPy(headers), py.toPy(body))
    const [status, hdrs, data] = res.toJs()
    res.destroy()
    const out = new Headers()
    for (const [k, v] of hdrs) k.toLowerCase() === 'set-cookie' ? takeCookie(v) : out.append(k, v)
    const empty = status === 204 || status === 304 || req.method === 'HEAD'
    return new Response(empty ? null : data, { status, headers: out })
  }

  // ---------- ссылки на файлы (/api/…/file) и картинки (аватары) ----------
  const fileName = (res, fallback) => {
    const cd = res.headers.get('content-disposition') || ''
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i)
    return m ? decodeURIComponent(m[1]) : fallback
  }
  document.addEventListener('click', async (e) => {
    const a = e.target.closest && e.target.closest('a[href]')
    if (!a || e.defaultPrevented || !apiPath(a.getAttribute('href'))) return
    e.preventDefault()
    const viewer = a.target === '_blank' ? window.open('', '_blank') : null
    try {
      const res = await window.fetch(a.href)
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const inline = /^(application\/pdf|image\/|text\/)/.test(blob.type)
      if (viewer && inline) { viewer.location = url; return }
      if (viewer) viewer.close()
      const d = document.createElement('a')
      d.href = url; d.download = fileName(res, a.textContent.trim() || 'file')
      document.body.appendChild(d); d.click(); d.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (err) {
      if (viewer) viewer.close()
      alert('Файл не открылся: ' + err.message)
    }
  }, true)

  const fixImg = async (img) => {
    const src = img.getAttribute('src')
    if (src && src.startsWith('/logo/')) { img.src = '.' + src; return } // сайт в подпапке github.io/<репозиторий>/
    if (!src || img.dataset.demoSrc === src || !apiPath(src)) return
    img.dataset.demoSrc = src
    try {
      const res = await window.fetch(src)
      if (res.ok) { const u = URL.createObjectURL(await res.blob()); img.dataset.demoSrc = u; img.src = u }
    } catch { /* нет картинки */ }
  }
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') fixImg(m.target)
      else for (const n of m.addedNodes) if (n.nodeType === 1) (n.tagName === 'IMG' ? [n] : n.querySelectorAll('img')).forEach(fixImg)
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })

  // ---------- плашка ----------
  function addBadge() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', addBadge, {once:true})
      return
    }
    const b = document.createElement('div')
    b.id = 'demo-badge'
    b.innerHTML = (variant ? 'Демо 2' : 'Демо') + ' · вход <button type="button" class="fill" title="Подставить в форму входа"><b>demo_admin</b> / ' +
      '<b>demo2026</b></button> · тестовые данные сбрасываются при выходе или обновлении страницы<button type="button" class="reset">Сбросить</button>'
    b.title = 'Другие роли (пароль тот же): demo_ruk, demo_geo, demo_buh, demo_podr, demo_admotd, demo_proekt, ' +
      'demo_zem_ruk, demo_zem, demo_view'
    b.querySelector('.fill').onclick = () => { // заполнить поля формы входа (React: через родной setter + событие input)
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const fill = (el, v) => { if (el) { set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) } }
      fill(document.querySelector('.login input[autocomplete="username"]'), 'demo_admin')
      fill(document.querySelector('.login input[type="password"], .login input[autocomplete="current-password"]'), 'demo2026')
      const btn = document.querySelector('.login button.primary')
      if (btn) btn.focus()
    }
    b.querySelector('.reset').onclick = () => {
      if (!confirm('Сбросить тестовые изменения в этой вкладке?')) return
      window.resetDemo()
    }
    document.body.appendChild(b)
  }
})()
