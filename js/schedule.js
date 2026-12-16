/* Schedule: Sunday, Month and Team screens, the fair-turns generator, and exports. */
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
const svg=(id,s)=>`<svg width="${s||20}" height="${s||20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;
// name: list heading; one: one person; tag: short label; verb: for "Who ___?"
const ROLES=[
 {id:'lead',name:'Worship leader',one:'Worship leader',tag:'Lead',verb:'leads',n:1},
 {id:'guitar',name:'Guitarists',one:'Guitarist',tag:'Guitar',verb:'plays guitar',n:2},
 {id:'bass',name:'Bassist',one:'Bassist',tag:'Bass',verb:'plays bass',n:1},
 {id:'piano',name:'Pianist',one:'Pianist',tag:'Piano',verb:'plays piano',n:1},
 {id:'cajon',name:'Cajonist',one:'Cajonist',tag:'Cajon',verb:'plays cajon',n:1},
 {id:'singers',name:'Singers',one:'Singer',tag:'Singer',verb:'sings',n:3},
 {id:'ushers',name:'Ushers',one:'Usher',tag:'Usher',verb:'ushers',n:2},
 {id:'kids',name:'Kids teachers',one:'Kids teacher',tag:'Kids',verb:'teaches the kids',n:1},
 {id:'juniors',name:'Juniors teachers',one:'Juniors teacher',tag:'Juniors',verb:'teaches the juniors',n:1}];
const GROUPS=[{name:'Music',ids:['lead','guitar','bass','piano','cajon']},{name:'Vocals',ids:['singers']},{name:'Ministry',ids:['ushers','kids','juniors']}];
const RO=id=>ROLES.find(r=>r.id===id);
const SAMPLE={lead:['Mark Reyes','Joy Santos','Daniel Cruz'],guitar:['Paolo Lim','Ben Torres','Grace Uy','Josh Navarro'],bass:['Ella Ramos','Carlo Dizon'],
 piano:['Hannah Go','Miguel Tan'],cajon:['Rico Bautista','Sam Villanueva'],singers:['Joy Santos','Anna Reyes','Kim Lopez','Bea Garcia','Leah Mendoza','Grace Uy'],
 ushers:['Tony Aquino','Rosa Flores','Jun Castillo','Mia Pascual'],
 kids:['Liza Ramos','Carmen Dela Cruz','Rey Santos','Kim Lopez'],juniors:['Nina Villa','Paul Mendoza','Ana Torres']};
const SAMPLE_RULES='Anna Reyes and Mark Reyes\nBen Torres and Kim Lopez';
const SAMPLE_AWAY={'Joy Santos':'Mar 7, Apr 11-25','Ella Ramos':'Jul'};
const SLOTS=ROLES.reduce((a,r)=>a+r.n,0);
const key=d=>d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
const lc=s=>String(s).toLowerCase();
let sample=false,roleLim={},limits={},defM=0,team={},rulesTxt='',year=2027,sched={},cur=0,month=0,rules=[],apart={},dirty=false,pins={},outs={},away={},awayMap={};
let tFilter='',tSearch='',monthView='days';
// pins: slots set by hand ('day|role|slot'); outs: people who can't make a Sunday (day -> [names]); away: name -> "Mar 7, Apr 11-25"
const isPin=(k,r,j)=>!!pins[k+'|'+r+'|'+j];
const isOut=(k,p)=>(outs[k]||[]).includes(p);

const parseNames=t=>[...new Set(t.split(/[\n,;]+/).map(x=>x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').replace(/\s+/g,' ').trim()).filter(Boolean))];
// keep-apart rules: names in one group are never on the same Sunday
function parseRules(t){const groups=[];t.split('\n').forEach(line=>{const g=[...new Set(line.split(/\s*(?:,|;|&|\+|\/|\s+and\s+)\s*/i).map(x=>x.replace(/^\s*(\d+[.)]|[-*•])\s*/,'').replace(/\s+/g,' ').trim()).filter(Boolean))];if(g.length>1)groups.push(g)});return groups}
function setRules(t){rulesTxt=t;rules=parseRules(t);apart={};rules.forEach(g=>g.forEach(a=>g.forEach(b=>{if(lc(a)!==lc(b))(apart[lc(a)]=apart[lc(a)]||new Set()).add(lc(b))})))}
const rulesFrom=groups=>groups.filter(g=>g.length>1).map(g=>g.join(' and ')).join('\n');
const kept=(p,q)=>!!(apart[lc(p)]&&apart[lc(p)].has(lc(q)));
const clashWith=(p,on)=>[...on].find(q=>q!==p&&kept(p,q));
const ruleText=g=>g.join(' & ');
const apartOf=p=>{const s=apart[lc(p)];return s?people().filter(q=>s.has(lc(q))):[]};
// away dates: "Mar 7, Apr 11-25, Jul"
function parseAwayStr(t){const out=[],bad=[];String(t||'').split(',').forEach(tok=>{const s=tok.trim();if(!s)return;const x=s.match(/^([a-z]{3})[a-z]*\.?\s*(\d{1,2})?(?:\s*-\s*(\d{1,2}))?$/i);
 const mo=x?MON.findIndex(n=>lc(n)===lc(x[1])):-1;if(mo<0){bad.push(s);return}const a=x[2]?+x[2]:1,b=x[3]?+x[3]:(x[2]?+x[2]:31);out.push([mo,a,b])});return {ranges:out,bad}}
function setAway(o){away=o||{};awayMap={};for(const p in away)awayMap[lc(p)]=parseAwayStr(away[p]).ranges}
const isAway=(p,d)=>(awayMap[lc(p)]||[]).some(([mo,a,b])=>d.getMonth()===mo&&d.getDate()>=a&&d.getDate()<=b);
function sundays(y){const out=[],d=new Date(y,0,1);while(d.getDay())d.setDate(d.getDate()+1);while(d.getFullYear()===y){out.push(new Date(d));d.setDate(d.getDate()+7)}return out}
let DATES=sundays(year);
const today0=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
const futureIdx=f=>DATES.map((d,i)=>[d,i]).filter(([d])=>d>=today0()&&(!f||f(d))).map(([,i])=>i);
const nextIdx=()=>{const f=futureIdx();return f.length?f[0]:0};

function save(){store(KEYS.schedule,{team,rulesTxt,year,sched,limits,defM,roleLim,sample,pins,outs,away,dirty})}

const limM=p=>+((limits[p]||{}).m||defM)||Infinity;
const limY=p=>+((limits[p]||{}).y||0)||Infinity;
const rmonKey=(r,p,d)=>r+'|'+p+'|'+d.getMonth();
const atLimit=(p,d,T,r)=>(T.mon[p+'|'+d.getMonth()]||0)>=limM(p)||(T.tot[p]||0)>=limY(p)||(!!r&&!!roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>=roleLim[r]);
function limitWhy(p,d,T,r){if((T.mon[p+'|'+d.getMonth()]||0)>=limM(p))return 'At their limit of '+limM(p)+' a month';if((T.tot[p]||0)>=limY(p))return 'At their limit of '+limY(p)+' a year';
 if(r&&roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>=roleLim[r])return 'At the '+RO(r).one.toLowerCase()+' limit of '+roleLim[r]+' a month';return ''}
// tallies from the whole year, optionally skipping one Sunday
function tallies(skip){const tot={},byRole={},wk={},mon={},rmon={};DATES.forEach((d,i)=>{const k=key(d);if(k===skip||!sched[k])return;for(const r in sched[k])for(const p of sched[k][r]){if(!p)continue;tot[p]=(tot[p]||0)+1;byRole[r+'|'+p]=(byRole[r+'|'+p]||0)+1;(wk[p]=wk[p]||new Set()).add(i);mon[p+'|'+d.getMonth()]=(mon[p+'|'+d.getMonth()]||0)+1;rmon[rmonKey(r,p,d)]=(rmon[rmonKey(r,p,d)]||0)+1}});return {tot,byRole,wk,mon,rmon}}
function addT(T,r,p,i){const d=DATES[i];T.tot[p]=(T.tot[p]||0)+1;T.byRole[r+'|'+p]=(T.byRole[r+'|'+p]||0)+1;(T.wk[p]=T.wk[p]||new Set()).add(i);T.mon[p+'|'+d.getMonth()]=(T.mon[p+'|'+d.getMonth()]||0)+1;T.rmon[rmonKey(r,p,d)]=(T.rmon[rmonKey(r,p,d)]||0)+1}
// lower is better: fewest turns in this role and overall, not on back-to-back weeks
function score(r,i,T,p,prev){const L=team[r.id].length||1;return (T.byRole[r.id+'|'+p]||0)*4+(T.tot[p]||0)*6+((T.wk[p]&&(T.wk[p].has(i-1)||T.wk[p].has(i+1)))?15:0)+((team[r.id].indexOf(p)+i*3)%L)/L-(prev&&prev.includes(p)?5:0)}
function pickFor(r,i,T,used,prev){const d=DATES[i],k=key(d);
 const c=team[r.id].filter(p=>!used.has(p)&&!isOut(k,p)&&!isAway(p,d)&&!clashWith(p,used)&&!atLimit(p,d,T,r.id));
 c.sort((a,b)=>score(r,i,T,a,prev)-score(r,i,T,b,prev));return c[0]||''}
// fill one Sunday. only = a role id to fill just that role; slots set by hand are kept.
// pinCounted: T already includes the kept slots
function fillDay(i,T,only,prev,pinCounted){const d=DATES[i],k=key(d),old=sched[k]?JSON.parse(JSON.stringify(sched[k])):{},day={},used=new Set();
 const roles=only?[RO(only)]:[...ROLES].sort((a,b)=>(team[a.id].length/a.n)-(team[b.id].length/b.n));
 if(only)ROLES.forEach(r=>{if(r.id!==only)(old[r.id]||[]).forEach(p=>{if(p)used.add(p)})});
 roles.forEach(r=>{day[r.id]=Array(r.n).fill('');for(let j=0;j<r.n;j++){const p=(old[r.id]||[])[j];if(p&&isPin(k,r.id,j)){day[r.id][j]=p;used.add(p);if(!pinCounted)addT(T,r.id,p,i)}}});
 roles.forEach(r=>{for(let j=0;j<r.n;j++)if(!day[r.id][j]){const p=pickFor(r,i,T,used,prev&&prev[r.id]);day[r.id][j]=p;if(p){used.add(p);addT(T,r.id,p,i)}}});
 const out={};ROLES.forEach(r=>out[r.id]=only&&r.id!==only?(old[r.id]||Array(r.n).fill('')):day[r.id]);sched[k]=out}
const dayStr=d=>fmt(d,{month:'short',day:'numeric'});
// after a change by hand: redo one role for the rest of that month (past Sundays and slots set by hand stay)
function resolveMonth(rid,m,keep){
 const idx=futureIdx(d=>d.getMonth()===m).filter(i=>i!==keep);
 const prev={};idx.forEach(i=>{const k=key(DATES[i]),day=ensure(k);prev[i]=day[rid].slice();day[rid]=day[rid].map((p,j)=>isPin(k,rid,j)?p:'')});
 const T=tallies();idx.forEach(i=>fillDay(i,T,rid,{[rid]:prev[i]},true));
 // keep people who stayed in the slot they had, so the line-up doesn't shuffle
 idx.forEach(i=>{const k=key(DATES[i]),now=sched[k][rid],p0=prev[i],res=Array(now.length).fill(null);
  now.forEach((p,j)=>{if(isPin(k,rid,j))res[j]=p});
  now.forEach((p,j)=>{if(isPin(k,rid,j)||!p)return;const at=p0.indexOf(p);if(at>=0&&res[at]===null&&!isPin(k,rid,at))res[at]=p});
  const rest=now.filter((p,j)=>!isPin(k,rid,j)&&!res.includes(p)&&p);res.forEach((v,j)=>{if(v===null)res[j]=rest.shift()||''});sched[k][rid]=res});
 const changes=[];idx.forEach(i=>{const now=sched[key(DATES[i])][rid];const gone=prev[i].filter(p=>p&&!now.includes(p)),came=now.filter(p=>p&&!prev[i].includes(p));
  if(gone.length||came.length)changes.push(dayStr(DATES[i])+': '+(gone.join(', ')||'open')+' → '+(came.join(', ')||'open'))});
 return changes}
// rebuild a set of Sundays, keeping slots set by hand
function rebuild(idx){idx.forEach(i=>{const k=key(DATES[i]),day=ensure(k);ROLES.forEach(r=>{day[r.id]=day[r.id].map((p,j)=>isPin(k,r.id,j)?p:'')})});
 const T=tallies();idx.forEach(i=>fillDay(i,T,null,null,true))}
function generate(keepHand){DATES=sundays(year);const old=sched;sched={};
 if(keepHand){for(const x in pins){const [k,r,j]=x.split('|');if(old[k]&&old[k][r]&&old[k][r][+j]){const day=ensure(k);day[r][+j]=old[k][r][+j]}else delete pins[x]}}
 else{pins={};outs={}}
 const T={tot:{},byRole:{},wk:{},mon:{},rmon:{}};DATES.forEach((_,i)=>fillDay(i,T));dirty=false;save()}
function ensure(k){if(!sched[k])sched[k]={};const day=sched[k];ROLES.forEach(r=>{if(!Array.isArray(day[r.id]))day[r.id]=[];while(day[r.id].length<r.n)day[r.id].push('');if(day[r.id].length>r.n)day[r.id].length=r.n});return day}

// problems on one Sunday: name -> reason
function issues(d,T){T=T||tallies();const k=key(d),day=ensure(k),seen={},bad={};
 for(const r in day)for(const p of day[r]){if(!p)continue;
  if((T.mon[p+'|'+d.getMonth()]||0)>limM(p))bad[p]='is over their limit of '+limM(p)+' a month';
  if((T.tot[p]||0)>limY(p))bad[p]='is over their limit of '+limY(p)+' a year';
  if(roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>roleLim[r])bad[p]='is over the '+RO(r).one.toLowerCase()+' limit of '+roleLim[r]+' a month';
  if(seen[p]&&seen[p]!==r)bad[p]='is in two roles';seen[p]=seen[p]||r;if(isAway(p,d))bad[p]='is away that day';if(isOut(k,p))bad[p]='said they can’t make it'}
 const on=new Set(Object.values(day).flat().filter(Boolean));on.forEach(p=>{const q=clashWith(p,on);if(q&&!bad[p])bad[p]='is on with '+q+', but they’re kept apart'});return bad}
function problems(i,T){const d=DATES[i],day=ensure(key(d)),bad=issues(d,T),out=[];
 ROLES.forEach(r=>day[r.id].forEach((p,j)=>{if(!p)out.push({i,r:r.id,j,text:r.one+(r.n>1?' '+(j+1):'')+' is open'})}));
 Object.entries(bad).forEach(([p,w])=>{let r0,j0;ROLES.forEach(r=>day[r.id].forEach((x,j)=>{if(x===p&&r0==null){r0=r.id;j0=j}}));out.push({i,r:r0,j:j0,text:p+' '+w})});return out}
const people=()=>[...new Set(ROLES.flatMap(r=>team[r.id]))];
const rolesOf=p=>ROLES.filter(r=>team[r.id].includes(p));
const filled=day=>ROLES.reduce((a,r)=>a+day[r.id].filter(Boolean).length,0);

// ---------- small view helpers ----------
function hue(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))%360;return h}
const initials=p=>{const w=String(p).trim().split(/\s+/);return (w.length>1?w[0][0]+w[w.length-1][0]:w[0].slice(0,2)).toUpperCase()};
const av=(p,cls)=>`<i class="av ${cls||''}" style="--h:${hue(p)}" aria-hidden="true">${esc(initials(p))}</i>`;
const pill=(cls,t)=>`<span class="pill ${cls}">${t}</span>`;
const plural=(n,a,b)=>n+' '+(n===1?a:(b||a+'s'));

// ---------- Sunday ----------
function renderSunday(){const i=cur,d=DATES[i],k=key(d),day=ensure(k),T=tallies(),bad=issues(d,T),f=filled(day),pr=problems(i,T);
 const ni=nextIdx(),past=d<today0();
 $('hsmall').textContent=(i===ni&&!past?'Next Sunday':past?'Past Sunday':'Sunday')+' · '+serviceTime();
 $('hdate').textContent=fmt(d,{month:'long',day:'numeric',year:'numeric'});
 $('prevSun').disabled=i===0;$('nextSun').disabled=i===DATES.length-1;
 $('hstat').innerHTML=pill('g',f+' of '+SLOTS+' filled')+(pr.length?pill('w','⚠ '+plural(pr.length,'thing')+' to fix'):pill('ok','✓ All set'));
 $('lineup').innerHTML=GROUPS.map(g=>`<h3 class="sec">${g.name}</h3><div class="card">`+g.ids.map(id=>{const r=RO(id),names=day[id],why=names.filter(p=>p&&bad[p]).map(p=>'⚠ '+esc(p)+' '+esc(bad[p]));
  const open=names.some(p=>!p);
  return `<div class="r1 ${why.length||open?'bad':''}"><span class="ric">${svg(id)}</span><div class="rb"><div class="rl">${r.name}${r.n>1?' · '+r.n:''}</div><div class="who">`+
   names.map((p,j)=>p?`<button class="nm${bad[p]?' isbad':''}" data-r="${id}" data-j="${j}" aria-label="${esc(r.one)}${r.n>1?' '+(j+1):''}: ${esc(p)}${isPin(k,id,j)?', set by hand':''}. Tap to replace">${av(p)}<span>${esc(p)}</span>${isPin(k,id,j)?'<span class="pinm" title="Set by hand">✎</span>':''}</button>`
    :`<button class="nm open" data-r="${id}" data-j="${j}" aria-label="${esc(r.one)}${r.n>1?' '+(j+1):''} is open. Tap to fill"><span>Open slot</span><b>Fill</b></button>`).join('')+
   `</div>${why.length?`<div class="why">${why.join('<br>')}</div>`:''}</div></div>`}).join('')+'</div>').join('');
 const ol=outs[k]||[];
 $('outrow').innerHTML=ol.length?`<span>Can’t make it this Sunday:</span>${ol.map(p=>`<button data-back="${esc(p)}" aria-label="${esc(p)} can make it after all">${esc(p)} ✕</button>`).join('')}`:'';
 $('outrow').hidden=!ol.length;
 $('sampleBanner').hidden=!sample;$('dirtyBanner').hidden=!dirty||sample}
function goSunday(i){cur=Math.max(0,Math.min(DATES.length-1,i));month=DATES[cur].getMonth();all()}
$('prevSun').onclick=()=>goSunday(cur-1);$('nextSun').onclick=()=>goSunday(cur+1);
$('lineup').addEventListener('click',e=>{const b=e.target.closest('button.nm');if(b)openReplace(b.dataset.r,+b.dataset.j)});
$('outrow').addEventListener('click',e=>{const b=e.target.closest('button[data-back]');if(!b)return;const k=key(DATES[cur]);outs[k]=(outs[k]||[]).filter(p=>p!==b.dataset.back);if(!outs[k].length)delete outs[k];save();all();toast(b.dataset.back+' can make it after all.')});

// ---------- replace sheet ----------
let R=null;
function snap(){return JSON.stringify({sched,pins,outs})}
function restore(sn){const o=JSON.parse(sn);sched=o.sched;pins=o.pins;outs=o.outs}
function undoTo(sn){restore(sn);save();all();toast('Undone.')}
function withUndo(msg,sn){toastAction(msg,'Undo',()=>undoTo(sn),20000)}
function candidates(rid,j){const i=cur,d=DATES[i],k=key(d),day=ensure(k),r=RO(rid),was=day[rid][j],T=tallies();
 const on=new Set();ROLES.forEach(x=>day[x.id].forEach((p,jj)=>{if(p&&!(x.id===rid&&jj===j))on.add(p)}));
 const list=team[rid].filter(p=>p!==was).map(p=>{let no='';
  const where=ROLES.find(x=>day[x.id].some((q,jj)=>q===p&&!(x.id===rid&&jj===j)));
  if(where)no='Already '+(where.id===rid?'on this Sunday':where.one.toLowerCase()+' this Sunday');
  else if(isAway(p,d))no='Away on this date';
  else if(isOut(k,p))no='Said they can’t make it';
  else{const q=clashWith(p,on);if(q)no='Kept apart from '+q+', who is on';else no=limitWhy(p,d,T,rid)}
  const m=T.mon[p+'|'+d.getMonth()]||0,y=T.tot[p]||0,adj=T.wk[p]&&(T.wk[p].has(i-1)||T.wk[p].has(i+1));
  const why=(m?'Serves '+plural(m,'time')+' this month':'Not serving yet this month')+' · '+y+' this year'+(adj?' · also on a Sunday next to this one':'');
  return {p,no,why,s:score(r,i,T,p)}});
 const ok=list.filter(x=>!x.no).sort((a,b)=>a.s-b.s),no=list.filter(x=>x.no);
 return {was,ok,no}}
function openReplace(rid,j){const r=RO(rid),d=DATES[cur],c=candidates(rid,j);
 R={rid,j,was:c.was,pick:c.ok.length?c.ok[0].p:''};
 $('rEye').textContent=r.one+(r.n>1?' '+(j+1):'')+' · '+fmt(d,{weekday:'short',month:'short',day:'numeric'});
 $('rTitle').textContent=c.was?'Who '+r.verb+' instead of '+c.was+'?':'Who '+r.verb+'?';
 const opt=(x,best)=>`<label class="opt${x.no?' no':''}${best?' best':''}"><input type="radio" name="rp" value="${esc(x.p)}" ${x.p===R.pick?'checked':''}>${av(x.p,'lg')}<span class="ot"><b>${esc(x.p)}</b>${best?' '+pill('ok','Best fit'):''}<small>${esc(x.no||x.why)}</small></span></label>`;
 $('rOpts').innerHTML=(c.ok.length?c.ok.map((x,n)=>opt(x,n===0)).join(''):`<p class="hint">No one else in ${esc(r.name.toLowerCase())} is free. You can still pick someone below, or leave it open.</p>`)+
  (c.no.length?`<p class="eyebrow" style="margin-top:12px">Not a good fit this Sunday</p>`+c.no.map(x=>opt(x)).join(''):'')+
  `<label class="opt"><input type="radio" name="rp" value="" ${R.pick===''?'checked':''}><span class="av emp" aria-hidden="true">–</span><span class="ot"><b>Leave open</b><small>Nobody for now</small></span></label>`+
  (team[rid].length<=1&&!c.was?'':'');
 $('rOutRow').hidden=!c.was;$('rOut').checked=true;$('rOutL').textContent=c.was?c.was+' can’t make it this Sunday':'';
 $('rBal').checked=true;$('rBalL').textContent='Re-balance '+fmt(d,{month:'long'})+' '+r.one.toLowerCase()+' turns';
 replaceRefresh();openModal('rmodal','rOk')}
function applyReplace(){const k=key(DATES[cur]),day=ensure(k),{rid,j,was,pick}=R;
 day[rid][j]=pick;if(pick)pins[k+'|'+rid+'|'+j]=true;else delete pins[k+'|'+rid+'|'+j];
 if(outs[k]&&pick)outs[k]=outs[k].filter(p=>p!==pick);
 if(was&&was!==pick&&$('rOut').checked&&!Object.values(day).flat().includes(was))(outs[k]=outs[k]||[]).includes(was)||(outs[k]=outs[k]||[]).push(was);
 if(outs[k]&&!outs[k].length)delete outs[k];
 return pick&&$('rBal').checked?resolveMonth(rid,DATES[cur].getMonth(),cur):[]}
function replaceRefresh(){const x=document.querySelector('#rOpts input:checked');R.pick=x?x.value:'';
 document.querySelectorAll('#rOpts .opt').forEach(l=>l.classList.toggle('sel',l.querySelector('input').checked));
 const r=RO(R.rid);$('rOk').textContent=R.pick?(R.was?'Replace with ':'Fill with ')+R.pick:'Leave it open';
 $('rBalRow').hidden=!R.pick;
 if(R.pick&&$('rBal').checked){const sn=snap();const ch=applyReplace();restore(sn);
  $('rPrev').textContent=ch.length?'Also changes: '+ch.join('; ')+'.':'No other Sundays change.'}
 else $('rPrev').textContent='Other Sundays stay as they are.';
 const chosen=document.querySelector('#rOpts .opt.sel.no small');$('rOk').title=chosen?chosen.textContent:''}
$('rOpts').addEventListener('change',replaceRefresh);$('rBal').onchange=replaceRefresh;$('rOut').onchange=replaceRefresh;
$('rCancel').onclick=()=>closeModal('rmodal');
$('rOk').onclick=()=>{const sn=snap(),{was,pick,rid}=R,r=RO(rid);const ch=applyReplace();save();closeModal('rmodal');all();
 withUndo((pick?(was?pick+' replaces '+was+'.':pick+' fills the '+r.one.toLowerCase()+' slot.'):'Slot left open.')+(ch.length?' Also changed: '+ch.join('; ')+'.':''),sn)};

// ---------- Sunday actions ----------
$('clear').onclick=()=>{closeMenus();const sn=snap(),k=key(DATES[cur]);ROLES.forEach(r=>sched[k][r.id]=Array(r.n).fill(''));Object.keys(pins).forEach(x=>{if(x.startsWith(k+'|'))delete pins[x]});save();all();withUndo('Sunday cleared.',sn)};
$('auto').onclick=()=>{closeMenus();const sn=snap(),k=key(DATES[cur]);fillDay(cur,tallies(k));save();all();withUndo('Refilled with whoever served least. Changes you made by hand stayed.',sn)};
function weekText(){const d=DATES[cur],day=ensure(key(d));
 return [(settings.name||'Worship team')+' line-up',fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+serviceTime()+' service','',...ROLES.map(r=>r.name+': '+(day[r.id].filter(Boolean).join(', ')||'open'))].join('\n')}
$('shareSun').onclick=async()=>{const text=weekText();
 if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({text});return}catch(e){if(e&&e.name==='AbortError')return}}
 toast(await copyText(text)?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};

// ---------- Month ----------
function renderMonth(){const T=tallies(),ms=DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month);
 $('mHead').textContent=fmt(new Date(year,month,1),{month:'long',year:'numeric'});
 const all=ms.flatMap(([,i])=>problems(i,T));
 $('mSub').textContent=plural(ms.length,'Sunday')+' · '+(all.length?plural(all.length,'thing')+' to fix':'all set');
 $('month').innerHTML=MON.map((m,i)=>`<option value="${i}" ${i===month?'selected':''}>${fmt(new Date(year,i,1),{month:'long'})}</option>`).join('');
 $('mPrev').disabled=month===0;$('mNext').disabled=month===11;
 $('segDays').setAttribute('aria-pressed',monthView==='days');$('segWho').setAttribute('aria-pressed',monthView==='who');
 $('mDays').hidden=monthView!=='days';$('mIssues').hidden=monthView!=='days';$('mWho').hidden=monthView!=='who';
 $('mIssues').innerHTML=all.length?`<div class="note warn"><b>To fix</b><ul>${all.map(x=>`<li><span>${dayStr(DATES[x.i])}: ${esc(x.text)}</span> <button class="linkb" data-go="${x.i}" data-r="${x.r||''}" data-j="${x.j==null?'':x.j}">Fix</button></li>`).join('')}</ul></div>`:'';
 $('mDays').innerHTML=ms.map(([d,i])=>{const k=key(d),day=ensure(k),bad=issues(d,T),pr=problems(i,T).length,np=Object.keys(pins).filter(x=>x.startsWith(k+'|')).length,no=(outs[k]||[]).length;
  return `<button class="mday" data-go="${i}"><span class="dbox"><small>${fmt(d,{month:'short'}).toUpperCase()}</small><b>${d.getDate()}</b></span><span class="ln">`+
   ROLES.map(r=>`<b>${r.tag}</b> ${day[r.id].map(p=>p?(bad[p]?`<span class="openn">${esc(p)}</span>`:esc(p)):'<span class="openn">Open</span>').join(', ')}`).join(' · ')+
   `<span class="pills">${pr?pill('w','⚠ '+plural(pr,'thing')+' to fix'):pill('ok','✓ All set')}${np?pill('a','✎ '+np+' set by hand'):''}${no?pill('a',plural(no,'person','people')+' can’t make it'):''}${i===cur?pill('cur','Showing on Sunday tab'):''}</span></span></button>`}).join('');
 const mc={};ms.forEach(([d])=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])if(p)mc[p]=(mc[p]||0)+1});
 const bars=(cnt,el)=>{const ps=people(),mx=Math.max(1,...ps.map(p=>cnt[p]||0));$(el).innerHTML=ps.sort((a,b)=>(cnt[b]||0)-(cnt[a]||0)||a.localeCompare(b)).map(p=>`<div class="ld"><span>${esc(p)}</span><i style="width:${(cnt[p]||0)/mx*100}%"></i><em>${cnt[p]||0}</em></div>`).join('')||'<p class="hint">No one on the team yet.</p>'};
 bars(mc,'mLoads');bars(T.tot,'loads')}
$('mPrev').onclick=()=>setMonth(month-1);$('mNext').onclick=()=>setMonth(month+1);
$('month').onchange=e=>setMonth(+e.target.value);
function setMonth(m){month=Math.max(0,Math.min(11,m));const f=DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month);const fut=f.find(([d])=>d>=today0());cur=(fut||f[0])[1];all()}
$('segDays').onclick=()=>{monthView='days';renderMonth()};$('segWho').onclick=()=>{monthView='who';renderMonth()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;cur=+b.dataset.go;month=DATES[cur].getMonth();location.hash='#sunday';all();scrollTo(0,0);
 if(b.dataset.r)setTimeout(()=>openReplace(b.dataset.r,+b.dataset.j),60)});
$('rebuildMonth').onclick=()=>{const idx=futureIdx(d=>d.getMonth()===month);if(!idx.length){toast('All Sundays in this month have passed.');return}
 const sn=snap();rebuild(idx);save();all();withUndo('Rebuilt '+plural(idx.length,'Sunday')+' in '+fmt(new Date(year,month,1),{month:'long'})+'. Changes you made by hand stayed.',sn)};
$('rebuildRest').onclick=()=>{const idx=futureIdx();const sn=snap();rebuild(idx);dirty=false;save();all();withUndo('Rebuilt '+plural(idx.length,'Sunday')+' from today. Changes you made by hand stayed.',sn)};

// year builder
function yearOptions(){const now=new Date(),ys=[now.getFullYear(),now.getFullYear()+1,now.getFullYear()+2];if(!ys.includes(year))ys.unshift(year);
 $('year').innerHTML=ys.map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}
$('buildYear').onclick=()=>{closeMenus();yearOptions();openModal('ymodal','gen')};
$('yCancel').onclick=()=>closeModal('ymodal');
$('gen').onclick=()=>{const sn=JSON.stringify({sched,pins,outs,year});const y=+$('year').value,keep=$('keepHand').checked;
 if(y!==year){year=y;if(keep){pins={};outs={}}}
 generate(keep);month=0;cur=nextIdx();month=DATES[cur].getMonth();closeModal('ymodal');all();
 toastAction('Built all '+DATES.length+' Sundays of '+year+'.'+(keep?' Changes you made by hand stayed.':''),'Undo',()=>{const o=JSON.parse(sn);year=o.year;DATES=sundays(year);restore(sn);save();all();toast('Undone.')},20000)};

// month summary and week preview (modals)
function monthText(){const L=[fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up',''];
 inMonth().forEach(([d])=>{const day=ensure(key(d));L.push(fmt(d,{weekday:'short',month:'short',day:'numeric'}));ROLES.forEach(r=>L.push(r.name+': '+(day[r.id].filter(Boolean).join(', ')||'open')));L.push('')});return L.join('\n')}
function inMonth(){return DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month)}
function openSum(){const ms=inMonth(),T=tallies(),who={},flags=[];
 $('ptitle').textContent=fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' line-up';
 $('psub').textContent=ms.length+' Sundays · '+serviceTime()+' service';
 $('pms').innerHTML=ms.map(([d,i])=>{const day=ensure(key(d));
  ROLES.forEach(r=>day[r.id].forEach(p=>{if(p)who[p]=(who[p]||0)+1}));problems(i,T).forEach(x=>flags.push(dayStr(d)+': '+x.text));
  return `<div class="ms"><h3>${dayStr(d)}</h3><dl>${ROLES.map(r=>`<dt>${r.name}</dt><dd>${day[r.id].map(p=>p?esc(p):'<span class="open">Open</span>').join(', ')}</dd>`).join('')}</dl></div>`}).join('');
 $('pwho').innerHTML=Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>`<span>${esc(p)}<b>${n}×</b></span>`).join('');
 const fl=[...new Set(flags)];$('pflag').innerHTML=fl.length?'<ul class="flag">'+fl.map(f=>`<li>${esc(f)}</li>`).join('')+'</ul>':'<p class="ok2">All set. Every slot filled, no conflicts.</p>';
 $('paway').innerHTML=rules.length?'<div class="chips">'+rules.map(g=>`<span>${esc(ruleText(g))}</span>`).join('')+'</div>':'<p class="sub">None.</p>';
 openModal('modal','pclose')}
$('msum').onclick=openSum;$('pclose').onclick=()=>closeModal('modal');
$('pcopy').onclick=async()=>{toast(await copyText(monthText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
$('ppdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.pdf',await schedulePdf([month],true));toast('PDF downloaded.')});
$('pxlsx').onclick=e=>busy(e.currentTarget,'Making file…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.xlsx',await makeWorkbook(sheetTabs([month])));toast('File downloaded.')});
function weekInfo(){const d=DATES[cur],day=ensure(key(d)),T=tallies(),bad=issues(d,T);return {d,day,bad,flags:problems(cur,T).map(x=>x.text)}}
function renderWeek(){const {d,day,bad,flags}=weekInfo();
 $('wdate').textContent=fmt(d,{month:'short',day:'numeric',year:'numeric'});
 $('wprev').disabled=cur===0;$('wnext').disabled=cur===DATES.length-1;
 $('wpage').innerHTML=`<div class="a4band"><svg viewBox="0 0 120 56" aria-hidden="true" fill="none" stroke="#f3d9e3" stroke-width=".6">${[0,1,2,3,4].map(i=>`<line x1="0" x2="120" y1="${8+i*8}" y2="${8+i*8}"/>`).join('')}<g fill="#ff6b3d" stroke="#ff6b3d" stroke-width="1.2">${[[14,40],[38,32],[62,24],[86,36],[108,16]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="4.4" ry="3.2" stroke="none"/><line x1="${x+4}" x2="${x+4}" y1="${y}" y2="${y-22}"/>`).join('')}</g></svg>
  <div class="tm">${esc(settings.name||'Worship team')}</div><h3>Sunday line-up</h3><p>${fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})} · ${esc(serviceTime())} service</p></div>
  <div class="a4body"><div class="a4roles">${ROLES.map(r=>`<div class="a4r"><span class="ic" style="display:grid;place-items:center;flex:none">${svg(r.id)}</span><div><small>${r.name}</small><b>${day[r.id].map(p=>p?(bad[p]?`<span class="open">${esc(p)}</span>`:esc(p)):'<span class="open">Open</span>').join(', ')}</b></div></div>`).join('')}</div>
  <h4>Needs attention</h4>${flags.length?'<ul>'+flags.map(f=>`<li>${esc(f)}</li>`).join('')+'</ul>':'<p>All set. Every slot filled, no conflicts.</p>'}
  ${rules.length?`<h4>Kept apart</h4><p>${rules.map(g=>esc(ruleText(g))).join('; ')}</p>`:''}</div>
  <div class="a4foot"><span>${esc(settings.name||'Worship team planner')}</span><span>Made ${fmt(new Date(),{month:'short',day:'numeric',year:'numeric'})}</span></div>`}
function goWeek(i){goSunday(i);renderWeek()}
$('wsum').onclick=()=>{renderWeek();openModal('wmodal','wclose')};
$('wclose').onclick=()=>closeModal('wmodal');
$('wprev').onclick=()=>goWeek(cur-1);$('wnext').onclick=()=>goWeek(cur+1);
$('wcopy').onclick=async()=>{toast(await copyText(weekText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
$('wprint').onclick=()=>{document.body.classList.add('pweek');addEventListener('afterprint',()=>document.body.classList.remove('pweek'),{once:true});print()};
async function weekPdf(){const {d,day,bad,flags}=weekInfo();
 const P=await pdfStart({title:(settings.name||'Worship team')+' line-up',sub:fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+'  ·  '+serviceTime()+' service',format:'a4'});
 P.table([{label:'Role',w:.4},{label:'Serving',w:.6}],ROLES.map(r=>[r.name,day[r.id].map(p=>p||'Open').join(', ')]),{size:12.5,boldFirst:true,flag:(row,i)=>i===1&&row[1].split(', ').some(n=>n==='Open'||bad[n])});
 P.head('Needs attention');if(flags.length)P.bullets(flags);else P.para('All set. Every slot filled, no conflicts.');
 if(rules.length){P.head('Kept apart');P.para(rules.map(ruleText).join('; '))}
 return P.finish((settings.name||'Worship team planner')+'  ·  made '+fmt(new Date(),{month:'short',day:'numeric',year:'numeric'}))}
$('wpdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(safeName((settings.name||'Worship team')+' line-up '+key(DATES[cur]))+'.pdf',await weekPdf());toast('A4 PDF downloaded.')});

// ---------- Team ----------
function renderTeam(){const T=tallies(),ps=people().sort((a,b)=>a.localeCompare(b));
 $('tCount').textContent=plural(ps.length,'person','people');
 $('tFilter').innerHTML=[['','Everyone',ps.length],...ROLES.map(r=>[r.id,r.tag,team[r.id].length])].map(([id,t,n])=>`<button class="chip" data-f="${id}" aria-pressed="${tFilter===id}">${t} <small>${n}</small></button>`).join('');
 const q=lc(tSearch.trim()),list=ps.filter(p=>(!tFilter||team[tFilter].includes(p))&&(!q||lc(p).includes(q)));
 $('tList').innerHTML=list.length?list.map(p=>{const l=limits[p]||{},meta=[];
   if(l.m)meta.push('Max '+l.m+' a month');if(l.y)meta.push('Max '+l.y+' a year');if(away[p])meta.push('Away '+away[p]);const ap=apartOf(p);if(ap.length)meta.push('Kept apart from '+ap.join(', '));
   const short=ROLES.filter(r=>team[r.id].includes(p)&&team[r.id].length<r.n);
   return `<button class="pp" data-p="${esc(p)}">${av(p,'lg')}<span class="pb"><b>${esc(p)}</b><span class="rc">${rolesOf(p).map(r=>`<span>${r.tag}</span>`).join('')}</span><span class="meta${away[p]||ap.length?' amb':''}">${esc(meta.join(' · ')||'No limits')}</span></span><span class="cnt"><b>${T.tot[p]||0}</b>Sundays</span></button>`}).join('')
  :`<p class="empty">${ps.length?'No one matches.':'No one on the team yet. Tap <b>+ Add people</b> to paste your names.'}</p>`;
 const need=ROLES.filter(r=>team[r.id].length<r.n);
 if(need.length&&ps.length)$('tList').insertAdjacentHTML('afterbegin',`<p class="note warn" style="margin:10px">Not enough people for: ${need.map(r=>esc(r.name.toLowerCase())+' (needs '+r.n+', has '+team[r.id].length+')').join(', ')}.</p>`);
 $('defm').value=String(defM);
 $('rLims').innerHTML=ROLES.map(r=>`<div class="rlim"><span class="ric">${svg(r.id,18)}</span><label for="rl-${r.id}">${r.name}</label><select id="rl-${r.id}" data-role="${r.id}"><option value="">No limit</option>${[1,2,3,4].map(n=>`<option value="${n}" ${roleLim[r.id]===n?'selected':''}>${n} a month each</option>`).join('')}</select></div>`).join('')}
$('tFilter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;tFilter=b.dataset.f===tFilter?'':b.dataset.f;renderTeam()});
$('tSearch').addEventListener('input',e=>{tSearch=e.target.value;renderTeam()});
$('tList').addEventListener('click',e=>{const b=e.target.closest('button.pp');if(b)openPerson(b.dataset.p)});
$('defm').onchange=e=>{defM=+e.target.value;teamChanged()};
$('rLims').addEventListener('change',e=>{const t=e.target;if(!t.dataset.role)return;roleLim[t.dataset.role]=+t.value||0;if(!roleLim[t.dataset.role])delete roleLim[t.dataset.role];teamChanged()});
function teamChanged(msg){dirty=true;if(sample)sample=false;save();all();if(msg)toast(msg)}

// rename someone everywhere
function renameAll(a,b){if(a===b)return;ROLES.forEach(r=>{team[r.id]=team[r.id].map(p=>p===a?b:p);team[r.id]=[...new Set(team[r.id])]});
 for(const k in sched)for(const r in sched[k])sched[k][r]=sched[k][r].map(p=>p===a?b:p);
 for(const k in outs)outs[k]=outs[k].map(p=>p===a?b:p);
 if(limits[a]){limits[b]=limits[a];delete limits[a]}if(away[a]){away[b]=away[a];delete away[a]}
 setRules(rulesFrom(rules.map(g=>g.map(p=>lc(p)===lc(a)?b:p))));setAway(away)}
let P=null;
function openPerson(p){const isNew=!people().includes(p);P={p,apart:apartOf(p)};
 $('pAv').innerHTML=av(p,'xl');$('pTitle').textContent=p;
 const T=tallies(),nx=futureIdx().find(i=>Object.values(ensure(key(DATES[i]))).flat().includes(p));
 $('pStat').textContent=(T.tot[p]||0)+' Sundays in '+year+(nx!=null?' · next: '+fmt(DATES[nx],{month:'short',day:'numeric'})+' ('+ROLES.find(r=>ensure(key(DATES[nx]))[r.id].includes(p)).one.toLowerCase()+')':'');
 $('pName').value=p;$('pNameMsg').textContent='';
 $('pRoles').innerHTML=ROLES.map(r=>`<label class="chip ck"><input type="checkbox" value="${r.id}" ${team[r.id].includes(p)?'checked':''}>${svg(r.id,16)}${r.tag}</label>`).join('');
 const l=limits[p]||{};
 $('pMonth').innerHTML=`<option value="">Team default (${defM?defM+' a month':'no limit'})</option>`+[1,2,3,4].map(n=>`<option value="${n}" ${+l.m===n?'selected':''}>${n} a month</option>`).join('');
 $('pYear').value=l.y||'';$('pAway').value=away[p]||'';awayCheck();
 renderApart();$('pDel').hidden=isNew;openModal('pmodal','pCancel')}
function renderApart(){$('pApart').innerHTML=P.apart.length?P.apart.map(q=>`<button class="chip x" data-q="${esc(q)}" aria-label="Remove ${esc(q)}">${esc(q)} ✕</button>`).join(''):'<span class="hint">No one.</span>';
 $('pApartAdd').innerHTML=`<option value="">Add someone…</option>`+people().filter(q=>q!==P.p&&!P.apart.includes(q)).sort((a,b)=>a.localeCompare(b)).map(q=>`<option>${esc(q)}</option>`).join('')}
$('pApart').addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(!b)return;P.apart=P.apart.filter(q=>q!==b.dataset.q);renderApart()});
$('pApartAdd').onchange=e=>{if(e.target.value){P.apart.push(e.target.value);renderApart();$('pApartAdd').focus()}};
function awayCheck(){const r=parseAwayStr($('pAway').value);$('pAwayMsg').textContent=r.bad.length?'Can’t read: '+r.bad.join(', ')+'. Write dates like Mar 7, Apr 11-25 or Jul.':'Dates they can’t serve, separated by commas. A month on its own means the whole month.';$('pAwayMsg').classList.toggle('err',!!r.bad.length);return !r.bad.length}
$('pAway').addEventListener('input',awayCheck);
$('pCancel').onclick=()=>closeModal('pmodal');
$('pSave').onclick=()=>{const old=P.p,name=$('pName').value.replace(/\s+/g,' ').trim();
 if(!name){$('pNameMsg').textContent='Add a name.';$('pName').focus();return}
 if(name!==old&&people().some(q=>lc(q)===lc(name)&&q!==old)){$('pNameMsg').textContent='Someone called '+name+' is already on the team.';$('pName').focus();return}
 if(!awayCheck()){$('pAway').focus();return}
 const roles=[...document.querySelectorAll('#pRoles input:checked')].map(x=>x.value);
 if(!roles.length){$('pNameMsg').textContent='Pick at least one role, or use Remove from team.';return}
 renameAll(old,name);const p=name;
 ROLES.forEach(r=>{const has=team[r.id].includes(p);if(roles.includes(r.id)&&!has)team[r.id].push(p);if(!roles.includes(r.id)&&has)team[r.id]=team[r.id].filter(x=>x!==p)});
 const m=+$('pMonth').value||'',y=parseInt($('pYear').value)||'';if(m||y)limits[p]={m,y};else delete limits[p];
 const aw=$('pAway').value.trim();if(aw)away[p]=aw;else delete away[p];setAway(away);
 const others=rules.map(g=>g.filter(q=>lc(q)!==lc(p))).filter(g=>g.length>1);P.apart.map(q=>q===old?p:q).forEach(q=>others.push([p,q]));setRules(rulesFrom(others));
 closeModal('pmodal');teamChanged('Saved '+p+'.')};
$('pDel').onclick=()=>{const p=P.p;if(!confirm('Remove '+p+' from the team?\n\nThey come off any Sunday from today on, and those slots are left open for you to fill.'))return;
 ROLES.forEach(r=>team[r.id]=team[r.id].filter(x=>x!==p));delete limits[p];delete away[p];setAway(away);
 setRules(rulesFrom(rules.map(g=>g.filter(q=>q!==p))));
 futureIdx().forEach(i=>{const k=key(DATES[i]),day=ensure(k);ROLES.forEach(r=>day[r.id]=day[r.id].map((x,j)=>{if(x===p){delete pins[k+'|'+r.id+'|'+j];return ''}return x}))});
 closeModal('pmodal');teamChanged(p+' removed from the team.')};

// add people
function lev(a,b){a=lc(a);b=lc(b);const m=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let prev=m[0];m[0]=i;for(let j=1;j<=b.length;j++){const t=m[j];m[j]=Math.min(m[j]+1,m[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}return m[b.length]}
function addPlan(){const ps=people(),names=parseNames($('aNames').value);
 return names.map(n=>{const ex=ps.find(p=>lc(p)===lc(n));if(ex)return {n,to:ex,kind:'same'};
  const near=ps.filter(p=>Math.min(p.length,n.length)>=4&&lev(p,n)<=(Math.min(p.length,n.length)>=8?2:1)).sort((a,b)=>lev(a,n)-lev(b,n))[0];
  const keepSep=($('aPrev').querySelector(`input[data-n="${CSS.escape(n)}"]`)||{}).checked;
  return near?{n,to:keepSep?n:near,kind:'near',near,keepSep:!!keepSep}:{n,to:n,kind:'new'}})}
function renderAdd(){const plan=addPlan(),roles=[...document.querySelectorAll('#aRoles input:checked')];
 $('aPrev').innerHTML=plan.length?'<div class="aprev">'+plan.map(x=>x.kind==='new'?`<div>${av(x.n)}<b>${esc(x.n)}</b> ${pill('ok','New')}</div>`
  :x.kind==='same'?`<div>${av(x.to)}<b>${esc(x.to)}</b> ${pill('g2','Already on the team: roles are added')}</div>`
  :`<div class="nearr">${av(x.n)}<span><b>${esc(x.n)}</b> looks like <b>${esc(x.near)}</b>. ${x.keepSep?'Adding as a different person.':'Treating as the same person.'}<label class="ck2"><input type="checkbox" data-n="${esc(x.n)}" ${x.keepSep?'checked':''}> It’s a different person</label></span></div>`).join('')+'</div>':'';
 $('aAdd').textContent=plan.length?'Add '+plural(plan.length,'person','people'):'Add';$('aAdd').disabled=!plan.length||!roles.length;
 $('aAdd').title=!roles.length?'Pick at least one role':''}
$('addPeople').onclick=()=>{$('aNames').value='';$('aRoles').innerHTML=ROLES.map(r=>`<label class="chip ck"><input type="checkbox" value="${r.id}">${svg(r.id,16)}${r.tag}</label>`).join('');renderAdd();openModal('amodal','aNames')};
$('aNames').addEventListener('input',renderAdd);$('aRoles').addEventListener('change',renderAdd);$('aPrev').addEventListener('change',renderAdd);
$('aCancel').onclick=()=>closeModal('amodal');
$('aAdd').onclick=()=>{const plan=addPlan(),roles=[...document.querySelectorAll('#aRoles input:checked')].map(x=>x.value);if(!plan.length||!roles.length)return;
 plan.forEach(x=>roles.forEach(r=>{if(!team[r].includes(x.to))team[r].push(x.to)}));
 closeModal('amodal');teamChanged('Added '+plural(plan.length,'person','people')+'. Rebuild from today on the Sunday tab when you’re ready.')};
function emptyTeam(){ROLES.forEach(r=>team[r.id]=[]);setRules('');setAway({});pins={};outs={};limits={};roleLim={};defM=0;sample=false;generate(false);dirty=false;save();all()}
$('startEmpty').onclick=()=>{emptyTeam();location.hash='#team';toast('Team cleared. Tap + Add people to paste your names.')};
$('emptyTeam').onclick=()=>{if(!confirm('Start with an empty team?\n\nThis removes everyone and empties every Sunday. Export the team to Excel first if you want a copy.'))return;emptyTeam();toast('Team cleared. Tap + Add people to paste your names.')};

// ---------- exports ----------
const roleCols=()=>ROLES.flatMap(r=>r.n>1?Array.from({length:r.n},(_,j)=>r.one+' '+(j+1)):[r.name]);
const inMonths=months=>DATES.filter(d=>!months||months.includes(d.getMonth()));
function yearRows(months){const rows=[['Date',...roleCols()]];inMonths(months).forEach(d=>{const day=ensure(key(d));rows.push([fmt(d,{weekday:'short',year:'numeric',month:'short',day:'numeric'}),...ROLES.flatMap(r=>day[r.id])])});return rows}
function countRows(months){const T={};inMonths(months).forEach(d=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])if(p)T[p]=(T[p]||0)+1});
 return [['Member','Roles','Sundays'],...people().map(p=>[p,rolesOf(p).map(r=>r.name).join(', '),T[p]||0]).sort((a,b)=>b[2]-a[2])]}
function sheetTabs(months){const one=months&&months.length===1;
 return [...(one?[]:teamTabs().slice(0,1)),{name:one?fmt(new Date(year,months[0],1),{month:'long'}):'Schedule '+year,rows:yearRows(months),widths:[20,...roleCols().map(()=>16)]},{name:'Who serves',rows:countRows(months),widths:[22,34,10]}]}
async function schedulePdf(months,withSummary){
 const title=(settings.name||'Worship team')+' schedule',T=tallies();let P=null;
 for(const m of months){const ms=DATES.filter(d=>d.getMonth()===m);
  const sub=fmt(new Date(year,m,1),{month:'long',year:'numeric'})+'  ·  '+ms.length+' Sundays  ·  '+serviceTime()+' service';
  if(!P)P=await pdfStart({title,sub,landscape:true});else{P.doc.addPage();P.band(title,sub)}
  const bad=ms.map(d=>issues(d,T));
  P.table([{label:'Sunday',w:.1},...ROLES.map(r=>({label:r.name,w:.9/ROLES.length}))],
   ms.map(d=>{const day=ensure(key(d));return [dayStr(d),...ROLES.map(r=>day[r.id].map(p=>p||'Open').join('\n'))]}),
   {size:10,boldFirst:true,flag:(row,i)=>{if(i===0)return false;const k=ms.findIndex(d=>dayStr(d)===row[0]);return row[i].split('\n').some(n=>n==='Open'||(bad[k]&&bad[k][n]))}});
  if(withSummary){const who={};ms.forEach(d=>{const day=ensure(key(d));for(const r in day)for(const p of day[r])if(p)who[p]=(who[p]||0)+1});
   P.head('Serving this month');P.para(Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>p+' ('+n+')').join(', ')||'No one yet.',10.5);
   if(rules.length){P.head('Kept apart');P.para(rules.map(ruleText).join('; '),10.5)}}
 }
 return P.finish((settings.name||'Worship team planner')+'  ·  made '+fmt(new Date(),{month:'short',day:'numeric',year:'numeric'}))}
function closeMenus(){document.querySelectorAll('details.menu[open]').forEach(d=>d.open=false)}
const menuBtn=()=>$('smenu').querySelector('summary');
const baseName=()=>safeName((settings.name||'Worship team')+' schedule '+year);
$('s-pdf').onclick=()=>{closeMenus();busy(menuBtn(),'Making PDF…',async()=>{saveFile(baseName()+'.pdf',await schedulePdf([0,1,2,3,4,5,6,7,8,9,10,11],false));toast('PDF downloaded: one page per month.')})};
$('s-xlsx').onclick=()=>{closeMenus();busy(menuBtn(),'Making file…',async()=>{saveFile(baseName()+'.xlsx',await makeWorkbook(sheetTabs()));toast('Downloaded. In Google Sheets use File, Import, Upload.')})};
$('s-gsheet').onclick=()=>{closeMenus();if(!settings.gid){toast('Add your Google OAuth client ID in Settings to save straight to Google Sheets.');return}
 const tp=googleToken();tp.catch(()=>{});
 busy(menuBtn(),'Saving to Google…',async()=>{const url=await createGoogleSheet(baseName(),sheetTabs(),tp);const t=$('toast');showSheetLink(t,url,'Your schedule is in Google Sheets.');t.classList.add('on');t.style.pointerEvents='auto';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.classList.remove('on');t.style.pointerEvents=''},9000)})};
