/* Schedule tab: team lists, considerations, limits, full-year generator, exports. */
'use strict';
(function () {
const ICON={
 lead:'<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>',
 guitar:'<path d="m20 4-6 6"/><circle cx="9" cy="15" r="5"/><circle cx="9" cy="15" r="1.5"/><path d="m18 2 4 4"/>',
 bass:'<path d="m21 3-8 8"/><path d="M13 11a5 5 0 1 0 0 0"/><circle cx="8.5" cy="15.5" r="4.5"/><path d="M6 15h5"/>',
 piano:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v8M12 5v8M16 5v8M8 13v6M12 13v6M16 13v6"/>',
 cajon:'<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="9" r="2.5"/>',
 singers:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14 20a4 4 0 0 1 7 0"/>',
 ushers:'<path d="M4 21V9l8-6 8 6v12"/><path d="M10 21v-6h4v6"/>',
 kids:'<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M8 11h8M9 21l3-6 3 6"/>',
 juniors:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 7h6"/>'
};
const ROLES=[
 {id:'lead',name:'Worship leader',n:1},{id:'guitar',name:'Guitarists',n:2},{id:'bass',name:'Bassist',n:1},
 {id:'piano',name:'Pianist',n:1},{id:'cajon',name:'Cajonist',n:1},{id:'singers',name:'Singers',n:3},{id:'ushers',name:'Ushers',n:2},
 {id:'kids',name:'Kids teachers',n:1},{id:'juniors',name:'Juniors teachers',n:1}];
const SAMPLE={lead:['Mark Reyes','Joy Santos','Daniel Cruz'],guitar:['Paolo Lim','Ben Torres','Grace Uy','Josh Navarro'],bass:['Ella Ramos','Carlo Dizon'],
 piano:['Hannah Go','Miguel Tan'],cajon:['Rico Bautista','Sam Villanueva'],singers:['Joy Santos','Anna Reyes','Kim Lopez','Bea Garcia','Leah Mendoza','Grace Uy'],
 ushers:['Tony Aquino','Rosa Flores','Jun Castillo','Mia Pascual'],
 kids:['Liza Ramos','Carmen Dela Cruz','Rey Santos','Kim Lopez'],juniors:['Nina Villa','Paul Mendoza','Ana Torres']};
const SAMPLE_RULES='Anna Reyes and Mark Reyes\nBen Torres and Kim Lopez';
const SLOTS=ROLES.reduce((a,r)=>a+r.n,0);
const key=d=>d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
let sample=false,roleLim={},limFilter='',limits={},defM=0,team={},rulesTxt='',year=2027,sched={},cur=0,month=0,rules=[],apart={},dirty=false,pins={},outs={};
// pins: slots set by hand ('day|role|slot'); outs: people who can't make a Sunday (day -> [names])
const isPin=(k,r,j)=>!!pins[k+'|'+r+'|'+j];
const isOut=(k,p)=>(outs[k]||[]).includes(p);

const parseNames=t=>[...new Set(t.split(/[\n,;]+/).map(x=>x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').replace(/\s+/g,' ').trim()).filter(Boolean))];
// considerations: names on one line are never put on the same Sunday
function parseRules(t){const groups=[];t.split('\n').forEach(line=>{const g=[...new Set(line.split(/\s*(?:,|;|&|\+|\/|\s+and\s+)\s*/i).map(x=>x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').replace(/\s+/g,' ').trim()).filter(Boolean))];if(g.length>1)groups.push(g)});return groups}
function setRules(t){rulesTxt=t;rules=parseRules(t);apart={};rules.forEach(g=>g.forEach(a=>g.forEach(b=>{if(a.toLowerCase()!==b.toLowerCase())(apart[a.toLowerCase()]=apart[a.toLowerCase()]||new Set()).add(b.toLowerCase())})))}
const kept=(p,q)=>!!(apart[p.toLowerCase()]&&apart[p.toLowerCase()].has(q.toLowerCase()));
const clashWith=(p,on)=>[...on].find(q=>q!==p&&kept(p,q));
const ruleText=g=>g.join(' & ');
function sundays(y){const out=[],d=new Date(y,0,1);while(d.getDay())d.setDate(d.getDate()+1);while(d.getFullYear()===y){out.push(new Date(d));d.setDate(d.getDate()+7)}return out}
let DATES=sundays(year);

function save(){store(KEYS.schedule,{team,rulesTxt,year,sched,limits,defM,roleLim,sample,pins,outs})}

const limM=p=>+((limits[p]||{}).m||defM)||Infinity;
const limY=p=>+((limits[p]||{}).y||0)||Infinity;
const rmonKey=(r,p,d)=>r+'|'+p+'|'+d.getMonth();
const atLimit=(p,d,T,r)=>(T.mon[p+'|'+d.getMonth()]||0)>=limM(p)||(T.tot[p]||0)>=limY(p)||(!!r&&!!roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>=roleLim[r]);
// tallies from the whole year, optionally skipping one Sunday
function tallies(skip){const tot={},byRole={},wk={},mon={},rmon={};DATES.forEach((d,i)=>{const k=key(d);if(k===skip||!sched[k])return;for(const r in sched[k])for(const p of sched[k][r]){if(!p)continue;tot[p]=(tot[p]||0)+1;byRole[r+'|'+p]=(byRole[r+'|'+p]||0)+1;(wk[p]=wk[p]||new Set()).add(i);mon[p+'|'+d.getMonth()]=(mon[p+'|'+d.getMonth()]||0)+1;rmon[rmonKey(r,p,d)]=(rmon[rmonKey(r,p,d)]||0)+1}});return {tot,byRole,wk,mon,rmon}}
function addT(T,r,p,i){const d=DATES[i];T.tot[p]=(T.tot[p]||0)+1;T.byRole[r+'|'+p]=(T.byRole[r+'|'+p]||0)+1;(T.wk[p]=T.wk[p]||new Set()).add(i);T.mon[p+'|'+d.getMonth()]=(T.mon[p+'|'+d.getMonth()]||0)+1;T.rmon[rmonKey(r,p,d)]=(T.rmon[rmonKey(r,p,d)]||0)+1}
// best person for one slot: fewest turns in this role and overall, not on back-to-back weeks; prev = who had it before (small bonus to keep them)
function pickFor(r,i,T,used,prev){const d=DATES[i],k=key(d);
 const c=team[r.id].filter(p=>!used.has(p)&&!isOut(k,p)&&!clashWith(p,used)&&!atLimit(p,d,T,r.id));
 const L=team[r.id].length,sc=p=>(T.byRole[r.id+'|'+p]||0)*4+(T.tot[p]||0)*6+((T.wk[p]&&(T.wk[p].has(i-1)||T.wk[p].has(i+1)))?15:0)+((team[r.id].indexOf(p)+i*3)%L)/L-(prev&&prev.includes(p)?5:0);
 c.sort((a,b)=>sc(a)-sc(b));return c[0]||''}
// fill one Sunday. only = a role id to fill just that role; slots set by hand are kept.
// pinCounted: T already includes the kept slots (true when re-solving one role)
function fillDay(i,T,only,prev,pinCounted){const d=DATES[i],k=key(d),old=sched[k]?JSON.parse(JSON.stringify(sched[k])):{},day={},used=new Set();
 const roles=only?[ROLES.find(x=>x.id===only)]:[...ROLES].sort((a,b)=>(team[a.id].length/a.n)-(team[b.id].length/b.n));
 if(only)ROLES.forEach(r=>{if(r.id!==only)(old[r.id]||[]).forEach(p=>{if(p)used.add(p)})});
 roles.forEach(r=>{day[r.id]=Array(r.n).fill('');for(let j=0;j<r.n;j++){const p=(old[r.id]||[])[j];if(p&&isPin(k,r.id,j)){day[r.id][j]=p;used.add(p);if(!pinCounted)addT(T,r.id,p,i)}}});
 roles.forEach(r=>{for(let j=0;j<r.n;j++)if(!day[r.id][j]){const p=pickFor(r,i,T,used,prev&&prev[r.id]);day[r.id][j]=p;if(p){used.add(p);addT(T,r.id,p,i)}}});
 const out={};ROLES.forEach(r=>out[r.id]=only&&r.id!==only?(old[r.id]||Array(r.n).fill('')):day[r.id]);sched[k]=out}
// after a change by hand: redo one role for the rest of that month (past Sundays and slots set by hand stay)
function resolveMonth(rid,m){const today=new Date();today.setHours(0,0,0,0);
 const idx=DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===m&&d>=today).map(([,i])=>i);
 const prev={};idx.forEach(i=>{const k=key(DATES[i]),day=ensure(k);prev[i]=day[rid].slice();day[rid]=day[rid].map((p,j)=>isPin(k,rid,j)?p:'')});
 const T=tallies();idx.forEach(i=>fillDay(i,T,rid,{[rid]:prev[i]},true));
 // keep people who stayed in the slot they had, so the line-up doesn't shuffle
 idx.forEach(i=>{const k=key(DATES[i]),now=sched[k][rid],p0=prev[i],res=Array(now.length).fill(null);
  now.forEach((p,j)=>{if(isPin(k,rid,j))res[j]=p});
  now.forEach((p,j)=>{if(isPin(k,rid,j)||!p)return;const at=p0.indexOf(p);if(at>=0&&res[at]===null&&!isPin(k,rid,at))res[at]=p});
  const rest=now.filter((p,j)=>!isPin(k,rid,j)&&!res.includes(p)&&p);res.forEach((v,j)=>{if(v===null)res[j]=rest.shift()||''});sched[k][rid]=res});
 const changes=[];idx.forEach(i=>{const now=sched[key(DATES[i])][rid];const gone=prev[i].filter(p=>p&&!now.includes(p)),came=now.filter(p=>p&&!prev[i].includes(p));
  if(gone.length||came.length)changes.push(fmt(DATES[i],{month:'short',day:'numeric'})+': '+(gone.join(', ')||'open')+' → '+(came.join(', ')||'open'))});
 return changes}
function generate(){DATES=sundays(year);sched={};pins={};const T={tot:{},byRole:{},wk:{},mon:{},rmon:{}};DATES.forEach((_,i)=>fillDay(i,T));dirty=false;save()}
function ensure(k){if(!sched[k])sched[k]={};const day=sched[k];ROLES.forEach(r=>{if(!Array.isArray(day[r.id]))day[r.id]=[];while(day[r.id].length<r.n)day[r.id].push('');if(day[r.id].length>r.n)day[r.id].length=r.n});return day}

// problems on one Sunday: name -> reason
function issues(d,T){T=T||tallies();const k=key(d),day=ensure(k),seen={},bad={};
 for(const r in day)for(const p of day[r]){if(!p)continue;
  if((T.mon[p+'|'+d.getMonth()]||0)>limM(p))bad[p]='is over their limit of '+limM(p)+' a month';
  if((T.tot[p]||0)>limY(p))bad[p]='is over their limit of '+limY(p)+' a year';
  if(roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>roleLim[r])bad[p]='is over the '+ROLES.find(x=>x.id===r).name+' limit of '+roleLim[r]+' a month';
  if(seen[p]&&seen[p]!==r)bad[p]='is in two roles';seen[p]=seen[p]||r;if(isOut(k,p))bad[p]='said they can’t make it'}
 const on=new Set(Object.values(day).flat().filter(Boolean));on.forEach(p=>{const q=clashWith(p,on);if(q&&!bad[p])bad[p]='is on with '+q+', but they should be kept apart'});return bad}
function yearStats(){let filled=0,open=0,conf=0;const T=tallies();DATES.forEach(d=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])p?filled++:open++;conf+=Object.keys(issues(d,T)).length});return {filled,open,conf}}
const people=()=>[...new Set(ROLES.flatMap(r=>team[r.id]))];
function renderLimits(){const T=tallies(),fid=document.activeElement&&document.activeElement.id;
 const custom=r=>!!roleLim[r.id]||team[r.id].some(p=>limits[p]&&(limits[p].m||limits[p].y));
 $('lfilter').innerHTML=ROLES.map(r=>`<button type="button" data-lr="${r.id}" aria-pressed="${limFilter===r.id}">${r.name}<small>${team[r.id].length} ${team[r.id].length===1?'person':'people'}${custom(r)?' · limits set':''}</small></button>`).join('');
 const r=ROLES.find(x=>x.id===limFilter);
 if(!r){$('limt').innerHTML='<p class="hint lpick">Pick a role to see its members and set their limits.</p>';}
 else{const mem=team[r.id];
  $('limt').innerHTML=`<div class="lrole"><label for="rl-${r.id}">Everyone in ${r.name.toLowerCase()}, at most</label><select id="rl-${r.id}" data-role="${r.id}"><option value="">No limit</option>${[1,2,3,4].map(n=>`<option value="${n}" ${roleLim[r.id]===n?'selected':''}>${n} a month as ${r.name.replace(/s$/,'').toLowerCase()}</option>`).join('')}</select></div>`+
  (mem.length?'<div class="lgrid">'+mem.map((p,i)=>{const l=limits[p]||{},other=ROLES.filter(x=>x.id!==r.id&&team[x.id].includes(p)).map(x=>x.name);
   return `<div class="lr"><div><b>${esc(p)}</b><small class="roles">${T.tot[p]||0}× this year${other.length?' · also '+other.join(', '):''}</small></div><select id="lm-${r.id}-${i}" data-p="${esc(p)}" data-k="m" aria-label="Max a month for ${esc(p)}"><option value="">Default</option>${[1,2,3,4].map(n=>`<option value="${n}" ${+l.m===n?'selected':''}>${n} a month</option>`).join('')}</select><input id="ly-${r.id}-${i}" data-p="${esc(p)}" data-k="y" type="number" min="1" max="53" inputmode="numeric" placeholder="Any/yr" value="${l.y||''}" aria-label="Max a year for ${esc(p)}"></div>`}).join('')+'</div>'
  :'<p class="hint lpick">No one in this role yet. Paste names in the box above.</p>')+'<p class="hint">A person’s own limit counts all their roles together.</p>';}
 $('defm').value=String(defM);
 if(fid&&$(fid)&&$('limits').contains($(fid)))$(fid).focus()}
function renderTeam(){$('tgrid').innerHTML=ROLES.map(r=>`<div><label for="tm-${r.id}">${r.name}<span id="ct-${r.id}"></span></label><textarea id="tm-${r.id}" data-r="${r.id}" spellcheck="false"></textarea></div>`).join('');
 ROLES.forEach(r=>{$('tm-'+r.id).value=team[r.id].join('\n')});$('rules').value=rulesTxt;ruleNote();counts()}
function ruleNote(){const all=new Set(people().map(p=>p.toLowerCase()));const miss=[...new Set(rules.flat().filter(n=>!all.has(n.toLowerCase())))];
 $('rulenote').textContent=miss.length?'Not on any list yet: '+miss.join(', ')+'. Check the spelling.':rules.length?rules.length+(rules.length===1?' rule':' rules')+' in use.':''}
function counts(){ROLES.forEach(r=>{const n=team[r.id].length;$('ct-'+r.id).textContent=n+' '+(n===1?'name':'names')+(n<r.n?' · need '+r.n:'')})}
function renderStats(){const s=yearStats();
 $('stats').innerHTML=[[DATES.length,'Sundays in '+year],[s.filled+' / '+(s.filled+s.open),'slots filled'],[s.conf,s.conf===1?'conflict':'conflicts',s.conf>0],[s.open,'open slots',s.open>0]]
  .map(([b,t,bad])=>`<div class="${bad?'bad':''}"><b>${b}</b><span>${t}</span></div>`).join('');
 $('genmsg').textContent=dirty?'Names changed. Generate again to rebuild the year.':'Rota for all '+DATES.length+' Sundays of '+year+' is ready.'}
function renderMonths(){$('month').innerHTML=MON.map((m,i)=>`<option value="${i}" ${i===month?'selected':''}>${fmt(new Date(year,i,1),{month:'long'})} ${year}</option>`).join('')}
function inMonth(){return DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month)}
function renderDates(){
 $('dates').innerHTML=inMonth().map(([d,i])=>{const day=ensure(key(d));const f=ROLES.reduce((a,r)=>a+day[r.id].filter(Boolean).length,0);const bad=Object.keys(issues(d)).length;
  return `<button aria-pressed="${i===cur}" data-i="${i}">${fmt(d,{month:'short',day:'numeric'})}<small>${bad?bad+' conflict'+(bad>1?'s':''):f+' of '+SLOTS+' filled'}</small></button>`}).join('')}
function renderRoles(){
 const d=DATES[cur],k=key(d),day=ensure(k),T=tallies(),bad=issues(d,T),onDay=new Set(Object.values(day).flat().filter(Boolean));
 $('dlabel').textContent=fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+serviceTime()+' service';
 $('roles').innerHTML=ROLES.map(r=>{const got=day[r.id].filter(Boolean).length;
  return `<div class="role"><div class="hd"><div class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[r.id]}</svg></div><h3>${r.name}</h3><span class="need ${got===r.n?'ok':''}">${got}/${r.n}</span></div>`+
  day[r.id].map((n,j)=>{const pool=team[r.id].includes(n)||!n?team[r.id]:[n,...team[r.id]];
   return `<div class="slot">${r.n>1?`<label for="s-${r.id}-${j}">${j+1}</label>`:''}<select id="s-${r.id}-${j}" data-r="${r.id}" data-j="${j}" class="${bad[n]||!n?'clash':''}${n&&isPin(k,r.id,j)?' pin':''}" aria-label="${r.name} ${j+1}${n&&isPin(k,r.id,j)?', set by hand':''}" title="${n&&isPin(k,r.id,j)?'Set by hand':''}"><option value="">Open slot</option>${pool.map(p=>`<option ${p===n?'selected':''} value="${esc(p)}">${esc(p)}${isOut(k,p)?' · can’t make it':p!==n&&clashWith(p,onDay)?' · keep apart':p!==n&&atLimit(p,d,T)?' · at limit':''}</option>`).join('')}</select></div>`}).join('')+`</div>`}).join('');
 const ol=outs[k]||[],anyPin=Object.keys(pins).some(x=>x.startsWith(k+'|'));
 $('outrow').innerHTML=(ol.length?`<span>Can’t make it this Sunday:</span>${ol.map(p=>`<button data-back="${esc(p)}" aria-label="${esc(p)} can make it after all">${esc(p)} ✕</button>`).join('')}`:'')+(anyPin?`<span class="legend" style="margin:0 0 0 auto"><i></i>Set by hand</span>`:'');
 $('outrow').hidden=!ol.length&&!anyPin;
 const a=$('alert'),list=Object.entries(bad);
 if(list.length){a.textContent=list.map(([p,why])=>p+' '+why).join('; ')+'. Pick someone else, or use Refill this Sunday.';a.classList.add('on')}else a.classList.remove('on');
}
function renderOver(){
 $('otitle').textContent=fmt(new Date(year,month,1),{month:'long'})+' at a glance';
 $('overview').innerHTML='<thead><tr><th>Sunday</th>'+ROLES.map(r=>`<th>${r.name}</th>`).join('')+'</tr></thead><tbody>'+
  inMonth().map(([d])=>{const day=ensure(key(d)),bad=issues(d);return `<tr><td>${fmt(d,{month:'short',day:'numeric'})}</td>`+ROLES.map(r=>`<td>${day[r.id].map(n=>n?(bad[n]?`<span style="color:var(--warn)">${esc(n)}</span>`:esc(n)):'<span style="color:var(--warn)">Open</span>').join('<br>')}</td>`).join('')+'</tr>'}).join('')+'</tbody>';
}
function renderLoads(){const T=tallies().tot;const all=[...new Set(ROLES.flatMap(r=>team[r.id]))];const mx=Math.max(1,...all.map(p=>T[p]||0));
 $('loads').innerHTML=all.sort((a,b)=>(T[b]||0)-(T[a]||0)).map(p=>`<div class="ld"><span>${esc(p)}</span><i style="width:${(T[p]||0)/mx*100}%"></i><em>${T[p]||0}</em></div>`).join('')}
function all(){renderLimits();renderStats();renderDates();renderRoles();renderOver();renderLoads()}

$('tgrid').addEventListener('input',e=>{const t=e.target;if(!t.dataset.r)return;team[t.dataset.r]=parseNames(t.value);counts();ruleNote();dirty=true;if(sample){sample=false;$('sampleBanner').hidden=true}save();renderStats();renderLimits()});
$('limt').addEventListener('change',e=>{const t=e.target;if(!t.dataset.p)return;const l=limits[t.dataset.p]=limits[t.dataset.p]||{};l[t.dataset.k]=t.value?Math.max(1,parseInt(t.value)||0)||'':'';dirty=true;save();all()});
$('defm').onchange=e=>{defM=+e.target.value;dirty=true;save();all()};
$('lfilter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;limFilter=limFilter===b.dataset.lr?'':b.dataset.lr;renderLimits()});
$('limt').addEventListener('change',e=>{const t=e.target;if(!t.dataset.role)return;roleLim[t.dataset.role]=+t.value||0;if(!roleLim[t.dataset.role])delete roleLim[t.dataset.role];dirty=true;save();all()});

// month summary preview
function monthText(){const L=[fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up',''];
 inMonth().forEach(([d])=>{const day=ensure(key(d));L.push(fmt(d,{weekday:'short',month:'short',day:'numeric'}));ROLES.forEach(r=>L.push(r.name+': '+(day[r.id].filter(Boolean).join(', ')||'open')));L.push('')});return L.join('\n')}
function openSum(){const ms=inMonth(),T=tallies(),who={},flags=[];
 $('ptitle').textContent=fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' line-up';
 $('psub').textContent=ms.length+' Sundays · '+serviceTime()+' service';
 $('pms').innerHTML=ms.map(([d])=>{const day=ensure(key(d)),bad=issues(d,T);
  ROLES.forEach(r=>day[r.id].forEach(p=>{if(p)who[p]=(who[p]||0)+1;else flags.push(fmt(d,{month:'short',day:'numeric'})+': '+r.name+' slot is open')}));
  Object.entries(bad).forEach(([p,w])=>flags.push(fmt(d,{month:'short',day:'numeric'})+': '+p+' '+w));
  return `<div class="ms"><h3>${fmt(d,{month:'short',day:'numeric'})}</h3><dl>${ROLES.map(r=>`<dt>${r.name}</dt><dd>${day[r.id].map(p=>p?esc(p):'<span class="open">Open</span>').join(', ')}</dd>`).join('')}</dl></div>`}).join('');
 $('pwho').innerHTML=Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>`<span>${esc(p)}<b>${n}×</b></span>`).join('');
 const fl=[...new Set(flags)];$('pflag').innerHTML=fl.length?'<ul class="flag">'+fl.map(f=>`<li>${esc(f)}</li>`).join('')+'</ul>':'<p class="ok2">All set. Every slot filled, no conflicts.</p>';
 $('paway').innerHTML=rules.length?'<div class="chips">'+rules.map(g=>`<span>${esc(ruleText(g))}</span>`).join('')+'</div>':'<p class="sub">None.</p>';
 openModal('modal','pclose')}
$('msum').onclick=openSum;
// week preview (one Sunday on an A4 page)
function weekInfo(){const d=DATES[cur],day=ensure(key(d)),T=tallies(),bad=issues(d,T),flags=[];
 ROLES.forEach(r=>day[r.id].forEach((p,j)=>{if(!p)flags.push(r.name+(r.n>1?' '+(j+1):'')+' is open')}));
 Object.entries(bad).forEach(([p,w])=>flags.push(p+' '+w));
 return {d,day,bad,flags:[...new Set(flags)]}}
function weekText(){const {d,day}=weekInfo();
 return [(settings.name||'Worship team')+' line-up',fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+serviceTime()+' service','',...ROLES.map(r=>r.name+': '+(day[r.id].filter(Boolean).join(', ')||'open'))].join('\n')}
function renderWeek(){const {d,day,bad,flags}=weekInfo();
 $('wdate').textContent=fmt(d,{month:'short',day:'numeric',year:'numeric'});
 $('wprev').disabled=cur===0;$('wnext').disabled=cur===DATES.length-1;
 $('wpage').innerHTML=`<div class="a4band"><svg viewBox="0 0 120 56" aria-hidden="true" fill="none" stroke="#f3d9e3" stroke-width=".6">${[0,1,2,3,4].map(i=>`<line x1="0" x2="120" y1="${8+i*8}" y2="${8+i*8}"/>`).join('')}<g fill="#ff6b3d" stroke="#ff6b3d" stroke-width="1.2">${[[14,40],[38,32],[62,24],[86,36],[108,16]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="4.4" ry="3.2" stroke="none"/><line x1="${x+4}" x2="${x+4}" y1="${y}" y2="${y-22}"/>`).join('')}</g></svg>
  <div class="tm">${esc(settings.name||'Worship team')}</div><h3>Sunday line-up</h3><p>${fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})} · ${esc(serviceTime())} service</p></div>
  <div class="a4body"><div class="a4roles">${ROLES.map(r=>`<div class="a4r"><span class="ic" style="display:grid;place-items:center;flex:none"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[r.id]}</svg></span><div><small>${r.name}</small><b>${day[r.id].map(p=>p?(bad[p]?`<span class="open">${esc(p)}</span>`:esc(p)):'<span class="open">Open</span>').join(', ')}</b></div></div>`).join('')}</div>
  <h4>Needs attention</h4>${flags.length?'<ul>'+flags.map(f=>`<li>${esc(f)}</li>`).join('')+'</ul>':'<p>All set. Every slot filled, no conflicts.</p>'}
  ${rules.length?`<h4>Considerations</h4><p>Kept apart: ${rules.map(g=>esc(ruleText(g))).join('; ')}</p>`:''}</div>
  <div class="a4foot"><span>${esc(settings.name||'Worship team planner')}</span><span>Made ${fmt(new Date(),{month:'short',day:'numeric',year:'numeric'})}</span></div>`}
function goWeek(i){cur=Math.max(0,Math.min(DATES.length-1,i));const m=DATES[cur].getMonth();if(m!==month){month=m;renderMonths()}all();renderWeek()}
$('wsum').onclick=()=>{renderWeek();openModal('wmodal','wclose')};
$('wclose').onclick=()=>closeModal('wmodal');
$('wprev').onclick=()=>goWeek(cur-1);$('wnext').onclick=()=>goWeek(cur+1);
$('wcopy').onclick=async()=>{toast(await copyText(weekText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
$('wprint').onclick=()=>{document.body.classList.add('pweek');addEventListener('afterprint',()=>document.body.classList.remove('pweek'),{once:true});print()};
async function weekPdf(){const {d,day,bad,flags}=weekInfo();
 const P=await pdfStart({title:(settings.name||'Worship team')+' line-up',sub:fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+'  ·  '+serviceTime()+' service',format:'a4'});
 P.table([{label:'Role',w:.4},{label:'Serving',w:.6}],ROLES.map(r=>[r.name,day[r.id].map(p=>p||'Open').join(', ')]),{size:12.5,boldFirst:true,flag:(row,i)=>i===1&&row[1].split(', ').some(n=>n==='Open'||bad[n])});
 P.head('Needs attention');if(flags.length)P.bullets(flags);else P.para('All set. Every slot filled, no conflicts.');
 if(rules.length){P.head('Considerations');P.para('Kept apart: '+rules.map(ruleText).join('; '))}
 return P.finish((settings.name||'Worship team planner')+'  ·  made '+fmt(new Date(),{month:'short',day:'numeric',year:'numeric'}))}
$('wpdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(safeName((settings.name||'Worship team')+' line-up '+key(DATES[cur]))+'.pdf',await weekPdf());toast('A4 PDF downloaded.')});$('pclose').onclick=()=>closeModal('modal');
$('pcopy').onclick=async()=>{toast(await copyText(monthText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
$('ppdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.pdf',await schedulePdf([month],true));toast('PDF downloaded.')});
$('pxlsx').onclick=e=>busy(e.currentTarget,'Making file…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.xlsx',await makeWorkbook(sheetTabs([month])));toast('File downloaded.')});
$('rules').addEventListener('input',e=>{setRules(e.target.value);ruleNote();dirty=true;save();all()});
$('year').onchange=e=>{year=+e.target.value;dirty=true;renderStats()};
$('gen').onclick=()=>{generate();month=0;cur=inMonth()[0][1];renderMonths();all();toast('Built '+DATES.length+' Sundays for '+year+' with no one in two roles and your considerations kept.')};
$('month').onchange=e=>{month=+e.target.value;cur=inMonth()[0][1];all()};
$('dates').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;cur=+b.dataset.i;all()});
function snap(){return JSON.stringify({sched,pins,outs})}
function undoTo(sn){const o=JSON.parse(sn);sched=o.sched;pins=o.pins;outs=o.outs;save();all();toast('Undone.')}
$('roles').addEventListener('change',e=>{const s=e.target;if(s.tagName!=='SELECT')return;
 const k=key(DATES[cur]),day=ensure(k),rid=s.dataset.r,j=+s.dataset.j,was=day[rid][j],now=s.value,role=ROLES.find(x=>x.id===rid);
 if(!now){day[rid][j]='';delete pins[k+'|'+rid+'|'+j];save();all();return}
 const sn=snap();
 day[rid][j]=now;pins[k+'|'+rid+'|'+j]=true;
 if(outs[k])outs[k]=outs[k].filter(p=>p!==now);
 if(was&&was!==now&&!Object.values(day).flat().includes(was))(outs[k]=outs[k]||[]).push(was);
 if(outs[k]&&!outs[k].length)delete outs[k];
 const changes=resolveMonth(rid,DATES[cur].getMonth());
 save();all();
 const mname=fmt(DATES[cur],{month:'long'});
 toastAction((was&&was!==now?was+' marked can’t make it. ':'')+(changes.length?role.name+' for '+mname+' updated: '+changes.join('; ')+'.':'The rest of '+mname+' stays the same.'),'Undo',()=>undoTo(sn),12000)});
$('outrow').addEventListener('click',e=>{const b=e.target.closest('button[data-back]');if(!b)return;const k=key(DATES[cur]);outs[k]=(outs[k]||[]).filter(p=>p!==b.dataset.back);if(!outs[k].length)delete outs[k];save();all();toast(b.dataset.back+' can make it after all.')});
$('clear').onclick=()=>{const k=key(DATES[cur]);ROLES.forEach(r=>sched[k][r.id]=Array(r.n).fill(''));Object.keys(pins).forEach(x=>{if(x.startsWith(k+'|'))delete pins[x]});save();all();toast('Cleared. Pick people or use Refill this Sunday.')};
$('auto').onclick=()=>{const k=key(DATES[cur]);fillDay(cur,tallies(k));save();all();toast('Refilled with whoever has served least, skipping anyone already on or who should be kept apart.')};

// ---- exports ----
const roleCols=()=>ROLES.flatMap(r=>r.n>1?Array.from({length:r.n},(_,j)=>r.name.replace(/s$/,'')+' '+(j+1)):[r.name]);
const inMonths=months=>DATES.filter(d=>!months||months.includes(d.getMonth()));
function yearRows(months){const rows=[['Date',...roleCols()]];inMonths(months).forEach(d=>{const day=ensure(key(d));rows.push([fmt(d,{weekday:'short',year:'numeric',month:'short',day:'numeric'}),...ROLES.flatMap(r=>day[r.id])])});return rows}
function countRows(months){const T={};inMonths(months).forEach(d=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])if(p)T[p]=(T[p]||0)+1});
 return [['Member','Roles','Sundays'],...people().map(p=>[p,ROLES.filter(r=>team[r.id].includes(p)).map(r=>r.name).join(', '),T[p]||0]).sort((a,b)=>b[2]-a[2])]}
function sheetTabs(months){const one=months&&months.length===1;
 return [...(one?[]:teamTabs().slice(0,1)),{name:one?fmt(new Date(year,months[0],1),{month:'long'}):'Schedule '+year,rows:yearRows(months),widths:[20,...roleCols().map(()=>16)]},{name:'Who serves',rows:countRows(months),widths:[22,34,10]}]}
async function schedulePdf(months,withSummary){
 const title=(settings.name||'Worship team')+' schedule',T=tallies();let P=null;
 for(const m of months){const ms=DATES.filter(d=>d.getMonth()===m);
  const sub=fmt(new Date(year,m,1),{month:'long',year:'numeric'})+'  ·  '+ms.length+' Sundays  ·  '+serviceTime()+' service';
  if(!P)P=await pdfStart({title,sub,landscape:true});else{P.doc.addPage();P.band(title,sub)}
  const bad=ms.map(d=>issues(d,T));
  P.table([{label:'Sunday',w:.1},...ROLES.map(r=>({label:r.name,w:.9/ROLES.length}))],
   ms.map(d=>{const day=ensure(key(d));return [fmt(d,{month:'short',day:'numeric'}),...ROLES.map(r=>day[r.id].map(p=>p||'Open').join('\n'))]}),
   {size:10,boldFirst:true,flag:(row,i)=>{if(i===0)return false;const k=ms.findIndex(d=>fmt(d,{month:'short',day:'numeric'})===row[0]);return row[i].split('\n').some(n=>n==='Open'||(bad[k]&&bad[k][n]))}});
  if(withSummary){const who={};ms.forEach(d=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])if(p)who[p]=(who[p]||0)+1});
   P.head('Serving this month');P.para(Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>p+' ('+n+')').join(', ')||'No one yet.',10.5);
   if(rules.length){P.head('Considerations');P.para('Kept apart: '+rules.map(ruleText).join('; '),10.5)}}
 }
 return P.finish((settings.name||'Worship team planner')+'  ·  made '+fmt(new Date(),{month:'short',day:'numeric',year:'numeric'}))}
const menuBtn=()=>$('smenu').querySelector('summary');
const closeMenu=()=>{$('smenu').open=false};
const baseName=()=>safeName((settings.name||'Worship team')+' schedule '+year);
$('s-pdf').onclick=()=>{closeMenu();busy(menuBtn(),'Making PDF…',async()=>{saveFile(baseName()+'.pdf',await schedulePdf([0,1,2,3,4,5,6,7,8,9,10,11],false));toast('PDF downloaded: one page per month.')})};
$('s-xlsx').onclick=()=>{closeMenu();busy(menuBtn(),'Making file…',async()=>{saveFile(baseName()+'.xlsx',await makeWorkbook(sheetTabs()));toast('Downloaded. In Google Sheets use File, Import, Upload.')})};
$('s-gsheet').onclick=()=>{closeMenu();if(!settings.gid){toast('Add your Google OAuth client ID in Settings to save straight to Google Sheets.');return}
 const tp=googleToken();tp.catch(()=>{});
 busy(menuBtn(),'Saving to Google…',async()=>{const url=await createGoogleSheet(baseName(),sheetTabs(),tp);const t=$('toast');showSheetLink(t,url,'Your schedule is in Google Sheets.');t.classList.add('on');t.style.pointerEvents='auto';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.classList.remove('on');t.style.pointerEvents=''},9000)})};
$('s-copy').onclick=async()=>{closeMenu();const rows=yearRows();toast(await copyText(rows.map(r=>r.join('\t')).join('\n'))?'Copied '+(rows.length-1)+' Sundays. Click cell A1 in a sheet and paste.':'Your browser blocked copying.')};
function sheetNote(){$('s-gsheet-note').textContent=settings.gid?'Creates it in your Google Drive':'Set up in Settings first'}
document.addEventListener('settingschange',()=>{sheetNote();all()});sheetNote();
$('startEmpty').onclick=()=>{ROLES.forEach(r=>team[r.id]=[]);setRules('');pins={};outs={};limits={};roleLim={};limFilter='';defM=0;sample=false;generate();renderTeam();renderLimits();all();$('sampleBanner').hidden=true;$('setup').open=true;$('tm-lead').focus();toast('Lists cleared. Paste your team, then press Generate full year.')};

{const st=load(KEYS.schedule),now=new Date(),y0=now.getMonth()===11?now.getFullYear()+1:now.getFullYear();
 $('year').innerHTML=[now.getFullYear(),now.getFullYear()+1,now.getFullYear()+2].map(y=>`<option>${y}</option>`).join('');
 if(st&&st.team){limits=st.limits||{};roleLim=st.roleLim||{};defM=st.defM||0;team=st.team;rulesTxt=st.rulesTxt||'';year=st.year||y0;sched=st.sched||{};sample=!!st.sample;pins=st.pins||{};outs=st.outs||{};DATES=sundays(year)}
 else{sample=true;limits={'Grace Uy':{m:2},'Joy Santos':{m:2},'Mark Reyes':{y:20}};team=JSON.parse(JSON.stringify(SAMPLE));rulesTxt=SAMPLE_RULES;year=y0;DATES=sundays(year)}
 if(![...$('year').options].some(o=>+o.value===year))$('year').insertAdjacentHTML('afterbegin',`<option>${year}</option>`);
 ROLES.forEach(r=>team[r.id]=team[r.id]||[]);setRules(rulesTxt);$('year').value=String(year);$('sampleBanner').hidden=!sample;
 if(!Object.keys(sched).length)generate();
 const t=new Date();month=t.getFullYear()===year?t.getMonth():0;cur=inMonth()[0][1];renderTeam();renderMonths();renderLimits()}
// team lists, considerations and limits as an Excel file
function teamTabs(){const max=Math.max(0,...ROLES.map(r=>team[r.id].length));
 const rows=[ROLES.map(r=>r.name)];for(let i=0;i<max;i++)rows.push(ROLES.map(r=>team[r.id][i]||''));
 const lim=[['Name','Most Sundays a month','Most Sundays a year']];people().forEach(p=>{const l=limits[p]||{};if(l.m||l.y)lim.push([p,l.m||'',l.y||''])});
 lim.push([]);lim.push(['Everyone, most a month',defM||'']);ROLES.forEach(r=>{if(roleLim[r.id])lim.push(['Everyone in '+r.name+', most a month',roleLim[r.id]])});
 return [{name:'Team',rows,widths:ROLES.map(()=>20)},{name:'Considerations',rows:[['Never on the same Sunday'],...rules.map(g=>[g.join(' and ')])],widths:[50]},{name:'Limits',rows:lim,widths:[40,22,22]}]}
$('tx-out').onclick=e=>busy(e.currentTarget,'Making file…',async()=>{saveFile(safeName((settings.name||'Worship team')+' team')+'.xlsx',await makeWorkbook(teamTabs()));toast('Team file downloaded.')});
$('tx-in').onclick=()=>$('tx-file').click();
$('tx-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{await loadXlsx();const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
  const sh=n=>{const w=wb.Sheets[wb.SheetNames.find(x=>x.toLowerCase()===n)||''];return w?XLSX.utils.sheet_to_json(w,{header:1,defval:'',raw:false}):null};
  const T=sh('team')||XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:'',raw:false});
  const head=(T[0]||[]).map(x=>String(x).trim().toLowerCase().replace(/s$/,''));const nt={};let found=0;
  ROLES.forEach(r=>{const c=head.indexOf(r.name.toLowerCase().replace(/s$/,''));if(c<0)return;found++;nt[r.id]=parseNames(T.slice(1).map(row=>String(row[c]||'')).join('\n'))});
  if(!found)throw new Error('no roles');
  ROLES.forEach(r=>{if(nt[r.id])team[r.id]=nt[r.id]});
  const C=sh('considerations');if(C)setRules(C.slice(1).map(row=>row.filter(x=>String(x).trim()).join(', ')).filter(Boolean).join('\n'));
  const L=sh('limits');if(L){limits={};roleLim={};L.slice(1).forEach(row=>{const a=String(row[0]||'').trim();if(!a)return;const m=parseInt(row[1])||0,y=parseInt(row[2])||0;
   if(/^everyone, most a month$/i.test(a)){defM=Math.min(3,m);return}
   const rr=a.match(/^everyone in (.+), most a month$/i);if(rr){const r=ROLES.find(x=>x.name.toLowerCase()===rr[1].toLowerCase());if(r&&m)roleLim[r.id]=m;return}
   if(m||y)limits[a]={m:m||'',y:y||''}})}
  sample=false;$('sampleBanner').hidden=true;dirty=true;save();renderTeam();$('defm').value=String(defM);all();
  toast('Loaded '+people().length+' names from '+f.name+'. Press Generate full year to rebuild the schedule.')}
 catch(err){toast('That file doesn’t look like a team file. Use Export team to Excel to see the layout.')}};

// save to / open from a Google Drive folder
function saveData(){return {app:'worship-team-planner',version:1,saved:new Date().toISOString(),schedule:load(KEYS.schedule),settings:{name:settings.name,time:settings.time}}}
const stamp=()=>{const d=new Date();return todayStr()+' '+pad2(d.getHours())+'-'+pad2(d.getMinutes())};
const dmsg=t=>{$('dmsg').textContent=t};
$('dsave').onclick=e=>{save();
 if(!settings.gid){saveFile(safeName((settings.name||'Worship team')+' schedule '+stamp())+'.json',new Blob([JSON.stringify(saveData(),null,1)],{type:'application/json'}));dmsg('Downloaded a copy. To save into Google Drive, add your Google client ID in Settings.');return}
 const tp=googleToken(SCOPE_DRIVE);tp.catch(()=>{});
 busy(e.currentTarget,'Saving…',async()=>{const f=await driveSaveJson(safeName((settings.name||'Worship team')+' schedule '+stamp())+'.json',saveData(),tp);
  dmsg('Saved to Google Drive as “'+f.name+'” at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.');toast('Saved to Google Drive.')},$('dmsg'))};
$('dopen').onclick=e=>{if(!settings.gid){toast('Add your Google OAuth client ID in Settings first. To load a file from your device, use Settings, Restore from backup.');return}
 const tp=googleToken(SCOPE_DRIVE);tp.catch(()=>{});
 busy(e.currentTarget,'Opening…',async()=>{const got=await driveLatestJson(tp);
  if(!got){dmsg('No saved files in that Drive folder yet.');return}
  const d=got.data;if(!d||d.app!=='worship-team-planner'||!d.schedule||!d.schedule.team){dmsg('The newest file in the folder, “'+got.file.name+'”, isn’t a schedule from this site.');return}
  const when=fmt(new Date(got.file.createdTime),{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  if(!confirm('Open “'+got.file.name+'”, saved '+when+'?\n\nIt replaces the team, considerations, limits and schedule on this device.'))return;
  store(KEYS.schedule,d.schedule);if(d.settings){if(d.settings.name!=null)settings.name=d.settings.name;if(d.settings.time)settings.time=d.settings.time;store(KEYS.settings,settings)}
  dmsg('Opened “'+got.file.name+'”. Reloading…');setTimeout(()=>location.reload(),500)},$('dmsg'))};
window.teamPeople=()=>people();
all();route();
})();
