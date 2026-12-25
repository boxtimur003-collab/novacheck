'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const make = (tag, cls, text) => {const e=document.createElement(tag); if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
  const stages = new Map([[0,'Не начато'],[25,'В работе'],[50,'Исходники проверены'],[75,'Проверки пройдены'],[100,'Этап завершён']]);
  const groups = new Map([['active','Активные проекты'],['waiting','Ожидают материалы'],['paused','На паузе']]);
  const tones = new Set(['blue','violet','teal','amber']);
  const fmt = new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Moscow'});
  const clock = new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Moscow'});
  let projects = [], filter='all', lastRaw='', lastDate=0, pending=false, timer, delay=15000;
  const opened = new Map();
  function valid(data){
    return data&&Number.isFinite(Date.parse(data.updatedAt))&&Array.isArray(data.projects)&&data.projects.length<=20&&new Set(data.projects.map(p=>p.id)).size===data.projects.length&&data.projects.every(p=>p&&/^[a-z0-9-]{1,30}$/.test(p.id)&&['name','mark','label','summary','next'].every(k=>typeof p[k]==='string'&&p[k].length<=500)&&groups.has(p.status)&&tones.has(p.tone)&&Array.isArray(p.facts)&&p.facts.length<=20&&p.facts.every(s=>typeof s==='string'&&s.length<=1000)&&Array.isArray(p.tasks)&&p.tasks.length<=50&&p.tasks.every(t=>t&&typeof t.name==='string'&&t.name.length<=200&&typeof t.detail==='string'&&t.detail.length<=1000&&stages.has(t.stage)));
  }
  function progress(tasks){return tasks.length ? Math.round(tasks.reduce((s,t)=>s+t.stage,0)/tasks.length) : null;}
  function bar(value,label) {const track=make('div','progress-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(value));const fill=make('div','progress-fill');fill.style.width=value+'%';track.append(fill);return track;}
  function project(p){
    const card=make('article',`project-card tone-${p.tone}`);card.dataset.project=p.id;
    const head=make('div','project-head'), icon=make('div','project-icon',p.mark), titles=make('div','project-titles');
    icon.setAttribute('aria-hidden','true');titles.append(make('h3','',p.name),make('span','project-badge status-'+p.status,p.label));head.append(icon,titles);
    card.append(head,make('p','project-summary',p.summary));
    const value=progress(p.tasks);
    if(value!==null){const meter=make('div','project-meter'),label=make('div','meter-label');label.append(make('span','','По этапам'),make('strong','',value+'%'));meter.append(label,bar(value,`Прогресс ${p.name}`),make('span','meter-sub',`${p.tasks.length} задач · ${p.tasks.filter(t=>t.stage===100).length} завершённых этапов`));card.append(meter);}
    else card.append(make('div','paused-meter','Без активной оценки прогресса'));
    const facts=make('ul','project-facts');p.facts.forEach(f=>facts.append(make('li','',f)));card.append(facts);
    const next=make('div','project-next');next.append(make('span','','Следующий шаг'),make('p','',p.next));card.append(next);
    if(p.tasks.length){const details=make('details','project-tasks'),summary=make('summary','',`Задачи и этапы · ${p.tasks.length}`);details.open=opened.has(p.id)?opened.get(p.id):false;details.addEventListener('toggle',()=>opened.set(p.id,details.open));details.append(summary);
      const list=make('ul','task-list');p.tasks.forEach(t=>{const row=make('li','task-row');const top=make('div','task-top');top.append(make('strong','',t.name),make('span','task-stage stage-'+t.stage,`${t.stage}% · ${stages.get(t.stage)}`));row.append(top,make('p','',t.detail),bar(t.stage,`Этап: ${t.name}`));list.append(row);});details.append(list);card.append(details);}
    return card;
  }
  function render(){
    for(const d of document.querySelectorAll('.project-tasks')){const p=d.closest('.project-card');if(p)opened.set(p.dataset.project,d.open);}
    const active=projects.filter(p=>p.status==='active'), allTasks=active.flatMap(p=>p.tasks), pct=progress(allTasks);
    $('overall-number').textContent=pct===null?'—':pct+'%';$('overall-ring').style.setProperty('--completion',(pct??0)+'%');$('overall-ring').setAttribute('aria-label',pct===null?'Нет оценки':'Общий прогресс активных проектов '+pct+' процентов');$('overall-ring').setAttribute('aria-valuenow',String(pct??0));
    $('active-count').textContent=String(active.length);$('task-count').textContent=String(allTasks.length);$('complete-count').textContent=String(allTasks.filter(t=>t.stage===100).length);
    const target=$('project-groups');target.replaceChildren();let visible=0;
    for(const [status,label] of groups){const items=projects.filter(p=>p.status===status&&(filter==='all'||filter===status));if(!items.length)continue;visible+=items.length;const section=make('section','project-group');const title=make('div','section-title');title.append(make('h2','',label),make('span','',status==='active'?'Учитываются в общем прогрессе':'Не учитываются в общем прогрессе'));const grid=make('div','project-grid');grid.append(...items.map(project));section.append(title,grid);target.append(section);}
    if(!visible)target.append(make('p','empty-message','Нет проектов в этой группе.'));
    $('project-found').textContent=`Показано ${visible} из ${projects.length}`;
  }
  function schedule(){clearTimeout(timer);if(!document.hidden)timer=setTimeout(load,delay);}
  async function load(){if(pending||document.hidden)return;pending=true;const c=new AbortController(),timeout=setTimeout(()=>c.abort(),10000);try{const url=new URL('./projects.json',location.href);url.searchParams.set('v',String(Date.now()));const r=await fetch(url,{cache:'no-store',signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);const raw=await r.text();if(raw.length>150000)throw Error('Large report');const data=JSON.parse(raw);if(!valid(data))throw Error('Bad report');const date=Date.parse(data.updatedAt);if(raw!==lastRaw&&date>=lastDate){projects=data.projects;lastRaw=raw;lastDate=date;$('projects-updated').dateTime=data.updatedAt;$('projects-updated').textContent=fmt.format(new Date(date))+' МСК';render();}$('project-refresh').textContent=`Проверено ${clock.format(new Date())} МСК · обновление каждые 15 с`;$('project-notice').hidden=true;delay=15000;}catch{$('project-refresh').textContent='Не удалось обновить отчёт';$('project-notice').hidden=false;$('project-notice').textContent=lastRaw?'Последний опубликованный отчёт сохранён. Повторим проверку.':'Отчёт ещё недоступен. Повторим проверку.';delay=Math.min(delay*2,120000);}finally{clearTimeout(timeout);pending=false;schedule();}}
  const tabIds=['overview-tab','browser-tab'];
  function show(view,focus=false,updateHash=false){const browser=view==='browser';for(const [id,active] of [['overview-tab',!browser],['browser-tab',browser]]) {const e=$(id);e.setAttribute('aria-selected',String(active));e.tabIndex=active?0:-1;if(active&&focus)e.focus();}$('overview-panel').hidden=browser;$('browser-panel').hidden=!browser;if(updateHash)history.replaceState(null,'',browser?'#browser':'#overview');}
  function selectFromHash(){show(['#browser','#team','#flow','#ideas','#checks'].includes(location.hash)?'browser':'overview');}
  tabIds.forEach((id,i)=>{$(id).addEventListener('click',()=>show(i?'browser':'overview',false,true));$(id).addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?1:1-i;show(n?'browser':'overview',true,true);});});
  for(const button of document.querySelectorAll('[data-project-filter]'))button.addEventListener('click',()=>{filter=button.dataset.projectFilter;for(const b of document.querySelectorAll('[data-project-filter]'))b.setAttribute('aria-pressed',String(b===button));render();});
  window.addEventListener('hashchange',selectFromHash);selectFromHash();document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else load();});load();
})();