$('s-copy').onclick=async()=>{closeMenus();const rows=yearRows();toast(await copyText(rows.map(r=>r.join('\t')).join('\n'))?'Copied '+(rows.length-1)+' Sundays. Click cell A1 in a sheet and paste.':'Your browser blocked copying.')};
function sheetNote(){$('s-gsheet-note').textContent=settings.gid?'Creates it in your Google Drive':'Set up in Settings first'}
document.addEventListener('settingschange',()=>{sheetNote();all()});sheetNote();

// team file (Excel)
function teamTabs(){const max=Math.max(0,...ROLES.map(r=>team[r.id].length));
 const rows=[ROLES.map(r=>r.name)];for(let i=0;i<max;i++)rows.push(ROLES.map(r=>team[r.id][i]||''));
 const lim=[['Name','Most Sundays a month','Most Sundays a year']];people().forEach(p=>{const l=limits[p]||{};if(l.m||l.y)lim.push([p,l.m||'',l.y||''])});
 lim.push([]);lim.push(['Everyone, most a month',defM||'']);ROLES.forEach(r=>{if(roleLim[r.id])lim.push(['Everyone in '+r.name+', most a month',roleLim[r.id]])});
 return [{name:'Team',rows,widths:ROLES.map(()=>20)},{name:'Considerations',rows:[['Never on the same Sunday'],...rules.map(g=>[g.join(' and ')])],widths:[50]},{name:'Limits',rows:lim,widths:[40,22,22]},
  {name:'Away',rows:[['Name','Away dates'],...Object.entries(away)],widths:[30,40]}]}
