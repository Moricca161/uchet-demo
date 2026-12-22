// Демо сайта учёта на GitHub Pages: настоящий сервер (FastAPI, backend/app) работает в браузере через Pyodide.
// Все запросы к /api/… перехватываются здесь и уходят в Python без сети. База и загруженные файлы —
// в памяти вкладки до перезагрузки.
(() => {
  // Временное хранилище демо. Настройки отделов сохраняются отдельно.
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
    #demo-loader{z-index:99999;grid-template-columns:minmax(0,1fr);color:var(--text)}
    #demo-loader .box{width:min(100%,520px);margin:auto;text-align:center;min-width:0;overflow-wrap:anywhere;font-size:15px}
    #demo-loader .load-info{max-width:300px;margin:auto}
    #demo-loader .bar{margin:12px 0 9px}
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
    #demo-loader .retry[hidden]{display:none}
    #demo-loader .bar{container-type:inline-size;height:6px;box-sizing:border-box;background:var(--line);border-radius:3px;overflow:hidden}
    #demo-loader .bar i{display:block;height:100%;width:0;
      background:var(--flame,linear-gradient(90deg,#F6C52B,#F08A24 24%,#E2414F 50%,#8E4B9E 74%,#3F64B0)) 0 0/100cqw 100% no-repeat;
      transition:width .45s ease-out}
    #demo-loader .err{color:var(--text);white-space:pre-wrap;text-align:left;font-size:13px}
    #demo-badge{position:fixed;left:8px;bottom:8px;z-index:99998;font:12px system-ui,sans-serif;
      background:#fff3c4;color:#5c4400;border:1px solid #e8cf6a;border-radius:6px;padding:3px 8px;opacity:.9;max-width:calc(100vw - 16px);box-sizing:border-box}
    #demo-badge button{font:inherit;line-height:inherit;display:inline;color:#1d4ed8;background:none;border:0;padding:0;margin-left:6px;cursor:pointer;text-decoration:underline}
    #demo-badge button.fill{color:inherit;margin:0;text-decoration:underline dotted}
    #demo-loader .motion{display:none}
    @media(max-width:760px){
      #demo-loader .brand{will-change:transform,opacity;-webkit-backface-visibility:hidden;transform-origin:center;animation-duration:2.4s;animation-delay:-.48s}
      #demo-loader .brands{perspective:850px;isolation:isolate}
    }
    @media (prefers-reduced-motion: reduce){
      #demo-loader .bar i{transition:none}
      #demo-loader:not(.motion-on) .brands{display:flex;align-items:center;justify-content:center;gap:12px}
      #demo-loader:not(.motion-on) .brand{position:static;animation:none;opacity:1;width:30%;padding:0}
      #demo-loader:not(.motion-on) .brand-second{width:60%}
      #demo-loader .motion{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin:10px auto}
    }`
  document.head.appendChild(css)
  const loader = document.createElement('div')
  loader.id = 'demo-loader'
  loader.className = 'login-screen'
  loader.innerHTML = '<div class="box"><div class="brands" aria-hidden="true">' +
    '<img class="brand brand-first" src="./logo/sga.svg?v=2" fetchpriority="high" alt="">' +
    '<img class="brand brand-second" src="./logo/stroitech.svg?v=2" fetchpriority="high" alt=""></div>' +
    '<div class="load-info"><b>Учёт объектов</b>' +
    '<div class="bar" role="progressbar" aria-label="Загрузка приложения" aria-valuenow="0"><i></i></div>' +
      '<button class="retry" type="button" hidden>Обновить страницу</button><button type="button" class="motion" aria-pressed="false">Включить вращение</button></div></div>'
  const bar = loader.querySelector('.bar')
  const retry = loader.querySelector('.retry')
  retry.onclick = () => location.reload()
  const slowLoad = setTimeout(() => {
    bar.setAttribute('aria-valuetext', 'Первый запуск может занять больше времени.')
    retry.hidden = false
  }, 18000)
  const step = (pct, msg) => {
    bar.firstElementChild.style.width = pct + '%'
    bar.setAttribute('aria-valuenow', pct)
    if (msg) bar.setAttribute('aria-valuetext', msg)
  }

  const showLoader = () => document.body.appendChild(loader)
  const motion=loader.querySelector('.motion')
  motion.onclick=()=>{
    const active=loader.classList.toggle('motion-on')
    motion.setAttribute('aria-pressed',String(active))
    motion.textContent=active?'Остановить вращение':'Включить вращение'
  }
  if(document.body)showLoader()
  else {
    document.addEventListener('demo-body-ready',showLoader,{once:true})
    document.addEventListener('DOMContentLoaded',()=>{if(!loader.isConnected&&!py)showLoader()},{once:true})
  }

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
    // rules-v2-start
    py.FS.writeFile('/home/pyodide/demo_workflows.py',"\"\"\"Automation for the in-memory second demo only.\"\"\"\nimport datetime as dt\nfrom itertools import count\nfrom fastapi import Depends, HTTPException\nfrom sqlalchemy import event, inspect, select\nfrom sqlalchemy.orm import Session as DBSession\nfrom app import auth, stages, tasks\nfrom app.main import app\nfrom app.contracts import get_db\nfrom app.models import Session, Department, Firm, User, Stage, StageType, Task, Notice, Object, ObjectExtra, StageDoc\n\nunits = dict(igdi='Геодезия', project='Проектирование', zayavka='Заявки и исходные данные',\n             land='Землеустройство', pto='ПТО', closing='Бухгалтерия и закрытие', vg='Проектирование ВГ')\nevents = dict(fact='Этап выполнен', issued='Этап выдан', assigned='Назначен исполнитель',\n              file='Загружен документ этапа', review='Задача сдана на проверку',\n              done='Задача принята', returned='Задача возвращена в работу')\nrules, journal = {}, []\nnumbers = count(1)\nauth.ROLES['operator'] = dict(auth.ROLES['dept_admin'], title='Оператор', users=False, money=False,\n                              acts=False, contractors=False, report=False, approvals=False, object=False)\nwith Session() as seed:\n    if not seed.scalar(select(User).where(User.login=='demo_operator')):\n        demo = seed.scalar(select(User).where(User.login=='demo_admotd'))\n        if demo:\n            seed.add(User(login='demo_operator', name='Демо Оператор', role='operator', pw_hash=demo.pw_hash, active=True))\n            seed.commit()\n\ndef allowed(user):\n    return user and user.active and not user.readonly and (auth.perms(user).get('users') or user.role in ('operator','dept_admin'))\n\ndef operator(user=Depends(auth.current_user)):\n    if not allowed(user):\n        raise HTTPException(403, 'Настраивать передачу может оператор или администратор')\n    return user\n\ndef directory(db):\n    result = [dict(id=k,name=v,firm='',group=k) for k,v in units.items()]\n    for d,f in db.execute(select(Department,Firm).join(Firm,Department.firm_id==Firm.id).order_by(Firm.name,Department.name)):\n        guess = next((k for part,k in [('геод','igdi'),('проект','project'),('зем','land'),('пто','pto'),('бух','closing'),('заяв','zayavka')] if part in d.name.lower()),'')\n        result.append(dict(id='d'+str(d.id),name=d.name,firm=f.name,group=guess))\n    return result\n\ndef staff(db):\n    return {u.id:u for u in db.scalars(select(User).where(User.active).order_by(User.name))\n            if u.role not in auth.CONTRACTOR_ROLES and u.role!='viewer' and not u.readonly}\n\n@app.get('/api/department-rules')\ndef settings(db=Depends(get_db), user=Depends(operator)):\n    types = [dict(code=s.code,name=s.name,group=stages.BY_CODE.get(s.code,{}).get('department') or s.group)\n             for s in db.scalars(select(StageType).order_by(StageType.ord))]\n    return dict(units=directory(db),events=events,types=types,rules=list(rules.values()),journal=journal[:60],warning=storage_warning,\n                staff=[dict(id=u.id,name=u.name,firm=u.firm,unit='d'+str(u.department_id) if u.department_id else '',\n                            linked=bool(u.person_name),role=auth.ROLES.get(u.role,{}).get('title',u.role)) for u in staff(db).values()])\n\n@app.put('/api/department-rules')\ndef put_rule(body:dict,db=Depends(get_db),user=Depends(operator)):\n    def check(test,msg):\n        if not test: raise HTTPException(422,msg)\n    rid=body.get('id')\n    if rid is not None:\n        check(type(rid) is int and rid in rules,'Правило не найдено')\n    check(body.get('unit') in [d['id'] for d in directory(db)],'Выберите отдел')\n    codes={t.code for t in db.scalars(select(StageType))}\n    check(body.get('event') in events and body.get('source') in codes,'Укажите событие и исходный этап')\n    action=body.get('action')\n    check(action in ('task','notice','start','stop'),'Укажите способ передачи')\n    target=body.get('target') or ''\n    check(not target or target in codes,'Проверьте следующий этап')\n    check(action!='start' or (target and target!=body['source']),'Выберите другой этап для запуска')\n    check(action!='stop' or body['event']=='fact','Ручная передача доступна после выполнения этапа')\n    people=staff(db)\n    to=body.get('to')\n    text=str(body.get('text') or '').strip()\n    if action!='stop':\n        check(to in people and text,'Укажите ответственного и поручение')\n    assign=action=='start' and bool(body.get('assign'))\n    if assign:\n        check(people[to].person_name and target not in ('assign','vg_send'),'Выберите исполнителя, привязанного к таблицам, и рабочий этап')\n    days=body.get('days')\n    check(days is None or type(days) is int and 0<=days<=3650,'Укажите срок от 0 до 3650 дней')\n    co,watch=body.get('co'),body.get('watch')\n    check(all(i in people for i in [co,watch] if i is not None),'Выберите действующих сотрудников')\n    ids=[i for i in (to,co,watch) if i is not None]\n    check(len(ids)==len(set(ids)),'Выберите разных участников')\n    rule=dict(id=rid or next(numbers),unit=body['unit'],event=body['event'],source=body['source'],\n              action=action,target=target,to=to,text=text,days=days,co=co,watch=watch,assign=assign,\n              upload=str(body.get('upload') or '').strip(),author=user.id,enabled=bool(body.get('enabled',True)),\n              replace=action=='stop' or (action=='start' and body['event']=='fact' and bool(body.get('replace'))))\n    for other in rules.values():\n        if other['id']==rid or not rule['enabled'] or not other['enabled']: continue\n        if all(rule[k]==other[k] for k in ('unit','source','event')):\n            check('stop' not in (action,other['action']),'Сначала отключите правило ручной передачи или другие правила события')\n            check(not all(rule[k]==other[k] for k in ('action','target','to','text')),'Такая передача уже настроена')\n    if not restoring:\n        persist(db,{**rules,rule['id']:rule})\n    rules[rule['id']]=rule\n    return rule\n\n@app.delete('/api/department-rules/{rid}')\ndef remove_rule(rid:int,db=Depends(get_db),user=Depends(operator)):\n    persist(db,{i:r for i,r in rules.items() if i!=rid})\n    rules.pop(rid,None)\n    return dict(ok=True)\n\n@app.post('/api/department-files/{sid}')\ndef attached(sid:int,db=Depends(get_db),user=Depends(auth.current_user)):\n    stage=db.get(Stage,sid)\n    if not stage or not auth.perms(user).get('upload') or not auth.sees_object(user,stage.object):\n        raise HTTPException(403,'Нет прав на вложения этого этапа')\n    if not stage.skip:\n        automate(db,stage.object,stage.type.code,'file')\n        db.commit()\n    return dict(ok=True)\n\ndef matching(db,obj,code,kind):\n    if not rules or not obj: return []\n    matches=[]\n    for rule in rules.values():\n        if not rule['enabled'] or rule['event']!=kind or rule['source']!=code:continue\n        unit=rule['unit']\n        if unit not in units:\n            dept=db.get(Department,int(unit[1:]))\n            if not dept:continue\n            extra=db.get(ObjectExtra,obj.code)\n            geo=stages.BY_CODE.get(code,{}).get('group')=='igdi'\n            firm=(extra.igdi_firm if geo and extra else None) or obj.contract.firm\n            if firm!=db.get(Firm,dept.firm_id).name:continue\n        matches.append(rule)\n    specific=[r for r in matches if r['unit'] not in units]\n    return specific or matches\n\noriginal_forward=stages.forward\ndef configured_forward(db,st):\n    if rules and st.fact and not st.skip:\n        if any(r['replace'] and allowed(db.get(User,r['author'])) for r in matching(db,st.object,st.type.code,'fact')):\n            return\n    original_forward(db,st)\nstages.forward=configured_forward\n\ndef automate(db,obj,code,kind):\n    for r in matching(db,obj,code,kind):\n        token=(r['id'],obj.code)\n        seen=db.info.setdefault('routed',set())\n        if token in seen:continue\n        seen.add(token)\n        def record(msg):\n            db.info.setdefault('handoffs',[]).append(dict(unit=r['unit'],code=obj.code,event=kind,source=code,\n                result=msg,time=dt.datetime.now().strftime('%d.%m %H:%M')))\n        author=db.get(User,r['author'])\n        if not allowed(author) or not auth.sees_object(author,obj):\n            record('Нет доступа у автора правила');continue\n        if r['action']=='stop':\n            record('Ожидает ручной передачи');continue\n        people=[db.get(User,i) for i in (r['to'],r['co'],r['watch']) if i is not None]\n        if any(not u or not u.active or u.readonly or u.role in auth.CONTRACTOR_ROLES or not auth.sees_object(u,obj) for u in people):\n            record('Не передано — проверьте доступ получателей');continue\n        to=people[0]\n        if r['target']:\n            extra=db.get(ObjectExtra,obj.code)\n            target=next((s for s in stages.schedule(obj,extra.scope if extra else None) if s.type.code==r['target']),None)\n            if not target or target.skip or (target.fact and r['action']=='start'):\n                record('Целевой этап отсутствует, пропущен или закрыт');continue\n            if r['action']=='start' and (not target.issued or r['assign']):\n                if not auth.can_edit_stage(author,target) or auth.stage_limited(author,target):\n                    record('Нет права выдать этап');continue\n                if target.type.group=='vg' and any(s.type.group=='vg' and s.type.ord<target.type.ord and not s.skip and not s.fact for s in stages.schedule(obj,extra.scope if extra else None)):\n                    record('Сначала завершите предыдущие этапы ВГ');continue\n                if r['assign']:\n                    from app.models import Person\n                    person=db.scalar(select(Person).where(Person.name==to.person_name))\n                    if not person or target.assigned_firm_id or target.person_id not in (None,person.id):\n                        record('Не передано — проверьте привязку или действующего исполнителя');continue\n                    if not target.person_id:\n                        target.person_id=person.id\n                        stages.log(db,target,'исполнитель',person.name)\n                        automate(db,obj,r['target'],'assigned')\n                if not target.issued:\n                    target.issued=dt.date.today()\n                    stages.after_patch(db,target,set())\n                    stages.log(db,target,'выдано',target.issued)\n                    automate(db,obj,r['target'],'issued')\n        if r['action']=='notice':\n            db.add(Notice(user_id=to.id,text=obj.code+' · '+r['text'],link='#/object/'+str(obj.id)))\n            record('Уведомление → '+to.name);continue\n        text=r['text']+('\\nЧто загрузить: '+r['upload'] if r['upload'] else '')\n        t=Task(author_id=author.id,assignee_id=to.id,object_code=obj.code,stage=r['target'] or code,\n               text=text,due=dt.date.today()+dt.timedelta(days=r['days']) if r['days'] is not None else None,\n               coexec=[r['co']] if r['co'] else [],watchers=[r['watch']] if r['watch'] else [])\n        tasks._touch(t,'назначена',author)\n        db.add(t)\n        record('Задача → '+to.name+' · '+r['text'])\n\n@event.listens_for(DBSession,'before_flush')\ndef route_changes(db,context,instances):\n    if not rules:return\n    for row in list(db.dirty)+list(db.new):\n        def changed(field):\n            h=inspect(row).attrs[field].history\n            return h.has_changes() and bool(getattr(row,field)) and not any(h.deleted)\n        if isinstance(row,Stage) and not row.skip and row.object_id:\n            for field,kind in [('issued','issued'),('person_id','assigned'),('fact','fact')]:\n                if changed(field):automate(db,row.object,row.type.code,kind)\n        elif isinstance(row,Task) and row.stage and row.object_code:\n            kind='done' if changed('done') else row.status if inspect(row).attrs.status.history.has_changes() else None\n            if kind in ('done','review','returned'):\n                automate(db,db.scalar(select(Object).where(Object.code==row.object_code)),row.stage,kind)\n        elif isinstance(row,StageDoc) and row in db.new:\n            automate(db,db.scalar(select(Object).where(Object.code==row.code)),row.stage,'file')\n\n@event.listens_for(DBSession,'after_commit')\ndef commit_log(db):\n    db.info.pop('routed',None)\n    journal[:]=list(reversed(db.info.pop('handoffs',[])))+journal[:59]\n\n@event.listens_for(DBSession,'after_rollback')\ndef clear_log(db):\n    db.info.pop('routed',None)\n    db.info.pop('handoffs',None)\r\n\n# В демонстрации регистрация имеет вручную задаваемый план.\nfrom app import main as demo_main\noriginal_plan = demo_main.plan_of\ndef demo_plan(st):\n    return st.plan if st.type.code == 'registration' else original_plan(st)\ndemo_main.plan_of = demo_plan\r\n\n# The public demo seed may contain sent letters with no dedicated letter date.\nimport re\nfrom app.models import IgdiApproval\nfrom js import window\nimport json\nwith Session() as letter_db:\n    by_year = {}\n    for value, dated, sent in letter_db.execute(select(\n            IgdiApproval.letter_no, IgdiApproval.letter_date, IgdiApproval.sent)):\n        stamp = dated or sent\n        match = re.match(r'^\\s*(\\d{1,9})\\b', value or '')\n        if stamp and match:\n            by_year[stamp.year] = max(by_year.get(stamp.year, 0), int(match[1]))\n    window.demoLetterHistory = json.dumps(by_year)\n\r\n\n# This file runs after workflows.py inside the variant-2 Pyodide module.\n# Never persist the demo database, credentials, task content or uploaded files.\nimport json\nfrom js import window\nfrom sqlalchemy import delete, update\n\nSTORE='uchet-demo.variant-2.departments.v1'\nrestoring=True\nstorage_warning=''\nlast_saved=''\nwith Session() as db:\n    initial_users={u.id for u in db.scalars(select(User))}\n    initial_firms={f.id:f.name for f in db.scalars(select(Firm).where(Firm.kind=='наша'))}\n\ndef structure(db):\n    deps=[[d.id,d.firm_id,d.name] for d in db.scalars(select(Department).order_by(Department.id))\n          if d.firm_id in initial_firms]\n    ids={d[0] for d in deps}\n    members=[[u.id,u.department_id] for u in db.scalars(select(User).order_by(User.id))\n             if u.id in initial_users and u.department_id in ids]\n    return deps,members\n\ndef persist(db,new_rules):\n    global last_saved\n    if storage_warning:\n        raise HTTPException(409,storage_warning)\n    deps,members=structure(db)\n    try:\n        if (window.localStorage.getItem(STORE) or '')!=last_saved:\n            raise HTTPException(409,'Настройки изменились в другой вкладке. Обновите страницу перед сохранением.')\n        payload=json.dumps(dict(deps=deps,members=members,rules=list(new_rules.values())),\n                           ensure_ascii=False,separators=(',',':'))\n        window.localStorage.setItem(STORE,payload)\n        last_saved=payload\n    except HTTPException:\n        raise\n    except Exception:\n        raise HTTPException(507,'Не удалось сохранить настройки. Проверьте свободное место и разрешение хранить данные сайта.')\n\ndef restore():\n    global restoring,storage_warning,last_saved,numbers\n    try:\n        last_saved=window.localStorage.getItem(STORE) or ''\n        if not last_saved:return\n        saved=json.loads(last_saved)\n        with Session() as db:\n            departments={}\n            for i,fid,name in saved['deps']:\n                if type(i)!=int or i<=0 or i in departments or fid not in initial_firms or not name.strip():\n                    raise ValueError()\n                departments[i]=fid\n            db.execute(update(User).where(User.department_id!=None).values(department_id=None))\n            db.execute(delete(Department))\n            db.add_all(Department(id=i,firm_id=fid,name=name) for i,fid,name in saved['deps'])\n            db.flush()\n            for uid,did in saved['members']:\n                user=db.get(User,uid)\n                if user and did in departments:\n                    user.department_id=did\n                    user.firm=initial_firms[departments[did]]\n            db.flush()\n            for item in saved['rules']:\n                rid=item['id']\n                if type(rid)!=int or rid<=0 or rid in rules:raise ValueError()\n                author=db.get(User,item['author'])\n                rules[rid]=dict(item,enabled=False,unavailable=True)\n                if not allowed(author) or item.get('unavailable'):continue\n                try:\n                    put_rule(item,db,author)\n                except HTTPException:\n                    # A temporary demo user may be gone. Keep other rules operational.\n                    continue\n            numbers=count(max(rules,default=0)+1)\n            db.commit()\n    except Exception:\n        rules.clear()\n        storage_warning='Настройки отделов недоступны. Проверьте разрешение на хранение данных браузера. Сохранённая копия не изменена.'\n    finally:\n        restoring=False\n\nrestore()\n\n@event.listens_for(DBSession,'before_flush')\ndef mark_structure(db,context,instances):\n    for obj in list(db.new)+list(db.dirty)+list(db.deleted):\n        if isinstance(obj,Department) or (isinstance(obj,User) and inspect(obj).attrs.department_id.history.has_changes()):\n            db.info['departments_changed']=True\n            break\n\n@event.listens_for(DBSession,'before_commit')\ndef save_structure(db):\n    if not db.new and not db.dirty and not db.deleted and not db.info.get('departments_changed'):return\n    if not db.info.get('departments_changed') and not any(isinstance(v,Department) or\n        (isinstance(v,User) and inspect(v).attrs.department_id.history.has_changes())\n        for v in list(db.new)+list(db.dirty)+list(db.deleted)):return\n    db.flush()\n    if not db.info.pop('departments_changed',False):return\n    valid={unit['id'] for unit in directory(db)}\n    remaining={i:r for i,r in rules.items() if r['unit'] in valid}\n    persist(db,remaining)\n    rules.clear()\n    rules.update(remaining)\r\n")
    py.runPython('import demo_workflows')
    // rules-v2-end
const dxfRoot = py.runPython("__import__('app.files',fromlist=['WRITE_ROOT']).WRITE_ROOT.as_posix()") + '/'
    window.reserveBoundaryVersion = (folder, code, bytes) => {
      if (!folder.startsWith(dxfRoot) || folder.split('/').includes('..') || !bytes.length) throw Error('Не удалось определить папку для DXF')
      const dir = folder + '/Проектирование/1. Исходные данные/Граница объекта'
      const prefix = String(code || 'объект').replace(/[\\/:*?"<>|]/g,'-') + '_граница_МСК52_v'
      const fs = py.FS
      fs.mkdirTree(dir)
      let next = 1
      for (const name of fs.readdir(dir)) {
        if (!name.startsWith(prefix)) continue
        const m = name.slice(prefix.length).match(/^(\d+)\.dxf$/i)
        if (m) next = Math.max(next, Number(m[1])+1)
      }
      const path = dir + '/' + prefix + String(next).padStart(3,'0') + '.dxf'
      const stream = fs.open(path,193) // O_WRONLY | O_CREAT | O_EXCL
      try {
        if (fs.write(stream,bytes,0,bytes.length) !== bytes.length) throw Error('Ошибка записи DXF')
      } catch (error) {
        fs.unlink(path)
        throw error
      } finally { fs.close(stream) }
      return () => fs.unlink(path)
    }


    // object-versions-start
    py.FS.writeFile('/home/pyodide/object_versions.py',"\"\"\"Versioning for demo 2's in-memory filesystem only.\"\"\"\nimport re\nfrom pathlib import Path\nfrom fastapi import Depends, HTTPException, UploadFile\nfrom app import files as fs\nfrom app.main import app, get_db, need, visible_object\nfrom app.stage_docs import STAGES\n\n_roots=set()\n_folder, _finish, _bytes = fs.write_folder, fs._finish, fs.save_bytes\ndef folder(obj):\n    path=_folder(obj)\n    _roots.add(path)\n    return path\n\ndef version(dest):\n    # Keep the original label/date. Continue the series on later days.\n    stem=dest.stem[:160]\n    def series(text):\n        return re.sub(r'_\\d\\d\\.\\d\\d\\.\\d{4}$','',text).casefold()\n    number=1\n    dest.parent.mkdir(parents=True,exist_ok=True)\n    for old in dest.parent.iterdir():\n        if old.suffix.lower()!=dest.suffix.lower(): continue\n        match=re.fullmatch(r'(.+)_v(\\d+)',old.stem)\n        if match and series(match[1])==series(stem):\n            number=max(number,int(match[2])+1)\n    return dest.with_name(f'{stem}_v{number:03}{dest.suffix}')\n\ndef finish(base,dest,tmp,size,digest):\n    if base not in _roots: return _finish(base,dest,tmp,size,digest)\n    path=version(dest)\n    tmp.rename(path)\n    return path,size,False\n\ndef save_bytes(base,dest,content):\n    if base not in _roots: return _bytes(base,dest,content)\n    path=version(dest)\n    with path.open('xb') as f: f.write(content)\n    return path,len(content),False\n\ndef move_in(base,src,dest):\n    # Preserve the task's own attachment when passing it to approvals.\n    return save_bytes(base,dest,src.read_bytes())[0],False\n\nfs.write_folder,fs._finish,fs.save_bytes,fs.move_in=folder,finish,save_bytes,move_in\ndef handover(base,code):\n    dest=fs.target_dir(base,fs.HANDOVER)\n    got,missing,used=[],[],set()\n    for slot,tags,label in fs.HANDOVER_PARTS:\n        src=fs.existing_dir(base,slot)\n        files=[p for p in src.rglob('*') if p.is_file() and p not in used\n               and '_удалено' not in p.parts and dest not in p.parents\n               and (not tags or (any(f'_{tag}_' in p.name for tag in tags)\n                    and (label.endswith('ПДФ') or '_ПДФ_' not in p.name)))] if src else []\n        if not files:\n            missing.append(label)\n            continue\n        latest=max(files,key=lambda p:(p.stat().st_mtime,p.name))\n        used.add(latest)\n        path=save_bytes(base,dest/f'{fs.clean(code)}_{label}{latest.suffix}',latest.read_bytes())[0]\n        got.append(path.name)\n    return got,missing\n\nfs.build_handover=handover\nproject='Проектирование/'\ngeo='Геодезия/'\nsurvey=geo+'Исполнительная съёмка/'\ninputs=project+'1. Исходные данные'\npaths={**STAGES,'project-boundary':inputs+'/Граница объекта',\n 'flow':geo+'Поле','measure':project+'Измерение проекта в границах',\n 'letter':geo+'Согласование/Письма','register':geo+'Согласование/Готово',\n 'Планшеты':geo+'Планшеты','ИГДИ':geo+'Регистрация',\n 'ИС':survey+'ГИСОГД НО','ИС ДГРиА':survey+'ДГРиА',\n 'asbuilt-field':survey+'Полевые работы','asbuilt-desk':survey+'Камеральные работы',\n 'asbuilt-gis':survey+'ГИСОГД НО','asbuilt-arch':survey+'ДГРиА',\n 'correction':project+'3. Проект/Корректировка','vg_inputs':inputs,\n 'vg_request':inputs,'vg_waybill':project+'5. На сдачу',\n 'vg_send':project+'3. Проект','vg_pto':project+'2. Переписка и согласования',\n 'vg_pmz':project+'2. Переписка и согласования','vg_sd':project+'3. Проект',\n 'vg_correction':project+'3. Проект/Корректировка',\n 'vg_vendor':project+'4. Закрывающие документы','vg_avr':project+'4. Закрывающие документы'}\n@app.post('/api/objects/{oid}/stage-versions')\nasync def attachments(oid:int,kind:str,label:str,files:list[UploadFile],db=Depends(get_db),user=Depends(need('upload'))):\n    obj=visible_object(db,oid,user)\n    base=folder(obj)\n    title=fs.clean(label)[:90] or 'Материалы'\n    sub=paths.get(kind)\n    if kind=='Планшеты':\n        from upload_routes import by_form\n        sub=by_form.get(label,sub)\n    if kind=='extra': sub=project+'Дополнительные этапы/'+title\n    if not sub: sub=project+'3. Проект/'+title\n    if not files: raise HTTPException(400,'Выберите файл')\n    saved=[]\n    try:\n        for up in files:\n            name=fs.clean(up.filename or '') or 'Документ'\n            if kind in ('measure','ИГДИ','Планшеты','ИС','ИС ДГРиА'): name=title+'_'+name\n            dest,_,_=await fs.save_upload(base,base/sub/name,up)\n            saved.append(dest)\n    except Exception:\n        for path in saved: path.unlink(missing_ok=True)\n        raise\n    return [p.relative_to(base).as_posix() for p in saved]\n")
    py.runPython('import object_versions')
    py.FS.writeFile("/home/pyodide/file_access.py","\"\"\"Demo 2 only. One permission decision for all representations of a file.\"\"\"\nimport inspect\nfrom contextvars import ContextVar\nfrom pathlib import Path\nfrom fastapi import HTTPException\nfrom app import auth, files as fs, tasks\nfrom app.main import app, visible_object\nfrom app.models import Object, Stage, StageDoc, Approval, ThirdParty, IgdiApproval, Tablet, Task, TaskFile\nimport object_versions as ov\n\naliases={'flow':'field','measure':'ishodnye','project-boundary':'ishodnye','extra':'project',\n 'letter':'igdi_soglas','register':'igdi_soglas','ИГДИ':'registration','Планшеты':'planshet',\n 'asbuilt-field':'field','asbuilt-desk':'kameral','asbuilt-gis':'registration','asbuilt-arch':'registration',\n 'ИС':'registration','ИС ДГРиА':'registration'}\nmoney_kinds={'invoice','act','pp','igdi_pp','igdi_inv','igdi_act','igdi_sf','igdi_inv_appendix','tablet_inv'}\ndef deny():\n    raise HTTPException(403,'Для этого файла недостаточно прав')\ndef own_only(u):\n    return u.role in auth.CONTRACTOR_ROLES or auth.perms(u).get('see')=='own'\ndef assigned(u,o):\n    return {s.type.code for s in o.stages if auth.owns_stage(u,s)}\ndef grants(u,o=None):\n    p=auth.perms(u)\n    if not p.get('upload') or 'stages' in (u.ro_flags or []):return set()\n    codes=set(p.get('stages') or [])\n    if '*' in codes:codes.update(ov.paths)\n    if 'own' in codes and o:codes.update(assigned(u,o))\n    if p.get('approvals') and not own_only(u):codes.add('igdi_soglas')\n    if 'approvals' in (u.ro_flags or []):codes.difference_update({'igdi_soglas','inst_soglas','third_party','cust_soglas'})\n    if p.get('object') and codes.intersection({'planshet','ishodnye'}):codes.add('zayavka')\n    if 'object' in (u.ro_flags or []):codes.difference_update({'zayavka','ishodnye'})\n    if not p.get('money'):codes.difference_update({'vg_vendor','vg_avr','closing'})\n    return {k for k in [*ov.paths,'extra'] if aliases.get(k,k) in codes}\ndef allowed(u,o):\n    return grants(u,o) if auth.sees_object(u,o) else set()\noriginal_me=auth.me\ndef me(u):\n    return {**original_me(u),'fileStages':sorted(grants(u))}\nauth.me=me\ndef is_money(path):\n    parts=Path(path).parts\n    return any(s in parts for s in ('Оплата подрядчику','Оплата','4. Закрывающие документы')) or Path(path).name.casefold().startswith(('счёт_','счет_'))\ndef type_kind(t):\n    if t.get('stage'):return t['stage']\n    return {'заявка':'zayavka','фото':'field','РД_ПДФ':'project','топооснова':'report',\n            'переписка':'inst_soglas','письмо':'igdi_soglas','согласование':'igdi_soglas',\n            'оплата':'igdi_soglas','на_сдачу':'handover','ДГРиА':'registration',\n            'КПТ':'kameral','межевой':'land','аренда':'land','егрн':'land'}.get(t.get('tag'),'*' if not t.get('slot') else None)\ndef types_for(u,o):\n    rights=allowed(u,o)\n    return [i for i,t in enumerate(fs.DOC_TYPES)\n            if (type_kind(t) in rights or (type_kind(t)=='*' and rights and not own_only(u)))\n            and (not is_money(t.get('slot') or '') or auth.perms(u).get('money'))]\ndef task_access(db,u,tid):\n    t=db.get(Task,tid)\n    return bool(t and (auth.perms(u).get('users') or u.id in tasks.participants(t)))\ndef bycode(db,code):\n    return db.query(Object).filter_by(code=code).first()\ndef doc_read(u,o,d):\n    if not o or not auth.sees_object(u,o):return False\n    if not auth.perms(u).get('money') and (d.kind in money_kinds or is_money(d.path)):return False\n    return not own_only(u) or d.stage in assigned(u,o)\ndef filter_docs(db,u,items):\n    if not items:return []\n    out=[]\n    for f in items:\n        d=db.get(StageDoc,f['id'])\n        if d and doc_read(u,bycode(db,d.code),d):out.append(f)\n    return out\n\noriginal_task=tasks.task_out\ndef task_out(db,t,user):\n    row=original_task(db,t,user)\n    if not auth.perms(user).get('users') and user.id not in tasks.participants(t):row['files']=[]\n    return row\ntasks.task_out=task_out\n# New files are labelled by object and stage. Never infer contractor access from a shared folder.\nlabels={}\nscope=ContextVar('file_context',default=None)\ndef tag(path):\n    ctx=scope.get()\n    if ctx:\n        db,u,o,stage,finance=ctx\n        if o and stage:\n            base=fs.write_folder(o)\n            if path.is_relative_to(base):\n                labels[o.id,path.relative_to(base).as_posix()]=(stage,finance)\nfinish,write=fs._finish,fs.save_bytes\ndef finish_label(*args):\n    out=finish(*args)\n    if not out[2]:tag(out[0])\n    return out\ndef write_label(*args):\n    out=write(*args)\n    if not out[2]:tag(out[0])\n    return out\nfs._finish=finish_label\nfs.save_bytes=ov.save_bytes=write_label\n\ndef read_path(db,u,o,rel):\n    parts=Path(rel).parts\n    if not parts or '_удалено' in parts:return False\n    if parts[0]=='Задачи':\n        return len(parts)>2 and parts[1].isdigit() and task_access(db,u,int(parts[1]))\n    stage,money=labels.get((o.id,rel),(None,False))\n    if (money or is_money(rel)) and not auth.perms(u).get('money'):return False\n    if own_only(u):\n        if rel.startswith(ov.paths['project-boundary']+'/'):\n            return bool(assigned(u,o).intersection({'field','ishodnye'}))\n        return aliases.get(stage,stage) in assigned(u,o)\n    return True\ntree=fs.tree\ndef visible_tree(root):\n    data=tree(root)\n    ctx=scope.get()\n    if not ctx or not ctx[2]:return data\n    db,u,o,_,_=ctx\n    base=fs.write_folder(o)\n    if not root.is_relative_to(base):return [] if own_only(u) else data\n    return [f for f in data if read_path(db,u,o,(root/f['path']).relative_to(base).as_posix())]\nfs.tree=visible_tree\n\ndef before(name,k):\n    u,db=k.get('user'),k.get('db')\n    if u is None:return\n    p=auth.perms(u)\n    if (k.get('files') or k.get('file') or name in ('delete_avatar','docs_delete','contract_delete','contract_file_delete','act_file_delete','attached')) and not p.get('upload'):deny()\n    if name in ('contract_files','contract_file') and 'cid' in k and own_only(u):\n        if name=='contract_files':return None\n        deny()\n    if name in ('task_upload','task_file'):\n        f=db.get(TaskFile,k['fid']) if name=='task_file' else None\n        if not task_access(db,u,k.get('tid') or (f.task_id if f else -1)):deny()\n    if name in ('docs_file','docs_delete'):\n        d=db.get(StageDoc,k['did'])\n        o=bycode(db,d.code) if d else None\n        if not d or not doc_read(u,o,d):deny()\n        if name=='docs_delete' and d.stage not in allowed(u,o):deny()\n    o=stage=None\n    finance=False\n    if name in ('object_files','download','download_zip','attachments','upload','upload_card','make_folder','handover','patch_zayavka','open_dgria') and 'oid' in k:\n        o=visible_object(db,k['oid'],u)\n        if name=='download' or name=='download_zip':\n            if k.get('src')!='app' and (own_only(u) or not p.get('money')):deny()\n            if name=='download' and k.get('src')=='app':\n                base=fs.write_folder(o)\n                try:rel=fs.safe_join(base,k['path']).relative_to(base).as_posix()\n                except ValueError:deny()\n                if not read_path(db,u,o,rel):deny()\n            if name=='download_zip' and own_only(u) and not assigned(u,o):deny()\n        if name=='attachments':\n            stage=k['kind']\n            if stage not in ov.paths and stage!='extra':deny()\n            finance=k['label'].strip().casefold() in ('счёт','счет','платёжное поручение')\n            if stage=='register' and any((f.filename or '').lower().endswith('.pdf') for f in k['files']):finance=True\n        if name=='upload':\n            if k['doc_type'] not in types_for(u,o):deny()\n            t=fs.DOC_TYPES[k['doc_type']]\n            stage=type_kind(t)\n            if stage=='*':stage=None\n        if name=='upload_card':stage='zayavka'\n        if name=='open_dgria':stage='planshet'\n        if name=='handover':stage='handover' if k.get('files') is None else None\n        if name=='make_folder' and (own_only(u) or not allowed(u,o)):deny()\n        if name=='patch_zayavka' and 'boundary' in k['p'].model_fields_set:stage='project-boundary'\n    if name in ('docs_upload','stage_soglas','attached'):\n        st=db.get(Stage,k['sid'])\n        if not st:deny()\n        o,stage=st.object,st.type.code\n        finance=k.get('kind') in money_kinds\n    if name in ('igdi_file','igdi_paydocs_upload','inst_soglas','third_soglas','tablets_files_upload'):\n        model,ident,stage={'igdi_file':(IgdiApproval,'gid','igdi_soglas'),'igdi_paydocs_upload':(IgdiApproval,'gid','igdi_soglas'),\n          'inst_soglas':(Approval,'aid','inst_soglas'),'third_soglas':(ThirdParty,'tid','third_party'),\n          'tablets_files_upload':(Tablet,'tid','planshet')}[name]\n        row=db.get(model,k[ident])\n        if not row:deny()\n        o=bycode(db,row.object_code) if model is Tablet else db.get(Object,row.object_id)\n        finance=name=='igdi_paydocs_upload' or k.get('what')=='inv'\n    if finance and not p.get('money'):deny()\n    if name=='igdi_paydocs_upload':\n        if not o or not auth.sees_object(u,o) or own_only(u) or {'approvals','stages'} & set(u.ro_flags or []):deny()\n    elif stage and (not o or stage not in allowed(u,o)):deny()\n    return db,u,o,stage,finance\n\ndef after(name,k,data):\n    u,db=k.get('user'),k.get('db')\n    if not u or not isinstance(data,(dict,list)):return data\n    p=auth.perms(u)\n    if name=='contract_files' and own_only(u):return [] if isinstance(data,list) else {k:[] for k in data}\n    if name=='object_card':\n        o=db.get(Object,k['oid'])\n        grant=allowed(u,o)\n        data['file_grants']=sorted(grant)\n        data['can']['upload']=bool(grant)\n        if own_only(u) and not assigned(u,o).intersection({'field','ishodnye'}) and data.get('zayavka'):\n            data['zayavka']['boundary']=None\n        for st in data['stages']:\n            if not p.get('money'):st['pay']=None\n        tablet=data.get('tablet') or {}\n        for key in ('act_docs','fix_docs'):\n            if key in tablet:tablet[key]=filter_docs(db,u,tablet[key])\n        for g in data.get('igdi',[]):\n            g['files']=filter_docs(db,u,g.get('files'))\n        for section in ('third','approvals','related_sd'):\n            entries=data.get(section) or []\n            if isinstance(entries,dict):entries=entries.get('rows',[])\n            for row in entries:\n                if isinstance(row,dict) and 'files' in row:row['files']=filter_docs(db,u,row['files'])\n    if name=='object_files':\n        o=db.get(Object,k['oid'])\n        data['writable_types']=types_for(u,o)\n        data['can_template']=bool(allowed(u,o)) and not own_only(u)\n        data['can_handover']='handover' in allowed(u,o)\n        if own_only(u) or not p.get('money'):data['g']=[]\n    if name in ('docs_list','docs_upload','stage_soglas'):\n        st=db.get(Stage,k['sid'])\n        data['can_upload']=st.type.code in allowed(u,st.object)\n        data['can_money']=bool(p.get('money') and data['can_upload'])\n        if not p.get('money'):data['pay']=None\n        data['docs']=filter_docs(db,u,data.get('docs'))\n    if name in ('tablets_all','igdi_all'):\n        for row in data['rows']:\n            for key in list(row):\n                if key.endswith('_docs') or key in ('files','paydocs'):row[key]=filter_docs(db,u,row.get(key))\n        if not p.get('upload') or own_only(u) or {'approvals','stages'} & set(u.ro_flags or []):data['can_edit_payment']=False\n    return data\n\ndef install(route):\n    dep=route.dependant\n    original=dep.call\n    name=original.__name__\n    def sync(**kwargs):\n        token=scope.set(before(name,kwargs))\n        try:return after(name,kwargs,original(**kwargs))\n        finally:scope.reset(token)\n    async def api(**kwargs):\n        token=scope.set(before(name,kwargs))\n        try:return after(name,kwargs,await original(**kwargs))\n        finally:scope.reset(token)\n    dep.call=api if inspect.iscoroutinefunction(original) else sync\nfor route in app.routes:\n    if getattr(route,'path','').startswith('/api/') and hasattr(route,'dependant'):\n        install(route)\n")
    py.runPython("import file_access")
    py.runPython("object_versions.paths.update({'field':'Геодезия/Поле','asbuilt-field':'Геодезия/Исполнительная съёмка/Поле'})")
    py.FS.writeFile("/home/pyodide/upload_routes.py","\"\"\"Demo 2 file destinations. Correspond to workbook 03, tabs Папки / Вкладки и этапы.\"\"\"\nfrom contextvars import ContextVar\nfrom app import files as fs\nfrom app.main import app\nimport object_versions as ov\nimport file_access as access\n\ntablets = 'Геодезия/Планшеты'\nrequest = tablets + '/Заявление'\nreceived = tablets + '/Планшеты'\nfixed = tablets + '/Корректировка'\nsurvey = 'Геодезия/Исполнительная съёмка/'\ndesk = 'Геодезия/Камералка'\nold = 'Геодезия/Коммуникации'\nby_form = {'Полученные планшеты':received, 'Счёт':request, 'Акт размещения':received,\n           'Заявка на планшеты':request, 'Правленый планшет':fixed}\nby_column = {'req':request,'inv':request,'tab':received,'fix':fixed,'act':received,'reg':received}\nov.STAGES.update(zayavka=request, planshet=received, communications=desk)\nov.paths.update(ov.STAGES)\nov.paths.update({'Планшеты':received, 'ИС':survey+'Итог','ИС ДГРиА':survey+'Итог',\n                 'asbuilt-field':survey+'Поле','asbuilt-desk':survey+'Камералка',\n                 'asbuilt-gis':survey+'Итог','asbuilt-arch':survey+'Итог'})\n\n# Preserve the numeric document type indices used by upload and permissions.\ngeo=next(x for x in fs.TEMPLATE if x.name=='Геодезия')\ngeo.children[:]=[x for x in geo.children if x.path!=old]\ndef ensure(path):\n    children=fs.TEMPLATE\n    prefix=[]\n    for name in path.split('/'):\n        prefix.append(name)\n        slot=next((x for x in children if x.name==name),None)\n        if slot is None:\n            slot=fs.Slot('/'.join(prefix),name,[name.lower()],[])\n            children.append(slot)\n        children=slot.children\nfor folder in [request,received,fixed,survey+'Поле',survey+'Камералка',survey+'Итог',ov.paths['measure'],ov.paths['project-boundary'],ov.paths['correction']]:\n    ensure(folder)\nfor doc in fs.DOC_TYPES:\n    if doc['slot']==tablets:\n        doc['slot']=request if doc['tag']=='заявка' else received\n    if doc['slot']==old:doc['slot']=desk\n# Column-specific paths must stay request-local even for simultaneous uploads.\ndestination=ContextVar('tablet_destination',default=request)\noriginal_target=fs.target_dir\ndef target(base,slot_path):\n    if slot_path==tablets:slot_path=destination.get()\n    return original_target(base,desk if slot_path==old else slot_path)\nfs.target_dir=target\ndef install(route):\n    original=route.dependant.call\n    async def upload(**values):\n        token=destination.set(by_column.get(values.get('what'),request))\n        try:return await original(**values)\n        finally:destination.reset(token)\n    route.dependant.call=upload\nfor route in app.routes:\n    if getattr(route,'name','')=='tablets_files_upload':install(route)\n")
    py.runPython("import upload_routes")
    window.demoFolderPaths=JSON.parse(py.runPython('__import__("json").dumps(object_versions.paths)'))
window.saveObjectFiles=async (id,kind,label,files)=>{
  if(!id)throw Error('Для сохранения файла выберите объект')
  const body=new FormData()
  for(const file of files)body.append('files',file)
  const res=await fetch('/api/objects/'+Number(id)+'/stage-versions?'+new URLSearchParams({kind,label}),{method:'POST',body})
  const data=await res.json()
  if(!res.ok)throw Error(typeof data.detail==='string'?data.detail:'Не удалось сохранить файлы объекта')
  window.dispatchEvent(new Event('boundary-files-updated'))
  return data
}
window.saveObjectExport=async(rows,data,name)=>{
  const ids=new Set(rows.map(r=>r.object_id))
  if(window.demoFileUser?.fileStages?.includes("register")&&(!name.toLowerCase().endsWith(".pdf")||window.demoFileUser.perms.money)&&ids.size===1&&rows[0].object_id)await window.saveObjectFiles(rows[0].object_id,'register','Комплект',[new File([data],name)])
  return data
}

    // object-versions-end
    py.FS.writeFile("/home/pyodide/field_gallery.py","\"\"\"Only files from the current demo object's two field folders.\"\"\"\nfrom pathlib import Path\nfrom fastapi import Depends, HTTPException\nfrom app.main import app, get_db, need, visible_object\nimport file_access as access\nimport object_versions as ov\n\n@app.post('/api/objects/{oid}/remove-field-photos')\ndef remove_field_photos(oid: int, kind: str, names: list[str], db=Depends(get_db), user=Depends(need('upload'))):\n    obj = visible_object(db, oid, user)\n    if kind not in ('field', 'asbuilt-field') or kind not in access.allowed(user, obj):\n        access.deny()\n    if not names:\n        raise HTTPException(400, 'Выберите снимки')\n    base = ov.folder(obj)\n    root = base / ov.paths[kind]\n    files = {}\n    for name in names:\n        if not name or Path(name).name != name or '\\\\' in name or '\\x00' in name:\n            access.deny()\n        path = root / name\n        rel = path.relative_to(base).as_posix()\n        if path.suffix.lower()[1:] not in 'jpg jpeg jpe jfif heic heif webp png avif gif bmp tif tiff dng'.split():\n            access.deny()\n        if not access.read_path(db, user, obj, rel) or path.is_symlink():\n            access.deny()\n        if not path.is_file():\n            raise HTTPException(404, 'Снимок уже удалён. Обновите список.')\n        files[rel] = path\n    for rel, path in files.items():\n        path.unlink()\n        access.labels.pop((oid, rel), None)\n    return {'removed': len(files)}\n")
    py.runPython("import field_gallery")
    py.FS.writeFile("/home/pyodide/company_scope.py","\"\"\"Second demo only. A company selection narrows list responses after normal authorization.\"\"\"\nfrom contextvars import ContextVar\nfrom sqlalchemy import event\nfrom sqlalchemy.orm import with_loader_criteria\nfrom app.models import Object, Contract\nfrom app.main import app\nfrom app import files as fs\nimport bridge, object_versions as ov\n\nfirms = {'st':'ООО «Стройтех»','sga':'ООО «СГА»'}\nselected = ContextVar('company_filter', default=None)\n\nasync def handle(method, path, query, headers, body, company):\n    token = selected.set(firms.get(company) if method == 'GET' else None)\n    try:\n        return await bridge.handle(method, path, query, headers, body)\n    finally:\n        selected.reset(token)\n\n# The destination is derived from the object's current contract, never from a UI filter.\nprevious = ov._folder\ndef destination(obj):\n    old = previous(obj)\n    name = obj.contract.firm\n    return fs.WRITE_ROOT / (fs.clean(name) if name else 'Без фирмы') / old.relative_to(fs.WRITE_ROOT)\nov._folder = destination\n\ndef install(route):\n    dep = route.dependant\n    original = dep.call\n    path = route.path\n    def scoped(**kw):\n        db = kw['db']\n        firm = selected.get()\n        if path.startswith('/api/objects/'):\n            data = original(**kw)\n            data['owner_company'] = db.get(Object,data['id']).contract.firm\n            return data\n        if not firm:\n            return original(**kw)\n        if path == '/api/control':\n            # Narrow the input before calculating totals and staff workloads.\n            def limit(state):\n                if state.is_select and not state.is_relationship_load:\n                    state.statement = state.statement.options(with_loader_criteria(Object, Object.contract.has(Contract.firm == firm)))\n            event.listen(db,'do_orm_execute',limit)\n            try:\n                return original(**kw)\n            finally:\n                event.remove(db,'do_orm_execute',limit)\n        data = original(**kw)\n        ids = {i for i, in db.query(Object.id).join(Object.contract).filter(Contract.firm==firm)}\n        if path == '/api/map':\n            for key in ('contours','boundaries'):\n                data[key] = [r for r in data[key] if r.get('oid') in ids]\n        elif path == '/api/measurements':\n            return [r for r in data if (r.get('object') or {}).get('id') in ids]\n        elif isinstance(data,list):\n            return [r for r in data if r.get('id') in ids]\n        else:\n            data['rows'] = [r for r in data['rows'] if r.get('object_id') in ids]\n        return data\n    dep.call = scoped\n\nfor route in app.routes:\n    if 'GET' not in (getattr(route,'methods',None) or set()):continue\n    if route.path in ('/api/objects','/api/pipeline','/api/control','/api/inst','/api/igdi','/api/tablets','/api/measurements','/api/map') or (route.path.startswith('/api/objects/{') and route.path.endswith('}') and route.path.count('/')==3):\n        install(route)\n")
    py.runPython("import company_scope")
    py.FS.writeFile("/home/pyodide/excel_policy.py","\"\"\"Local demo ACLs. Never change the working roles, firm, or the database.\"\"\"\nimport json,re,zipfile,io\nfrom pathlib import Path\nimport file_access as fa\nfrom app import auth\nfrom app.models import Object\nfrom app.main import app\n\ndef unpack(content):\n    with zipfile.ZipFile(io.BytesIO(bytes(content))) as archive:\n        def read(name):\n            item=archive.getinfo(name)\n            if item.file_size>8_000_000:raise ValueError('Sheet too large')\n            text=archive.read(item).decode('utf-8-sig')\n            if '<!DOCTYPE' in text or '<!ENTITY' in text:raise ValueError('Invalid XML')\n            return text\n        return json.dumps([read('xl/workbook.xml'),read('xl/_rels/workbook.xml.rels'),read('xl/sharedStrings.xml') if 'xl/sharedStrings.xml' in archive.namelist() else ''])\ndef sheet(content,filename):\n    if not re.fullmatch(r'xl/worksheets/sheet\\d+\\.xml',filename):raise ValueError('Invalid worksheet')\n    with zipfile.ZipFile(io.BytesIO(bytes(content))) as archive:\n        if archive.getinfo(filename).file_size>8_000_000:raise ValueError('Sheet too large')\n        return archive.read(filename).decode('utf-8-sig')\n\nmatrix={}\ndepartments={}\nbase_me=auth.me\ndef excel_me(u):\n    profile=fa.original_me(u)\n    departments[u.id]=(profile.get('department') or '').strip().casefold()\n    return {**profile,'fileStages':sorted(fa.grants(u))}\nauth.me=excel_me\ndef set_rules(raw):\n    global matrix\n    matrix=json.loads(raw)\ndef rules(u):\n    if not matrix:return None\n    if u.role in ('designer','operator') or u.login=='demo_operator':\n        department=departments.get(u.id,'')\n        if u.role=='designer' and department=='проектирование вг':return matrix['designer_vg']\n        if department=='пто':return matrix['pto']\n    return matrix.get(u.login) or matrix.get(u.role)\ncodes='zayavka planshet field kameral igdi_soglas communications report registration project land third_party ishodnye cust_soglas inst_soglas related freelance vg_project vg_customer assign handover closing project-boundary flow measure letter register Планшеты ИГДИ ИС ИС_ДГРиА asbuilt-field asbuilt-desk asbuilt-gis asbuilt-arch correction vg_inputs vg_request vg_waybill vg_send vg_pto vg_pmz vg_sd vg_correction vg_vendor vg_avr extra'.split()\nstage_ids={k.replace('_ДГРиА',' ДГРиА'):i for i,k in enumerate(codes,34)}\ndef section(idx):\n    if idx in range(62,68):return 8\n    if idx in range(35,42) or idx in (56,58,59,60,61):return 7\n    return 6\ndef permit(u,o,idx,action=0):\n    table=rules(u)\n    if not table:return not matrix\n    row=table[idx-6]\n    if row[0]!='Да':return False\n    if o and any(t in ('Вся фирма','Свой отдел','Назначенные','Уточнить') for t in row[4:]):\n        firm=o.contract.firm or ''\n        scope=row[5 if firm in ('ООО «СГА»','ООО «СтройГазАльянс»') else 4]\n        if scope=='Уточнить':return False\n        if scope in ('Вся фирма','Свой отдел') and (not u.firm or u.firm!=firm):return False\n        if scope=='Назначенные' and not fa.assigned(u,o):return False\n    flag=row[action]\n    if flag=='По назначению':return bool(o and fa.assigned(u,o))\n    return flag=='Да' or (action>0 and flag=='—' and idx<34)\ndef can(u,o,stage,action):\n    if not matrix:return True\n    idx=stage_ids.get(stage)\n    if not idx:return False\n    card=section(idx)\n    # Tab, card and stage must all permit the operation.\n    return all(permit(u,o,i,action) for i in (card+3,card,idx))\noriginal_grants=fa.grants\ndef grant(u,o=None):\n    base=original_grants(u,o)\n    return {s for s in base if can(u,o,s,1)} if matrix else base\nfa.grants=grant\n\ndef previous(o,rel):\n    path=fa.fs.write_folder(o)/rel\n    match=re.fullmatch(r'(.+)_v(\\d+)',path.stem)\n    if not match:return False\n    series=lambda s:re.sub(r'_\\d\\d\\.\\d\\d\\.\\d{4}$','',s).casefold()\n    return any(m and series(m[1])==series(match[1]) and int(m[2])>int(match[2])\n        for f in path.parent.glob('*') if f.suffix.lower()==path.suffix.lower()\n        for m in [re.fullmatch(r'(.+)_v(\\d+)',f.stem)])\noriginal_read=fa.read_path\ndef read(db,u,o,rel):\n    if not original_read(db,u,o,rel):return False\n    if not matrix:return True\n    if rel.startswith('Задачи/'):return permit(u,o,17,2)\n    kind=fa.labels.get((o.id,rel),(None,False))[0]\n    if not kind:return False\n    return can(u,o,kind,2) and (can(u,o,kind,3) or not previous(o,rel))\nfa.read_path=read\noriginal_doc=fa.doc_read\ndef doc(u,o,d):\n    if not original_doc(u,o,d):return False\n    if not matrix:return True\n    return can(u,o,d.stage,2) and (can(u,o,d.stage,3) or not previous(o,d.path))\nfa.doc_read=doc\noriginal_before=fa.before\ndef before(name,k):\n    ctx=original_before(name,k)\n    if not matrix or not ctx:return ctx\n    db,u,o,stage,money=ctx\n    if stage and not can(u,o,stage,1):fa.deny()\n    if name=='upload' and not stage:fa.deny()\n    if name in ('object_card','object_files','download_zip','download','make_folder','handover') and 'oid' in k:\n        obj=o or db.get(Object,k['oid'])\n        if not obj or not any(permit(u,obj,i) and permit(u,obj,i+3) for i in (6,7,8)):fa.deny()\n    if name=='handover' and not all(can(u,o,s,2) for s in ('project','report')):fa.deny()\n    return ctx\nfa.before=before\noriginal_after=fa.after\ndef after(name,k,data):\n    data=original_after(name,k,data)\n    u=k.get('user')\n    if matrix and u and name=='object_card':\n        o=k['db'].get(Object,k['oid'])\n        data['stages']=[s for s in data['stages'] if can(u,o,s['type'],0)]\n        if not can(u,o,'project-boundary',2) and data.get('zayavka'):data['zayavka']['boundary']=None\n    return data\nfa.after=after\n\ndef wrap(route):\n    orig=route.dependant.call\n    key=route.path\n    def scoped(**kw):\n        items=orig(**kw)\n        if not matrix:return items\n        u=kw['user']\n        idx={'/api/objects':10 if kw.get('dept')=='geo' else 9 if kw.get('dept') else 11,\n             '/api/igdi':12,'/api/tablets':13,'/api/measurements':14,'/api/map':19,\n             '/api/inst':20,'/api/pipeline':21,'/api/control':22}[key]\n        db=kw['db']\n        if not permit(u,None,idx):fa.deny()\n        if idx==22 or not any(t in ('Вся фирма','Свой отдел','Назначенные','Уточнить') for t in rules(u)[idx-6][4:]):return items\n        def ok(oid):\n            if not oid:return permit(u,None,idx) and all(t not in ('Вся фирма','Свой отдел','Назначенные','Уточнить') for t in rules(u)[idx-6][4:])\n            obj=db.get(Object,oid)\n            return obj and permit(u,obj,idx)\n        if idx==19:\n            for field in ('contours','boundaries'):items[field]=[x for x in items[field] if ok(x.get('oid'))]\n        elif idx==14:items=[x for x in items if ok((x.get('object') or {}).get('id'))]\n        elif isinstance(items,list):items=[x for x in items if ok(x['id'])]\n        else:items['rows']=[x for x in items['rows'] if ok(x.get('object_id'))]\n        return items\n    route.dependant.call=scoped\nfor route in app.routes:\n    if 'GET' in (getattr(route,'methods',None) or set()) and route.path in ('/api/objects','/api/igdi','/api/tablets','/api/measurements','/api/map','/api/inst','/api/pipeline','/api/control'):\n        wrap(route)\n")
    py.runPython("import excel_policy")
    handle = py.globals.get("company_scope").handle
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
    bar.hidden = true
    retry.hidden = false
    loader.querySelector('.box').insertAdjacentHTML('beforeend',
      '<p class="err" role="alert"></p><p>Обновите страницу. Нужен современный браузер (Chrome, Edge, Firefox, Safari).</p>')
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
// Called from inside the demo bootstrap. The selected file is read locally, never submitted.
const xl=window.demoXL={rules:null,revision:0,waiting:false}
const xlTabs={'objects/proekt':9,'objects/geo':10,'igdi/survey':11,igdi:12,'igdi/tablets':13,measurements:14,profile:15,staff:16,tasks:17,chat:18,map:19,inst:20,pipeline:21,control:22,contracts:23,pay:24,firms:25,firm:25,contacts:26,users:27,report:28,departments:29,act:30,proekt:30,docs:30,'igdi/settings':31,mine:32,feedback:33}
const xlRoles=['geodesist','approvals','designer','designer_vg','operator','land','land_manager','pto','accountant','manager','admin','viewer','dept_admin','contractor']
function xlRows(){
 const u=window.demoFileUser,d=u?.department?.trim().toLowerCase()
 if(u?.role==='designer'&&d==='проектирование вг')return xl.rules?.designer_vg
 if((u?.role==='operator'||u?.login==='demo_operator')&&d==='пто')return xl.rules?.pto
 return xl.rules&&(xl.rules[u?.login]||xl.rules[u?.role])
}
function xlAllowed(i,action=0){
 if(!xl.rules||!i)return true
 const r=xlRows()?.[i-6]
 return !!r&&r[0]==='Да'&&(!action||r[action]==='Да'||r[action]==='—')
}
xl.allowed=xlAllowed
xl.page=path=>{
 const normal=path.replace(/^#\//,'').split('?')[0],first=normal.split('/')[0]
 if(first==='object'){
  const d=new URLSearchParams(path.split('?')[1]).get('d'),i=d==='geo'?7:d==='survey'?8:6
  return xlAllowed(i)&&xlAllowed(i+3)
 }
 return xlAllowed(xlTabs[normal]||xlTabs[first])
}
function xlDisplay(){
 for(const a of document.querySelectorAll('header.top nav a[href^="#/"],.phone-dock a[href^="#/"]')){
  a.classList.toggle('xl-denied',!xl.page(a.getAttribute('href')))
 }
}
const xlObserver=new MutationObserver(xlDisplay)
xlObserver.observe(document.body||document.documentElement,{childList:true,subtree:true})
function xlXml(s){
 if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error()
 const d=new DOMParser().parseFromString(s,'application/xml')
 if(d.querySelector('parsererror'))throw Error()
 return d
}
function xlParse(bytes){
 const lib=py.globals.get('excel_policy'),input=py.toPy(bytes)
 try{
 const [book,rels,strings]=JSON.parse(lib.unpack(input))
 const target=[...xlXml(book).getElementsByTagName('sheet')].find(x=>x.getAttribute('name')==='Общие права')
 const id=target.getAttribute('r:id')
 const filename=[...xlXml(rels).getElementsByTagName('Relationship')].find(x=>x.getAttribute('Id')===id).getAttribute('Target')
 const doc=xlXml(lib.sheet(input,filename.startsWith('/')?filename.slice(1):'xl/'+filename))
 const ss=strings?[...xlXml(strings).getElementsByTagName('si')].map(x=>x.textContent):[]
 const byRole={},seen=new Set()
 for(const row of doc.getElementsByTagName('row')){
  if(+row.getAttribute('r')<6)continue
  const cells={}
  for(const c of row.getElementsByTagName('c')){
   const col=c.getAttribute('r').replace(/\d/g,'')
   const v=c.getElementsByTagName('v')[0]?.textContent
   cells[col]=(c.getAttribute('t')==='s'?ss[+v]:c.getAttribute('t')==='inlineStr'?c.textContent:v)?.trim()
  }
  if(!cells.B)continue
  const n=Number(cells.B)-10001,role=xlRoles[Math.floor(n/74)]
  if(!role||!Number.isInteger(n)||seen.has(n))throw Error()
  const values='GHIJKL'.split('').map(k=>cells[k])
  if(!values.every((v,i)=>(i<4?['Да','Нет','По назначению','Уточнить','—']:['По объекту','Вся фирма','Свой отдел','Обе фирмы','Назначенные','Участники','Личные','Уточнить','—']).includes(v)))throw Error()
  if(values[0]!=='Да')values.fill('Нет',1,4)
  ;(byRole[role]??=[])[n%74]=values
  seen.add(n)
 }
 if(seen.size!==1036)throw Error()
 byRole.demo_operator=byRole.operator
 return byRole
 }finally{input.destroy?.();lib.destroy?.()}
}
let xlHandle,xlStamp='',xlEpoch=0,xlBusy=false,xlStatus='Книга не подключена'
// Optional read-only file handle. No workbook bytes or demo records in IndexedDB.
function xlStorage(action,handle){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('uchet-variant-2-excel',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('link')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   try{
    const tx=db.transaction('link',action==='get'?'readonly':'readwrite')
    const store=tx.objectStore('link')
    const result=action==='put'?store.put(handle,'selected'):store[action]('selected')
    tx.oncomplete=()=>resolve(result.result)
    tx.onabort=()=>reject(tx.error)
   }catch(err){reject(err)}finally{db.close()}
  }
 })
}
let xlSaved=null
async function xlRestore(){
 try{
  const h=await xlStorage('get')
  if(!h||xlHandle||xlEpoch)return
  xlSaved=h
  if(await h.queryPermission({mode:'read'})!=='granted'){
   xlNote('Нажмите «Разрешить чтение», чтобы возобновить связь с книгой.')
   return
  }
  if(!xlEpoch){xlHandle=h;await xlPoll(true)}
 }catch{}
}
function xlNote(text){
 xlStatus=text
 for(const el of document.querySelectorAll('.xl-note'))el.textContent=text
 for(const el of document.querySelectorAll('.xl-cut'))el.hidden=!xlHandle&&!xl.rules&&!xlSaved
 for(const el of document.querySelectorAll('.xl-resume'))el.hidden=!xlSaved||!!xlHandle
 for(const el of document.querySelectorAll('.xl-save'))el.checked=!!xlSaved
 for(const el of document.querySelectorAll('.xl-link'))el.textContent=text.includes('Не удалось')?'Проверить связь с Excel':xl.rules?'Права из Excel ✓':xlSaved?'Разрешить чтение Excel':'Права из Excel'
}
async function xlApply(data){
 const policy=py.globals.get('excel_policy')
 try{policy.set_rules(JSON.stringify(data||{}))}finally{policy.destroy()}
 xl.rules=data
 xl.revision++
 if(window.demoFileUser){
  const me=await fetch('/api/me')
  if(me.ok)window.demoFileUser=await me.json()
 }
 window.dispatchEvent(new Event('demo-xl'))
 xlDisplay()
}
async function xlPoll(force=false){
 if(!xlHandle||xlBusy)return
 xlBusy=true
 const epoch=xlEpoch
 try{
  const file=await xlHandle.getFile()
  const stamp=file.lastModified+'-'+file.size
  if(!force&&stamp===xlStamp)return
  if(file.size>5e6||!file.name.toLowerCase().endsWith('.xlsx'))throw Error()
  const data=new Uint8Array(await file.arrayBuffer())
  await ready
  if(epoch!==xlEpoch)return
  const rules=xlParse(data)
  if(!xl.rules||JSON.stringify(rules)!==JSON.stringify(xl.rules))await xlApply(rules)
  xlStamp=stamp
  xlNote((xlHandle.once?'Разовая копия':'Автосвязь')+' · обе фирмы · обновлено '+new Date().toLocaleTimeString('ru-RU'))
 }catch(err){
  if(epoch===xlEpoch){
   xlStamp=''
   xlNote('Не удалось прочитать книгу. '+(xl.rules?'Действует последняя проверенная версия. ':'')+'Проверьте файл и подключите его снова.')
  }
 }finally{xlBusy=false}
}
function xlBind(panel){
 panel.innerHTML='<summary class="xl-link">Права из Excel</summary><div class="xl-inner"><strong>01 Права доступа.xlsx</strong><span>Выберите книгу на этом компьютере. Правьте лист «Общие права» и сохраняйте в Excel. При изменении правил открытый раздел обновится. После перезагрузки подключите книгу снова.</span><span class="xl-note" role="status"></span><button type="button" class="xl-select">Подключить книгу</button><button type="button" class="xl-cut" hidden>Отключить</button></div>'
 const choose=panel.querySelector('.xl-select')
 const caption=panel.querySelector('.xl-inner span')
 caption.textContent='Сохраните изменения на листе «Общие права». Демо проверяет книгу каждые 3 секунды в открытой вкладке. Раздел обновится, несохранённый ввод может сброситься. Права ограничены возможностями роли.'
 if(window.showOpenFilePicker){
  caption.insertAdjacentHTML('afterend','<label><input class="xl-save" type="checkbox"> Запомнить файл на этом компьютере при подключении</label><button class="xl-resume" type="button" hidden>Разрешить чтение</button>')
  panel.querySelector('.xl-resume').onclick=async()=>{
   try{if(await xlSaved.requestPermission({mode:'read'})==='granted')use(xlSaved)}
   catch{xlNote('Не удалось возобновить связь. Выберите книгу снова.')}
  }
 }
 const use=h=>{xlEpoch++;xlHandle=h;xlStamp='';xlNote('Проверяем книгу…');xlPoll(true)}
 if(!window.showOpenFilePicker)choose.textContent='Выбрать файл один раз'
 choose.onclick=async()=>{
  try{
   if(window.showOpenFilePicker){
    const remember=panel.querySelector('.xl-save').checked
    const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Excel',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]})
    xlSaved=null
    try{if(remember){await xlStorage('put',handle);xlSaved=handle}else await xlStorage('delete')}catch{}
    use(handle)
   }else{
    const input=document.createElement('input');input.type='file';input.accept='.xlsx'
    input.onchange=()=>{const f=input.files[0];if(f)use({once:true,getFile:async()=>f})}
    input.click()
   }
  }catch(e){if(e.name!=='AbortError')xlNote('Браузер не разрешил чтение. Откройте демо в Chrome или Edge на ПК.')}
 }
 panel.querySelector('.xl-cut').onclick=async()=>{xlEpoch++;xlHandle=null;xlSaved=null;xlStamp='';await xlStorage('delete').catch(()=>{});await ready;await xlApply(null);xlNote('Книга отключена. Действуют стандартные права демо.')}
 xlNote(xlStatus)
}
setInterval(()=>{if(!document.hidden&&!xlHandle?.once)xlPoll()},3000)
ready.then(xlRestore).catch(()=>{})
window.addEventListener('focus',()=>xlPoll())
document.addEventListener('visibilitychange',()=>{if(!document.hidden)xlPoll()})
function xlBlocked(path,method){
 if(!xl.rules||!window.demoFileUser)return false
 const part=path.split('/')[2],id=({staff:16,tasks:17,'task-files':17,chat:18,'chat-files':18,contracts:23,contacts:26,firms:25,users:27,report:28,departments:29,feedback:33,tablets:13,igdi:12,inst:20,measurements:14,control:22,map:19,pipeline:21})[part]
 const action=/\/(task-files|chat-files)\/|\/files?\/\d+/.test(path)?2:method==='POST'&&/\/(files|messages|upload)$/.test(path)?1:0
 if(id&&!xlAllowed(id,action))return true
 if(/^\/api\/objects\/\d+$/.test(path)&&!xl.page(location.hash)&&location.hash.startsWith('#/object/'))return true
 return false
}

xl.bind=xlBind;
  window.fetch = async (input, init) => {
    const target = apiPath(input instanceof Request ? input.url : String(input))
    if (!target) return realFetch(input, init)
    await ready
    const req = new Request(new URL(input instanceof Request ? input.url : String(input), location.href), init)
    if(xlBlocked(target.path,req.method))return new Response(JSON.stringify({detail:"Нет доступа по правилам Excel"}),{status:403,headers:{"Content-Type":"application/json"}})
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
    const page=location.hash.slice(2).split('?')[0].split('/')
    const lists={objects:['objects'],map:['map','objects'],control:['control'],pipeline:['pipeline'],measurements:['measurements','objects'],inst:['inst'],igdi:page[1]==='survey'?['objects']:page[1]==='tablets'?['tablets']:page[1]?[]:['igdi']}
    const filter=(lists[page[0]||'objects']||[]).includes(target.path.slice(5)) && window.demoFileUser?.role!=='contractor' && window.demoFileUser?.perms?.see==='all'
    const res = await handle(req.method, target.path, target.query, py.toPy(headers), py.toPy(body), filter?window.demoCompany||'all':'all')
    const [status, hdrs, data] = res.toJs()
    if(status===200 && ["/api/login","/api/me"].includes(target.path))window.demoFileUser=JSON.parse(new TextDecoder().decode(data))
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
      '<b>demo2026</b></button> · настройки отделов сохраняются в браузере, остальные изменения временные<button type="button" class="reset">Сбросить</button>'
    b.title = 'Другие роли (пароль тот же): demo_ruk, demo_geo, demo_buh, demo_podr, demo_admotd, demo_proekt, ' +
      'demo_zem_ruk, demo_zem, demo_view, demo_operator'
    b.querySelector('.fill').onclick = () => { // заполнить поля формы входа (React: через родной setter + событие input)
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const fill = (el, v) => { if (el) { set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) } }
      fill(document.querySelector('.login input[autocomplete="username"]'), 'demo_admin')
      fill(document.querySelector('.login input[type="password"], .login input[autocomplete="current-password"]'), 'demo2026')
      const btn = document.querySelector('.login button.primary')
      if (btn) btn.focus()
    }
    b.querySelector('.reset').onclick = () => {
      if (!confirm('Сбросить временные изменения? Настройки отделов останутся в этом браузере.')) return
      window.resetDemo()
    }
    document.body.appendChild(b);const link=document.createElement("details");link.className="xl-panel";b.append(link);xlBind(link)
  }
})()
