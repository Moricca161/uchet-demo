// Демо сайта учёта на GitHub Pages: настоящий сервер (FastAPI, backend/app) работает в браузере через Pyodide.
// Все запросы к /api/… перехватываются здесь и уходят в Python без сети. База и загруженные файлы —
// в IndexedDB этого браузера: у каждого посетителя своя копия, другие люди её не видят.
(() => {
  const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/'
  const VERSION = '20261207-design2-light-loader' // меняется при каждой сборке → у посетителей база заменяется новой
  const variant = '2' === '2'
  const DATA_VERSION = variant ? '20261207-design2' : VERSION
  const DATA = variant ? '/home/pyodide/data-variant-2' : '/home/pyodide/data'
  const storageKey = (key) => variant ? key + '-variant-2' : key
  const realFetch = window.fetch.bind(window)
  const ls = {
    get: (k) => { try { return localStorage.getItem(storageKey(k)) } catch { return null } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(storageKey(k)) : localStorage.setItem(storageKey(k), v) } catch { /* нет хранилища */ } },
  }

  // ---------- экран загрузки и плашка «Демо» ----------
  const css = document.createElement('style')
  css.textContent = `
    #demo-loader{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;overflow:auto;
      background:radial-gradient(ellipse at 50% 43%,#16241f 0%,#0d1616 33%,#080d11 72%);
      color:#edf8f3;font:15px/1.5 system-ui,sans-serif;text-align:center;padding:16px}
    #demo-loader .box{width:min(100%,520px)}
    #demo-loader .brand-motion{display:block;width:100%;aspect-ratio:2}
    #demo-loader .brand-fallback{height:clamp(100px,28vw,170px);display:flex;align-items:center;justify-content:center;gap:24px}
    #demo-loader .brand-fallback img{width:34%;max-height:104px;object-fit:contain;filter:drop-shadow(0 0 12px #80f4c252)}
    #demo-loader .brand-fallback[hidden],#demo-loader .brand-motion[hidden]{display:none}
    #demo-loader .load-info{max-width:300px;margin:auto}
    #demo-loader .msg{color:#b2c4bf;font-size:13px;min-height:20px}
    #demo-loader .bar{height:2px;background:#334740;border-radius:2px;overflow:hidden;margin:12px 0 9px}
    #demo-loader .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#50ae99,#c8f480);transition:width .3s}
    #demo-loader .err{color:#ffb6a8;white-space:pre-wrap;text-align:left;font-size:13px}
    #demo-badge{position:fixed;left:8px;bottom:8px;z-index:99998;font:12px system-ui,sans-serif;
      background:#fff3c4;color:#5c4400;border:1px solid #e8cf6a;border-radius:6px;padding:3px 8px;opacity:.9;max-width:calc(100vw - 16px);box-sizing:border-box}
    #demo-badge button{font:inherit;line-height:inherit;display:inline;color:#1d4ed8;background:none;border:0;padding:0;margin-left:6px;cursor:pointer;text-decoration:underline}
    #demo-badge button.fill{color:inherit;margin:0;text-decoration:underline dotted}
    @media (prefers-reduced-motion: reduce){#demo-loader .bar i{transition:none}}`
  document.head.appendChild(css)
  const loader = document.createElement('div')
  loader.id = 'demo-loader'
  loader.innerHTML = '<div class="box"><canvas class="brand-motion" aria-hidden="true" hidden></canvas>' +
    '<div class="brand-fallback" aria-hidden="true"><img src="./logo/sga.png" alt="">' +
    '<img src="./logo/stroitech.png" alt=""></div><div class="load-info"><b>Учёт объектов</b>' +
    '<div class="bar" role="progressbar" aria-label="Загрузка приложения" aria-valuenow="0"><i></i></div>' +
    '<div class="msg" role="status">Загрузка…</div></div></div>'
  const bar = loader.querySelector('.bar')
  const message = loader.querySelector('.msg')
  const step = (pct, msg) => {
    bar.firstElementChild.style.width = pct + '%'
    bar.setAttribute('aria-valuenow', pct)
    if (msg) message.textContent = msg
  }

  function animateBrands() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const canvas = loader.querySelector('.brand-motion')
    const fallback = loader.querySelector('.brand-fallback')
    const context = canvas.getContext('2d')
    const width = 520, height = 260, count = 360
    const assemble = 520, hold = 460, disperse = 350
    const cycle = assemble + hold + disperse
    let active = true, frame, start, lastDraw = -Infinity, lastLogo = -1
    const stop = () => {
      active = false
      cancelAnimationFrame(frame)
      canvas.hidden = true
      fallback.hidden = false
    }

    if (context && !reduced.matches) {
      const sample = document.createElement('canvas')
      sample.width = width
      sample.height = height
      const pixels = sample.getContext('2d', { willReadFrequently: true })
      const targets = (logo) => {
        const scale = Math.min(328 / logo.naturalWidth, 170 / logo.naturalHeight)
        const w = logo.naturalWidth * scale, h = logo.naturalHeight * scale
        const x0 = (width - w) / 2, y0 = (height - h) / 2
        pixels.clearRect(0, 0, width, height)
        pixels.drawImage(logo, x0, y0, w, h)
        const rgba = pixels.getImageData(0, 0, width, height).data
        const data = []
        for (let y = 0; y < height; y += 3) {
          for (let x = 0; x < width; x += 3) {
            if (rgba[(y * width + x) * 4 + 3] > 105) data.push({ x, y })
          }
        }
        const points = data.length ? Array.from({ length: count }, (_, i) => data[Math.floor(i * data.length / count)]) : []
        return { logo, x: x0, y: y0, w, h, points }
      }

      const images = Array.from(fallback.querySelectorAll('img'))
      Promise.all(images.map((img) => img.decode())).then(() => {
        if (!active || reduced.matches || !loader.isConnected || !pixels) return
        const shapes = images.map(targets)
        if (shapes.some((shape) => !shape.points.length)) return
        canvas.width = width
        canvas.height = height
        const cloud = Array.from({ length: count }, (_, i) => {
          const angle = i * 2.39996323
          const r = Math.sqrt((i + 1) / count)
          return { x: width / 2 + Math.cos(angle) * r * 240, y: height / 2 + Math.sin(angle) * r * 110 }
        })
        const ease = (n) => n * n * (3 - 2 * n)
        const draw = (now) => {
          if (!active || reduced.matches) { stop(); return }
          frame = requestAnimationFrame(draw)
          if (now - lastDraw < 32) return
          lastDraw = now
          start ??= now
          const elapsed = now - start
          const index = Math.floor(elapsed / cycle) % shapes.length
          const shape = shapes[index]
          const local = elapsed % cycle
          const merged = local < assemble ? ease(local / assemble)
            : local < assemble + hold ? 1 : 1 - ease((local - assemble - hold) / disperse)
          if (merged === 1 && lastLogo === index) return
          lastLogo = merged === 1 ? index : -1
          context.clearRect(0, 0, width, height)
          const logoAlpha = Math.max(0, (merged - 0.82) / 0.18)
          if (merged < 1) {
            context.fillStyle = '#9bdfbe'
            context.globalAlpha = 0.80 * (1 - logoAlpha)
            context.beginPath()
            for (let i = 0; i < count; i++) {
              const { x, y } = cloud[i]
              const to = shape.points[i]
              context.rect(x + (to.x - x) * merged, y + (to.y - y) * merged, 1.8, 1.8)
            }
            context.fill()
          }
          if (logoAlpha > 0) {
            context.globalAlpha = logoAlpha
            context.drawImage(shape.logo, shape.x, shape.y, shape.w, shape.h)
          }
          context.globalAlpha = 1
        }
        canvas.hidden = false
        fallback.hidden = true
        frame = requestAnimationFrame(draw)
      }).catch(stop)
    }
    return stop
  }

  let stopAnimation
  const showLoader = () => {
    document.body.appendChild(loader)
    stopAnimation = animateBrands()
  }
  document.body ? showLoader() : document.addEventListener('DOMContentLoaded', showLoader)

  // ---------- запуск Python ----------
  const sync = (FS, populate) => new Promise((ok, bad) => FS.syncfs(populate, (e) => (e ? bad(e) : ok())))
  let py, handle, saveTimer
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
    FS.mount(FS.filesystems.IDBFS, {}, DATA)
    await sync(FS, true)
    const fresh = ls.get('uchet-demo-version') !== DATA_VERSION || !FS.analyzePath(DATA + '/uchet.db').exists
    if (fresh) { // первый вход, новая сборка или «Сбросить» — чистая демо-база
      py.runPython(`import shutil, os
for n in os.listdir('${DATA}'):
    p = os.path.join('${DATA}', n)
    shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
shutil.copy('/home/pyodide/demo.db', '${DATA}/uchet.db')`)
      cookie = ''
      ls.set('uchet-demo-cookie', null)
      await sync(FS, false)
      ls.set('uchet-demo-version', DATA_VERSION)
    }
    await py.runPythonAsync(`import micropip, glob
await micropip.install(['emfs:' + w for w in glob.glob('/home/pyodide/wheels/*.whl')])
import sys; sys.path.insert(0, '/home/pyodide'); import bridge`)
    handle = py.globals.get('bridge').handle
    step(100, 'Готово')
    stopAnimation?.()
    loader.remove()
    addBadge()
  })()
  ready.catch((e) => {
    console.error(e)
    stopAnimation?.()
    loader.querySelector('.box').insertAdjacentHTML('beforeend',
      '<p class="err"></p><p>Обновите страницу. Нужен современный браузер (Chrome, Edge, Firefox, Safari).</p>')
    loader.querySelector('.err').textContent = 'Не удалось запустить демо: ' + (e && e.message || e)
  })

  // сохранить базу в IndexedDB вскоре после изменений
  const scheduleSave = () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => sync(py.FS, false).catch((e) => console.warn('demo save', e)), 400)
  }

  // ---------- cookie сессии (сервер ставит httponly-cookie, здесь — своё хранилище) ----------
  let cookie = ls.get('uchet-demo-cookie') || ''
  const takeCookie = (v) => {
    const [pair, ...attrs] = v.split(';')
    const gone = attrs.some((a) => /^\s*max-age\s*=\s*0\s*$/i.test(a)) ||
      attrs.some((a) => /^\s*expires\s*=/i.test(a) && Date.parse(a.split('=').slice(1).join('=')) < Date.now())
    const [name] = pair.split('=')
    const jar = new Map(cookie ? cookie.split('; ').map((c) => [c.split('=')[0], c]) : [])
    gone ? jar.delete(name.trim()) : jar.set(name.trim(), pair.trim())
    cookie = [...jar.values()].join('; ')
    ls.set('uchet-demo-cookie', cookie || null)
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
    if (req.method !== 'GET' && req.method !== 'HEAD') scheduleSave()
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
    const b = document.createElement('div')
    b.id = 'demo-badge'
    b.innerHTML = (variant ? 'Демо 2' : 'Демо') + ' · вход <button type="button" class="fill" title="Подставить в форму входа"><b>demo_admin</b> / ' +
      '<b>demo2026</b></button> · данные вымышленные, видны только вам<button type="button" class="reset">Сбросить</button>'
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
      if (!confirm('Вернуть демо-базу к исходному виду? Ваши изменения в этом браузере пропадут.')) return
      ls.set('uchet-demo-version', 'reset')
      location.reload()
    }
    document.body.appendChild(b)
  }
})()