$('tx-out').onclick=e=>busy(e.currentTarget,'Making file…',async()=>{saveFile(safeName((settings.name||'Worship team')+' team')+'.xlsx',await makeWorkbook(teamTabs()));toast('Team file downloaded.')});
$('tx-in').onclick=()=>$('tx-file').click();
$('tx-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{await loadXlsx();const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
  const sh=n=>{const w=wb.Sheets[wb.SheetNames.find(x=>lc(x)===n)||''];return w?XLSX.utils.sheet_to_json(w,{header:1,defval:'',raw:false}):null};
  const T=sh('team')||XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:'',raw:false});
  const head=(T[0]||[]).map(x=>lc(String(x).trim()).replace(/s$/,''));const nt={};let found=0;
  ROLES.forEach(r=>{const c=[r.name,r.one,r.tag].map(x=>lc(x).replace(/s$/,'')).map(x=>head.indexOf(x)).find(c=>c>=0);if(c==null)return;found++;nt[r.id]=parseNames(T.slice(1).map(row=>String(row[c]||'')).join('\n'))});
  if(!found)throw new Error('no roles');
  ROLES.forEach(r=>{if(nt[r.id])team[r.id]=nt[r.id]});
  const C=sh('considerations');if(C)setRules(C.slice(1).map(row=>row.filter(x=>String(x).trim()).join(', ')).filter(Boolean).join('\n'));
  const L=sh('limits');if(L){limits={};roleLim={};L.slice(1).forEach(row=>{const a=String(row[0]||'').trim();if(!a)return;const m=parseInt(row[1])||0,y=parseInt(row[2])||0;
   if(/^everyone, most a month$/i.test(a)){defM=Math.min(3,m);return}
   const rr=a.match(/^everyone in (.+), most a month$/i);if(rr){const r=ROLES.find(x=>lc(x.name)===lc(rr[1]));if(r&&m)roleLim[r.id]=m;return}
   if(m||y)limits[a]={m:m||'',y:y||''}})}
  const A=sh('away');if(A){const o={};A.slice(1).forEach(row=>{const n=String(row[0]||'').trim(),t=String(row[1]||'').trim();if(n&&t)o[n]=t});setAway(o)}
  teamChanged('Loaded '+plural(people().length,'person','people')+' from '+f.name+'. Rebuild from today on the Sunday tab when you’re ready.')}
 catch(err){toast('That file doesn’t look like a team file. Use Export team to Excel to see the layout.')}};

// ---------- Google Drive ----------
function saveData(){return {app:'worship-team-planner',version:1,saved:new Date().toISOString(),schedule:load(KEYS.schedule),settings:{name:settings.name,time:settings.time}}}
const stamp=()=>{const d=new Date();return todayStr()+' '+pad2(d.getHours())+'-'+pad2(d.getMinutes())};
const dmsg=t=>{$('dmsg').textContent=t};
$('dsave').onclick=e=>{save();
 if(!settings.gid){saveFile(safeName((settings.name||'Worship team')+' schedule '+stamp())+'.json',new Blob([JSON.stringify(saveData(),null,1)],{type:'application/json'}));dmsg('Downloaded a copy. To save into Google Drive, add your Google client ID in Settings.');return}
 const tp=googleToken(SCOPE_DRIVE);tp.catch(()=>{});
 busy(e.currentTarget,'Saving…',async()=>{const f=await driveSaveJson(safeName((settings.name||'Worship team')+' schedule '+stamp())+'.json',saveData(),tp);
  dmsg('Saved to Google Drive as “'+f.name+'” at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.');toast('Saved to Google Drive.')},$('dmsg'))};
$('dopen').onclick=e=>{closeMenus();if(!settings.gid){toast('Add your Google OAuth client ID in Settings first. To load a file from your device, use Settings, Restore from backup.');return}
 const tp=googleToken(SCOPE_DRIVE);tp.catch(()=>{});
 busy($('dsave'),'Opening…',async()=>{const got=await driveLatestJson(tp);
  if(!got){dmsg('No saved files in that Drive folder yet.');return}
  const d=got.data;if(!d||d.app!=='worship-team-planner'||!d.schedule||!d.schedule.team){dmsg('The newest file in the folder, “'+got.file.name+'”, isn’t a schedule from this site.');return}
  const when=fmt(new Date(got.file.createdTime),{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  if(!confirm('Open “'+got.file.name+'”, saved '+when+'?\n\nIt replaces the team and schedule on this device.'))return;
  store(KEYS.schedule,d.schedule);if(d.settings){if(d.settings.name!=null)settings.name=d.settings.name;if(d.settings.time)settings.time=d.settings.time;store(KEYS.settings,settings)}
  dmsg('Opened “'+got.file.name+'”. Reloading…');setTimeout(()=>location.reload(),500)},$('dmsg'))};

// ---------- start ----------
function all(){renderSunday();renderMonth();renderTeam()}
{const st=load(KEYS.schedule),now=new Date(),y0=now.getMonth()===11?now.getFullYear()+1:now.getFullYear();
 if(st&&st.team){limits=st.limits||{};roleLim=st.roleLim||{};defM=st.defM||0;team=st.team;rulesTxt=st.rulesTxt||'';year=st.year||y0;sched=st.sched||{};sample=!!st.sample;pins=st.pins||{};outs=st.outs||{};setAway(st.away||{});dirty=!!st.dirty;DATES=sundays(year)}
 else{sample=true;limits={'Grace Uy':{m:2},'Joy Santos':{m:2},'Mark Reyes':{y:20}};team=JSON.parse(JSON.stringify(SAMPLE));rulesTxt=SAMPLE_RULES;setAway(SAMPLE_AWAY);year=y0;DATES=sundays(year)}
 ROLES.forEach(r=>team[r.id]=(team[r.id]||[]).filter(Boolean));setRules(rulesTxt);
 if(!Object.keys(sched).length)generate(false);
 cur=nextIdx();month=DATES[cur].getMonth()}
window.teamPeople=()=>people();
all();route();
})();
