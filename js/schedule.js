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
 juniors:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 7h6"/>',
 speaker:'<path d="M4 6h11a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H10l-4 4v-4H4z"/><path d="M8 9.5h6M8 12h4"/>',
 rehearsal:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2.5h6v3.5H9zM9 11h6M9 15h4"/>'
};
const svg=(id,s)=>`<svg width="${s||20}" height="${s||20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;
// name: list heading; one: one person; tag: short label; verb: for "Who ___?"
const ROLES=[
 {id:'lead',name:'Worship leader',one:'Worship leader',tag:'Lead',verb:'leads',n:1},
 {id:'guitar',name:'Guitarists',one:'Guitarist',tag:'Guitar',verb:'plays guitar',n:2},
 {id:'bass',name:'Bassist',one:'Bassist',tag:'Bass',verb:'plays bass',n:1},
 {id:'piano',name:'Pianist',one:'Pianist',tag:'Piano',verb:'plays piano',n:1},
 {id:'cajon',name:'Cajonist',one:'Cajonist',tag:'Cajon',verb:'plays cajon',n:1},
 {id:'singers',name:'Singers',one:'Singer',tag:'Singer',verb:'sings',n:3,x:6},
 {id:'rehearsal',name:'Rehearsal leader',one:'Rehearsal leader',tag:'Rehearsal',verb:'leads rehearsal',n:1},
 {id:'kids',name:'Kids teachers',one:'Kids teacher',tag:'Kids',verb:'teaches the kids',n:1},
 {id:'juniors',name:'Juniors teachers',one:'Juniors teacher',tag:'Juniors',verb:'teaches the juniors',n:1},
 {id:'ushers',name:'Ushers',one:'Usher',tag:'Usher',verb:'ushers',n:2},
 {id:'speaker',name:'Speaker',one:'Speaker',tag:'Speaker',verb:'speaks',n:1}];
// Worship shows the worship team; the Sunday school teachers and the ushers each have their own section (Teaching, Ushers).
const GROUPS=[{name:'Worship Team',ids:['lead','guitar','bass','piano','cajon','singers','rehearsal']}];
// Worship Speaker: one speaker a Sunday. A speaker may also be on the Worship Team, but never on the same Sunday.
const TEACH=['kids','juniors'],USH=['ushers'],SPK=['speaker'],DUTY=[...TEACH,...USH,...SPK];
const WR=ROLES.filter(r=>!DUTY.includes(r.id)),TR=ROLES.filter(r=>TEACH.includes(r.id)),UR=ROLES.filter(r=>USH.includes(r.id)),SR=ROLES.filter(r=>SPK.includes(r.id)),WIDS=WR.map(r=>r.id);
const grpOf=id=>TEACH.includes(id)?'t':USH.includes(id)?'u':SPK.includes(id)?'s':'w';
const GNAME={w:'Worship Team',t:'Teaching',u:'Ushers',s:'Worship Speaker'};
// The rehearsal leader may also hold one Worship Team role on the same Sunday. Every other role is one per person per Sunday.
const WT=['lead','guitar','bass','piano','cajon','singers'];
// Singers: 3 places a Sunday, up to 6. The extra places a Sunday uses are those with a name in them, plus any just added on screen.
const NX=r=>r.x||r.n,sgx={};
const cntOf=(k,r)=>{if(!r.x)return r.n;let l=0;((sched[k]||{})[r.id]||[]).forEach((p,j)=>{if(p)l=j+1});return Math.max(r.n,l,Math.min(r.x,sgx[k]||0))};
const okPair=(a,b)=>(a==='rehearsal'&&WT.includes(b))||(b==='rehearsal'&&WT.includes(a));
const canAdd=(used,p,rid)=>!used.has(p)||used.get(p).every(x=>okPair(x,rid));
const useAdd=(used,p,rid)=>{if(!used.has(p))used.set(p,[]);used.get(p).push(rid)};
const RO=id=>ROLES.find(r=>r.id===id);
const SAMPLE={lead:['Mark Reyes','Joy Santos','Daniel Cruz'],guitar:['Paolo Lim','Ben Torres','Grace Uy','Josh Navarro'],bass:['Ella Ramos','Carlo Dizon'],
 piano:['Hannah Go','Miguel Tan'],cajon:['Rico Bautista','Sam Villanueva'],singers:['Joy Santos','Anna Reyes','Kim Lopez','Bea Garcia','Leah Mendoza','Grace Uy'],
 ushers:['Tony Aquino','Rosa Flores','Jun Castillo','Mia Pascual'],
 kids:['Liza Ramos','Carmen Dela Cruz','Rey Santos','Kim Lopez'],juniors:['Nina Villa','Paul Mendoza','Ana Torres'],rehearsal:['Daniel Cruz','Grace Uy','Hannah Go']};
const SAMPLE_RULES='Anna Reyes and Mark Reyes\nBen Torres and Kim Lopez';
const SAMPLE_AWAY={'Joy Santos':'Mar 7, Apr 11-25','Ella Ramos':'Jul'};
const slotCount=()=>WR.reduce((a,r)=>a+r.n,0);
const key=d=>d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
const dOfK=k=>{const [y,m,d]=String(k).split('-').map(Number);return new Date(y,m-1,d)};
const lc=s=>String(s).toLowerCase();
let rl={piano:true,first:''},sample=false,roleLim={},limits={},defM=0,team={},rulesTxt='',year=2027,sched={},cur=0,month=0,rules=[],apart={},dirty=false,pins={},outs={},away={},awayMap={};
let tFilter='',tSearch='',monthView='days';
// pins: slots set by hand ('day|role|slot'); outs: people who can't make a Sunday (day -> [names]); away: name -> "Mar 7, Apr 11-25"
const isPin=(k,r,j)=>!!pins[k+'|'+r+'|'+j];
const isOut=(k,p)=>(outs[k]||[]).includes(p);

// ---------- who is using the app ----------
// With a spreadsheet connected, people log in. Full Access changes everything; the other admins change only their own rows;
// Users see their own Sundays, and the whole line-up for the month of the coming Sunday.
const EDITS={wt:[...WT,'rehearsal','speaker'],ss:['kids','juniors'],us:['ushers'],user:[]};
const ACCESS_LABEL={super:'Super User',full:'Full Access',wt:'Worship Team admin',ss:'Sunday School Teachers admin',us:'Usher admin',user:'Member',student:'Junior student'};
let readOnly=false,outWhy={};
const ON=()=>!!(window.BHBC&&BHBC.online);
const access=()=>ON()?((BHBC.me&&BHBC.me.access)||'user'):'full';
const fullish=a=>a==='full'||a==='super';
// extra tabs from the Access tab (Schedules, Survey, Finance); a Super User has them all
const hasTab=t=>ON()&&(access()==='super'||((BHBC.me&&BHBC.me.tabs)||[]).includes(t));window.hasTab=hasTab;
const isFull=()=>!readOnly&&fullish(access());
const isStudent=()=>ON()&&access()==='student'; // a child of the Juniors class: only that class
const isAdmin=()=>access()!=='user'&&!isStudent();
// the Teaching and Usher admins keep their own lists (the server takes only their roles from a team change)
const listAdmin=()=>!readOnly&&ON()&&(access()==='ss'||access()==='us');
// Worship Team admins add people to the worship team; changing and removing stays with Full Access (a script from before v3.77 can't do it)
let wtAdd=false;const teamAdd=()=>!readOnly&&ON()&&access()==='wt'&&wtAdd;
const canEdit=rid=>!readOnly&&(fullish(access())||(EDITS[access()]||[]).includes(rid));
const canEditAny=()=>ROLES.some(r=>canEdit(r.id));
const myName=()=>ON()&&BHBC.me?BHBC.me.name:'';
const limitedView=()=>ON()&&(access()==='user'||isStudent());
const userIdx=()=>{const n=DATES[nextIdx()];return DATES.map((d,i)=>[d,i]).filter(([d])=>d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth()).map(([,i])=>i)};
const navRange=()=>{if(limitedView()){const u=userIdx();return u.length?[u[0],u[u.length-1]]:[cur,cur]}return [0,DATES.length-1]};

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
window.BHBC_AWAY=isAway;
function sundays(y){const out=[],d=new Date(y,0,1);while(d.getDay())d.setDate(d.getDate()+1);while(d.getFullYear()===y){out.push(new Date(d));d.setDate(d.getDate()+7)}return out}
let DATES=sundays(year);
const today0=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
const futureIdx=f=>DATES.map((d,i)=>[d,i]).filter(([d])=>d>=today0()&&(!f||f(d))).map(([,i])=>i);
const nextIdx=()=>{const f=futureIdx();return f.length?f[0]:0};

function stateObj(){return {team,limits,away,rules:{rulesTxt,defM,roleLim,rl},sched,pins,outs,outWhy,year}}
function save(){if(!ON()||canEdit('rehearsal'))syncRL();
 if(ON()){keep();pushSoon();return}
 store(KEYS.schedule,{team,rulesTxt,year,sched,limits,defM,roleLim,sample,pins,outs,away,dirty,rl})}

// ---------- keeping the spreadsheet in step ----------
// base = what the spreadsheet has, as far as we know. Each save sends only what changed since then.
const CACHE='bhbc-cache';
let base=null,myVer=0,myCm,pushT=0,pushing=false,pullT=0,myStamp='',loading=false;
// the copy on this phone; its stamp says which spreadsheet data it matches, and is left out while changes wait to be saved
function keep(){const now=clone(stateObj()),clean=base&&!diffOps(base,now).length;store(CACHE,{me:myName(),ver:myVer,stamp:clean?myStamp:'',data:church?Object.assign({},now,{church}):now})}
// the stamp to send with the first load: only when this phone also has the other tabs' copies
function haveStamp(){const c=load(CACHE),me=BHBC.me;if(!c||!c.stamp||!me||c.me!==me.name)return '';
 if(!c.data||!c.data.church)return ''; // a copy from before v3.62 has no prayer meeting link
 const keys=['bhbc-pm','bhbc-surv','bhbc-cal'].concat(hasTab('finance')?['bhbc-fin']:[]);
 // a copy from before the script had announcements is not complete, even when the sheet has not changed since
 const an=load('bhbc-ann');if(!an||an.me!==me.name||!an.d||an.d.old||!Array.isArray(an.d.list))return '';
 const pc=load('bhbc-pc');if(!pc||pc.me!==me.name||!pc.d||pc.d.old||!Array.isArray(pc.d.list))return '';
 const pi=load('bhbc-pics');if(!pi||pi.me!==me.name||!pi.ok)return ''; // a copy from before the profile photos
 return keys.every(k=>{const x=load(k);return x&&x.me===me.name})?c.stamp:''}
// changes made on the phone's copy while the load was on its way, put back on top of the newest data
function replay(ops){ops.forEach(o=>{
 if(o.t==='cell'){const day=sched[o.k]||(sched[o.k]=Object.fromEntries(ROLES.map(r=>[r.id,Array(r.n).fill('')])));(day[o.r]||(day[o.r]=[]))[o.j]=o.p;const pk=o.k+'|'+o.r+'|'+o.j;if(o.hand&&o.p)pins[pk]=true;else delete pins[pk]}
 else if(o.t==='out'){const l=outs[o.k]||[];if(o.on){if(!l.includes(o.name))l.push(o.name);outs[o.k]=l;if(o.why)outWhy[o.k+'|'+o.name]=o.why}else{outs[o.k]=l.filter(p=>p!==o.name);if(!outs[o.k].length)delete outs[o.k];delete outWhy[o.k+'|'+o.name]}}
 else if(o.t==='teamadd'){for(const r in o.add)o.add[r].forEach(p=>{if(team[r]&&!team[r].includes(p))team[r].push(p)})}
 else if(o.t==='team'){team=o.team;limits=o.limits;setAway(o.away)}
 else if(o.t==='rules'){setRules(o.rulesTxt||'');defM=+o.defM||0;roleLim=o.roleLim||{};rl=Object.assign({piano:true,first:''},o.rl||{})}})}
const clone=o=>JSON.parse(JSON.stringify(o));
function syncStat(t,cls){const el=$('syncStat');el.textContent=t||'';el.hidden=!t;el.className='syncstat'+(cls?' '+cls:'')}
function diffOps(a,b){const ops=[],keys=new Set([...Object.keys(a.sched),...Object.keys(b.sched)]);
 keys.forEach(k=>ROLES.forEach(r=>{for(let j=0;j<NX(r);j++){const pa=((a.sched[k]||{})[r.id]||[])[j]||'',pb=((b.sched[k]||{})[r.id]||[])[j]||'',ha=!!a.pins[k+'|'+r.id+'|'+j],hb=!!b.pins[k+'|'+r.id+'|'+j];
  if(pa!==pb||(ha!==hb&&(pa||pb)))ops.push({t:'cell',k,r:r.id,j,p:pb,hand:hb})}}));
 new Set([...Object.keys(a.outs),...Object.keys(b.outs)]).forEach(k=>{const A=a.outs[k]||[],B=b.outs[k]||[];
  B.filter(p=>!A.includes(p)).forEach(p=>ops.push({t:'out',k,name:p,on:true,why:b.outWhy[k+'|'+p]||''}));
  A.filter(p=>!B.includes(p)).forEach(p=>ops.push({t:'out',k,name:p,on:false}))});
 if(teamAdd()){const add={};WR.forEach(r=>{const l=(b.team[r.id]||[]).filter(p=>!(a.team[r.id]||[]).includes(p));if(l.length)add[r.id]=l});if(Object.keys(add).length)ops.push({t:'teamadd',add})}
 if(JSON.stringify([a.team,a.limits,a.away])!==JSON.stringify([b.team,b.limits,b.away]))ops.push({t:'team',team:b.team,limits:b.limits,away:b.away});
 if(JSON.stringify(a.rules)!==JSON.stringify(b.rules))ops.push(Object.assign({t:'rules'},b.rules));
 return ops.filter(o=>o.t==='cell'?canEdit(o.r):o.t==='out'?!readOnly&&(isAdmin()||o.name===myName()):o.t==='teamadd'||isFull()||listAdmin())}
function pushSoon(){clearTimeout(pushT);pushT=setTimeout(push,300)}
async function push(){if(!ON()||!base||pushing||readOnly||loading)return;const now=clone(stateObj()),ops=diffOps(base,now);if(!ops.length)return;
 pushing=true;syncStat('Saving to the spreadsheet…');
 try{const j=await BHBC.call('save',{ops,bg:1});if(!j.ok)throw new Error(j.error||'Not saved.');
  if(j.warm)BHBC.call('ver',{warm:1}).catch(()=>{}); // the script makes its new copy of the data after it has answered
  // the stamp stays good only if this save was the only change since (version one up)
  myStamp=myStamp&&myStamp.split('|')[0]===String(myVer)&&j.ver===myVer+1?[j.ver].concat(myStamp.split('|').slice(1)).join('|'):'';
  base=now;myVer=j.ver;pushing=false;syncStat('');keep();
  if(j.rejected){toast('Some changes aren’t allowed for your account, so they were undone.');pull(false)}
  else if(diffOps(base,clone(stateObj())).length)pushSoon()}
 catch(e){pushing=false;syncStat('Not saved to the spreadsheet yet. Trying again…','warn');clearTimeout(pushT);pushT=setTimeout(push,10000)}}
// church name and service time come from the spreadsheet (Rules tab) for everyone
let church=null,joinWant=null;
// The online link of the prayer meetings. It is kept in the spreadsheet and comes only to people who are logged in, never in this code.
window.BHBC_JOIN={raw:()=>church?church.pm:undefined,want:v=>{joinWant=v},
 url:note=>{const u=church&&church.pm||'';return /^https:\/\/\S+$/i.test(u)&&!/\bno (prayer )?meeting|cancel/i.test(note||'')?u:''},
 btn(note,cls){const u=this.url(note);return u?`<a class="joinb${cls?' '+cls:''}" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="12.5" height="12" rx="3"/><path d="M15 10.5l6-3.5v10l-6-3.5z"/></svg><span>Join<span class="jo"> online</span></span></a>`:''}};
function applyChurch(c){if(!c)return;church={name:c.name||'',time:c.time||'',pm:c.pm};settings.name=church.name;settings.time=church.time||'9:00 AM';store(KEYS.settings,settings);applyName()}
function applyData(d){applyChurch(d.church);team={};ROLES.forEach(r=>team[r.id]=((d.team||{})[r.id]||[]).slice());limits=d.limits||{};setAway(d.away||{});
 const ru=d.rules||{};setRules(ru.rulesTxt||'');defM=+ru.defM||0;roleLim=ru.roleLim||{};rl=Object.assign({piano:true,first:''},ru.rl||{});
 sched=d.sched||{};pins=d.pins||{};outs=d.outs||{};outWhy=d.outWhy||{};sample=false;dirty=false;
 // the year shown: the year of the first scheduled Sunday from today; with nothing scheduled, this year (next year in December)
 const t0=today0(),ks=Object.keys(sched).map(k=>[k,k.split('-').map(Number)]).map(([k,[y,m,d]])=>[k,new Date(y,m-1,d)]).sort((a,b)=>a[1]-b[1]);
 const fut=ks.find(([,d])=>d>=t0),y0=t0.getMonth()===11?t0.getFullYear()+1:t0.getFullYear();
 year=fut?fut[1].getFullYear():ks.length?ks[ks.length-1][1].getFullYear():y0;DATES=sundays(year);
 if(cur>=DATES.length||!base)cur=nextIdx();
 if(limitedView()){const u=userIdx();if(u.length&&!u.includes(cur))cur=u.find(i=>DATES[i]>=today0())??u[0]}
 month=DATES[cur].getMonth()}
async function pull(first){if(!ON()||!BHBC.me)return;
 loading=true;
 try{const have=first?haveStamp():'',d=await BHBC.call('load',have?{have}:{});if(!d.ok)throw new Error(d.error||'Could not load.');
  if(d.same){ // nothing changed since this phone's copy: keep using it
   loading=false;BHBC.setMe(d.me);readOnly=false;myVer=d.ver;myCm=d.cm;wtAdd=!!d.wtAdd;myStamp=d.stamp;if(!base)base=clone(stateObj());
   syncStat('');applyAccess();save();all();return}
  const mine=base?diffOps(base,clone(stateObj())):[];
  // first time with the spreadsheet: a Super User's own church name and time go up to the sheet
  const c0=d.church||{},seed=first&&d.me&&d.me.access==='super'&&!c0.name&&!!settings.name;
  if(seed)d.church={pm:c0.pm,name:settings.name,time:c0.time&&c0.time!=='9:00 AM'?c0.time:(settings.time||'9:00 AM')};
  loading=false;BHBC.setMe(d.me);readOnly=false;myVer=d.ver;myCm=d.cm;wtAdd=!!d.wtAdd;myStamp=d.stamp||'';applyData(d);document.dispatchEvent(new CustomEvent('bhbcdata',{detail:d}));if(seed){church=null;sendSuper(false)}base=clone(stateObj());syncStat('');applyAccess();
  if(mine.length){replay(mine.filter(o=>o.t==='cell'?canEdit(o.r):o.t==='out'?isAdmin()||o.name===myName():o.t==='teamadd'||isFull()||listAdmin()));toast('Your changes are being saved.')}
  if(first&&isFull()&&!Object.values(sched).some(day=>Object.values(day).flat().some(Boolean)))firstFill();else save();
  all();route()}
 catch(e){loading=false;if(!BHBC.me)return;readOnly=true;applyAccess();all();
  syncStat(navigator.onLine===false?'You’re offline. Showing the last copy; changes are off until you’re back online.':'Can’t reach the spreadsheet. Showing the last copy; changes are off for now.','warn');
  clearTimeout(pullT);pullT=setTimeout(()=>pull(first),30000)}}
// the spreadsheet has no line-ups yet: copy this device's, or build the year from the Team tab
function firstFill(){const old=load(KEYS.schedule);
 const has=old&&!old.sample&&old.sched&&Object.values(old.sched).some(day=>Object.values(day).flat().some(Boolean));
 if(has&&confirm('The spreadsheet has no line-ups yet.\n\nCopy the '+(old.year||'')+' line-ups saved on this device into the spreadsheet?\n\nChoose Cancel to build a new year from the spreadsheet’s Team tab instead.')){
  year=old.year||year;DATES=sundays(year);sched=old.sched;pins=old.pins||{};outs=old.outs||{};
  if(old.rulesTxt)setRules(old.rulesTxt);if(old.defM)defM=old.defM;if(old.roleLim)roleLim=old.roleLim;if(old.rl)rl=Object.assign({piano:true,first:''},old.rl);
  const ps=new Set(people());for(const p in old.limits||{})if(ps.has(p))limits[p]=old.limits[p];
  for(const p in old.away||{})if(ps.has(p))away[p]=old.away[p];setAway(away);
  cur=nextIdx();month=DATES[cur].getMonth();save();toast('Copying this device’s line-ups into the spreadsheet…')}
 else if(people().length){generate(false);cur=nextIdx();month=DATES[cur].getMonth();toast('Built '+year+' from the spreadsheet’s Team tab and saved it there.')}
 else save()}
async function check(){if(!ON()||!BHBC.me||pushing||loading||document.querySelector('.modal:not([hidden])'))return;
 if(readOnly){pull(false);return}
 try{const j=await BHBC.call('ver');if(j.ok&&(j.ver!==myVer||j.cm!==myCm)&&!pushing)pull(false)}catch(e){}}

// who leads rehearsal: the chosen person whenever they serve on the Worship Team, otherwise the pianist
function prefRL(day){const on=new Set(WT.flatMap(id=>day[id]||[]).filter(Boolean));
 if(rl.first&&on.has(rl.first))return rl.first;if(rl.piano&&day.piano&&day.piano[0])return day.piano[0];return ''}
function syncRL(){let T=null;futureIdx().forEach(i=>{const k=key(DATES[i]);if(!sched[k])return;const day=ensure(k);if(isPin(k,'rehearsal',0))return;
 const p=prefRL(day);if(p){day.rehearsal[0]=p;return}
 if(!WT.some(id=>day[id].some(Boolean))){day.rehearsal[0]='';return}
 if(!day.rehearsal[0]||!WT.some(id=>day[id].includes(day.rehearsal[0]))&&!team.rehearsal.includes(day.rehearsal[0])){day.rehearsal[0]='';if(team.rehearsal.length){T=T||tallies();fillDay(i,T,'rehearsal',null,true)}}})}

const limM=p=>+((limits[p]||{}).m||defM)||Infinity;
const limY=p=>+((limits[p]||{}).y||0)||Infinity;
const rmonKey=(r,p,d)=>r+'|'+p+'|'+d.getMonth();
const atLimit=(p,d,T,r,already)=>!already&&((T.mon[p+'|'+d.getMonth()]||0)>=limM(p)||(T.tot[p]||0)>=limY(p))||(!!r&&!!roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>=roleLim[r]);
function limitWhy(p,d,T,r,already){if(!already&&(T.mon[p+'|'+d.getMonth()]||0)>=limM(p))return 'At their limit of '+limM(p)+' a month';if(!already&&(T.tot[p]||0)>=limY(p))return 'At their limit of '+limY(p)+' a year';
 if(r&&roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>=roleLim[r])return 'At the '+RO(r).one.toLowerCase()+' limit of '+roleLim[r]+' a month';return ''}
// tallies from the whole year, optionally skipping one Sunday
// tot and mon count Sundays served (two roles on one Sunday count once); byRole and rmon count turns in each role
function tallies(skip){const T={tot:{},byRole:{},wk:{},mon:{},rmon:{}};DATES.forEach((d,i)=>{const k=key(d);if(k===skip||!sched[k])return;const seen=new Set();for(const r in sched[k])for(const p of sched[k][r]){if(!p)continue;addT(T,r,p,i,seen.has(p));seen.add(p)}});return T}
function addT(T,r,p,i,already){const d=DATES[i];if(!already){T.tot[p]=(T.tot[p]||0)+1;T.mon[p+'|'+d.getMonth()]=(T.mon[p+'|'+d.getMonth()]||0)+1}T.byRole[r+'|'+p]=(T.byRole[r+'|'+p]||0)+1;(T.wk[p]=T.wk[p]||new Set()).add(i);T.rmon[rmonKey(r,p,d)]=(T.rmon[rmonKey(r,p,d)]||0)+1}
// lower is better: fewest turns in this role and overall, not on back-to-back weeks
function score(r,i,T,p,prev){const L=team[r.id].length||1;return (T.byRole[r.id+'|'+p]||0)*4+(T.tot[p]||0)*6+((T.wk[p]&&(T.wk[p].has(i-1)||T.wk[p].has(i+1)))?15:0)+((team[r.id].indexOf(p)+i*3)%L)/L-(prev&&prev.includes(p)?5:0)}
function pickFor(r,i,T,used,prev){const d=DATES[i],k=key(d);
 const c=team[r.id].filter(p=>canAdd(used,p,r.id)&&!isOut(k,p)&&!isAway(p,d)&&!clashWith(p,used.keys())&&!atLimit(p,d,T,r.id,used.has(p)));
 c.sort((a,b)=>score(r,i,T,a,prev)-score(r,i,T,b,prev));return c[0]||''}
// fill one Sunday. only = a role id to fill just that role; slots set by hand are kept.
// pinCounted: T already includes the kept slots
// only = a role id, or a list of role ids (the other roles stay as they are)
function fillDay(i,T,only,prev,pinCounted){const d=DATES[i],k=key(d),old=sched[k]?JSON.parse(JSON.stringify(sched[k])):{},day={},used=new Map();
 const ids=only?(Array.isArray(only)?only:[only]):null,inIds=id=>!ids||ids.includes(id);
 const roles=ROLES.filter(r=>inIds(r.id)).sort((a,b)=>(b.id==='speaker')-(a.id==='speaker')||(a.id==='rehearsal')-(b.id==='rehearsal')||(team[a.id].length/a.n)-(team[b.id].length/b.n));
 // the speaker comes first: filling speakers ignores the other roles, which then make room (followSpeaker)
 if(ids)ROLES.forEach(r=>{if(!inIds(r.id)&&!inIds('speaker'))(old[r.id]||[]).forEach(p=>{if(p)useAdd(used,p,r.id)})});
 roles.forEach(r=>{day[r.id]=Array(cntOf(k,r)).fill('');for(let j=0;j<cntOf(k,r);j++){const p=(old[r.id]||[])[j];if(p&&isPin(k,r.id,j)){day[r.id][j]=p;const was=used.has(p);useAdd(used,p,r.id);if(!pinCounted)addT(T,r.id,p,i,was)}}});
 roles.forEach(r=>{for(let j=0;j<cntOf(k,r);j++)if(!day[r.id][j]){let p='';if(r.id==='rehearsal'){const v={};ROLES.forEach(x=>v[x.id]=!inIds(x.id)?(old[x.id]||[]):(day[x.id]||[]));p=prefRL(v)}p=p||pickFor(r,i,T,used,prev&&prev[r.id]);day[r.id][j]=p;if(p){const was=used.has(p);useAdd(used,p,r.id);addT(T,r.id,p,i,was)}}});
 const out={};ROLES.forEach(r=>out[r.id]=!inIds(r.id)?(old[r.id]||Array(r.n).fill('')):day[r.id]);sched[k]=out;
 if(ids&&inIds('speaker'))followSpeaker(i)}
// Worship Speaker is the main schedule: whoever speaks comes off any other part that Sunday, and the best fit takes it
function followSpeaker(i){const k=key(DATES[i]),day=ensure(k),sp=day.speaker[0],out=[];if(!sp)return out;const T=tallies();
 ROLES.forEach(x=>{if(x.id==='speaker')return;day[x.id].forEach((p,j)=>{if(p!==sp)return;day[x.id][j]='';delete pins[k+'|'+x.id+'|'+j];
  const used=new Map();ROLES.forEach(y=>day[y.id].forEach(q=>{if(q)useAdd(used,q,y.id)}));
  const q=pickFor(x,i,T,used);day[x.id][j]=q;if(q)addT(T,x.id,q,i,used.has(q));out.push({r:x,j,p:q})})});return out}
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
function rebuild(idx,ids){ids=ids||WIDS;idx.forEach(i=>{const k=key(DATES[i]),day=ensure(k);ids.forEach(r=>{day[r]=day[r].map((p,j)=>isPin(k,r,j)?p:'')})});
 const T=tallies();idx.forEach(i=>fillDay(i,T,ids,null,true))}
// ids: build only these roles; the others keep what they have (the Worship tab builds the worship roles only)
function generate(keepHand,ids){DATES=sundays(year);const old=sched;sched={};
 if(ids)DATES.forEach(d=>{const k=key(d);if(!old[k])return;const day=ensure(k);ROLES.forEach(r=>{if(!ids.includes(r.id)&&old[k][r.id])day[r.id]=old[k][r.id].slice()})});
 if(keepHand){for(const x in pins){const [k,r,j]=x.split('|');if(old[k]&&old[k][r]&&old[k][r][+j]){const day=ensure(k);day[r][+j]=old[k][r][+j]}else delete pins[x]}}
 else if(ids){for(const x in pins)if(ids.includes(x.split('|')[1]))delete pins[x]}
 else{pins={};outs={}}
 if(ids){const T=tallies();DATES.forEach((_,i)=>fillDay(i,T,ids,null,true))}
 else{const T={tot:{},byRole:{},wk:{},mon:{},rmon:{}};DATES.forEach((_,i)=>fillDay(i,T))}
 dirty=false;save()}
function ensure(k){if(!sched[k])sched[k]={};const day=sched[k];ROLES.forEach(r=>{if(!Array.isArray(day[r.id]))day[r.id]=[];const n=cntOf(k,r);while(day[r.id].length<n)day[r.id].push('');if(day[r.id].length>n)day[r.id].length=n});return day}

// problems on one Sunday: name -> reason
function issues(d,T){T=T||tallies();const k=key(d),day=ensure(k),seen={},bad={};
 for(const r in day)for(const p of day[r]){if(!p)continue;
  if((T.mon[p+'|'+d.getMonth()]||0)>limM(p))bad[p]='is over their limit of '+limM(p)+' a month';
  if((T.tot[p]||0)>limY(p))bad[p]='is over their limit of '+limY(p)+' a year';
  if(roleLim[r]&&(T.rmon[rmonKey(r,p,d)]||0)>roleLim[r])bad[p]='is over the '+RO(r).one.toLowerCase()+' limit of '+roleLim[r]+' a month';
  if(seen[p]&&seen[p]!==r&&!okPair(seen[p],r))bad[p]=r==='rehearsal'||seen[p]==='rehearsal'?'can lead rehearsal only alongside a Worship Team role':'is in two roles';seen[p]=seen[p]||r;if(isAway(p,d))bad[p]='is away that day';if(isOut(k,p))bad[p]='said they can’t make it'}
 const on=new Set(Object.values(day).flat().filter(Boolean));on.forEach(p=>{const q=clashWith(p,on);if(q&&!bad[p])bad[p]='is on with '+q+', but they’re kept apart'});return bad}
// what to fix on one Sunday, in the given roles (the worship roles unless said)
function problems(i,T,rs){rs=rs||WR;const d=DATES[i],day=ensure(key(d)),bad=issues(d,T),out=[];
 rs.forEach(r=>day[r.id].forEach((p,j)=>{if(!p)out.push({i,r:r.id,j,text:r.one+(r.n>1?' '+(j+1):'')+' is open'})}));
 Object.entries(bad).forEach(([p,w])=>{let r0,j0;rs.forEach(r=>day[r.id].forEach((x,j)=>{if(x===p&&r0==null){r0=r.id;j0=j}}));if(r0!=null)out.push({i,r:r0,j:j0,text:p+' '+w})});return out}
const people=()=>[...new Set(ROLES.flatMap(r=>team[r.id]))];
const rolesOf=p=>ROLES.filter(r=>team[r.id].includes(p));
const filled=day=>WR.reduce((a,r)=>a+day[r.id].filter(Boolean).length,0);

// ---------- small view helpers ----------
function hue(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))%360;return h}
const initials=p=>{const w=bareName(p).split(/\s+/);return (w.length>1?w[0][0]+w[w.length-1][0]:w[0].slice(0,2)).toUpperCase()};
const av0=(p,cls,pic)=>`<i class="av ${cls||''}" data-pn="${esc(p)}" style="--h:${hue(bareName(p))}" aria-hidden="true">${esc(initials(p))}${pic}</i>`;
const av=(p,cls)=>av0(p,cls,BHBC_PIC.img(p));window.BHBC_AV=av;
// for long lists: the photo comes along only if it is ready; BHBC_PIC.rest puts in the others
window.BHBC_AVL=p=>av0(p,'',BHBC_PIC.ready(p)?BHBC_PIC.img(p):'');
const pill=(cls,t)=>`<span class="pill ${cls}">${t}</span>`;
const plural=(n,a,b)=>n+' '+(n===1?a:(b||a+'s'));

// ---------- Sunday ----------
function renderSunday(){const i=cur,d=DATES[i],k=key(d),day=ensure(k),T=tallies(),bad=issues(d,T),f=filled(day),pr=problems(i,T);
 const ni=nextIdx(),past=d<today0();
 $('hsmall').innerHTML=(past?'Past Sunday, ':'')+esc(serviceTime())+'<span class="wd"> service</span>';
 $('hdate').textContent=fmt(d,{weekday:'long',month:'long',day:'numeric'});
 const [lo,hi]=navRange();$('prevSun').disabled=i<=lo;$('nextSun').disabled=i>=hi;
 const tot=WR.reduce((a,r)=>a+day[r.id].length,0),gap=tot-f,nfix=pr.length-gap;
 $('hstat').className='hstat '+(gap||nfix>0?'w':'ok');
 $('hstat').innerHTML=(gap?plural(gap,'place')+' to fill':'All '+tot+' <span class="wd">places are </span>filled')+(nfix>0?', '+plural(nfix,'thing')+' to check':'');
 const sp=day.speaker[0];$('spkLine').hidden=!sp;$('spkLine').innerHTML=sp?'Speaker: <b>'+esc(sp===myName()?'You':sp)+'</b>'+(team.speaker.includes(sp)?'':' (invited)'):'';
 const me=myName(),showBad=isAdmin(),cap=t=>t.split(' ').map((w,n)=>n&&w!=='Sunday'?w.toLowerCase():w).join(' ');
 const chip=(id,j,p,ed)=>{const r=RO(id),lab=esc(r.one)+(r.n>1?' '+(j+1):''),mine=p&&p===me,txt=mine?'You':esc(p),cls=(showBad&&p&&bad[p]?' isbad':'')+(mine?' mine':'');
  if(!ed)return p?`<span class="nm ro${cls}" aria-label="${lab}: ${esc(p)}">${av(p)}<span>${txt}</span></span>`:'<span class="nm open ro"><span>Open</span></span>';
  return p?`<button class="nm${cls}" data-r="${id}" data-j="${j}" aria-label="${lab}: ${esc(p)}${isPin(k,id,j)?', set by hand':''}. Tap to replace">${av(p)}<span>${txt}</span>${isPin(k,id,j)?'<span class="pinm" title="Set by hand">✎</span>':''}</button>`
   :`<button class="nm open" data-r="${id}" data-j="${j}" aria-label="${lab} is open. Tap to fill"><span>Open slot</span><b>Fill</b></button>`};
 $('lineup').innerHTML=GROUPS.map(g=>`<h3 class="grph">${esc(cap(g.name))}</h3><div class="card ulist">`+g.ids.map(id=>{const r=RO(id),names=day[id],ed=canEdit(id);
  const why=showBad?names.filter(p=>p&&bad[p]).map(p=>'⚠ '+esc(p)+' '+esc(bad[p])):[];
  const xs=r.x&&ed&&!readOnly;return '<div class="lgrp">'+names.map((p,j)=>`<div class="lrow${showBad&&(!p||bad[p])?' bad':''}"><span class="lrl">${j?'':esc(r.name)}</span>${chip(id,j,p,ed)}${xs&&j>=r.n?`<button class="xsg" data-rmsg="${j}" aria-label="Remove ${esc(r.one)} ${j+1}">✕</button>`:''}</div>`).join('')+(xs&&names.length<r.x?`<div class="lrow addrow"><button class="addsg" data-addsg aria-label="Add a singer">+ Add singer <span>${names.length} of ${r.x}</span></button></div>`:'')+(why.length?`<div class="lwhy">${why.join('<br>')}</div>`:'')+'</div>'}).join('')+'</div>').join('');
 const eds=WR.filter(r=>canEdit(r.id));$('tapnote').hidden=!eds.length;
 $('tapnote').textContent=eds.length===WR.length?'Tap a name to replace someone.':'Tap a name in '+[...new Set(eds.map(r=>GROUPS.find(g=>g.ids.includes(r.id)).name))].join(' or ')+' to replace someone.';
 const ol=outs[k]||[];
 const ob=isAdmin()&&!readOnly;$('outrow').innerHTML=ol.length?`<span>Can’t make it this Sunday:</span>${ol.map(p=>ob?`<button data-back="${esc(p)}" aria-label="${esc(p)} can make it after all">${esc(p)}${outWhy[k+'|'+p]?' ('+esc(outWhy[k+'|'+p])+')':''} ✕</button>`:`<span class="chipro">${esc(p)}</span>`).join('')}`:'';
 $('outrow').hidden=!ol.length;
 $('sampleBanner').hidden=!sample||ON();$('dirtyBanner').hidden=!dirty||sample||!isFull();if(window.BHBC_DESK)BHBC_DESK.sun();if(window.BHBC_TS)BHBC_TS.sunday(d)}
function goSunday(i){const [lo,hi]=navRange();cur=Math.max(lo,Math.min(hi,i));month=DATES[cur].getMonth();all()}
$('prevSun').onclick=()=>goSunday(cur-1);$('nextSun').onclick=()=>goSunday(cur+1);
$('lineup').addEventListener('click',e=>{const k=key(DATES[cur]),r=RO('singers');
 if(e.target.closest('[data-addsg]')){const n=cntOf(k,r);if(n<r.x){sgx[k]=n+1;renderSunday()}return}
 const x=e.target.closest('[data-rmsg]');if(x){const j=+x.dataset.rmsg,sn=snap(),a=ensure(k).singers,len=a.length;a.splice(j,1);
  for(let q=j;q<len;q++){const nx=pins[k+'|singers|'+(q+1)];if(nx)pins[k+'|singers|'+q]=true;else delete pins[k+'|singers|'+q]}
  sgx[k]=Math.max(r.n,len-1);save();all();withUndo('Singer '+(j+1)+' removed.',sn);return}});
$('lineup').addEventListener('click',e=>{const b=e.target.closest('button.nm');if(b&&canEdit(b.dataset.r))openReplace(b.dataset.r,+b.dataset.j)});
$('outrow').addEventListener('click',e=>{const b=e.target.closest('button[data-back]');if(!b||!isAdmin()||readOnly)return;const k=key(DATES[cur]);delete outWhy[k+'|'+b.dataset.back];outs[k]=(outs[k]||[]).filter(p=>p!==b.dataset.back);if(!outs[k].length)delete outs[k];save();all();toast(b.dataset.back+' can make it after all.')});

// ---------- replace sheet ----------
let R=null;
function snap(){return JSON.stringify({sched,pins,outs})}
function restore(sn){const o=JSON.parse(sn);sched=o.sched;pins=o.pins;outs=o.outs}
function undoTo(sn){restore(sn);save();all();toast('Undone.')}
function withUndo(msg,sn){toastAction(msg,'Undo',()=>undoTo(sn),8000)}
function candidates(rid,j){const i=cur,d=DATES[i],k=key(d),day=ensure(k),r=RO(rid),was=day[rid][j],T=tallies();
 const on=new Set();ROLES.forEach(x=>day[x.id].forEach((p,jj)=>{if(p&&!(x.id===rid&&jj===j))on.add(p)}));
 // the Worship Team follows the speaker: whoever speaks that Sunday isn't offered for any other part
 const list=team[rid].filter(p=>p!==was&&(rid==='speaker'||!day.speaker.includes(p))).map(p=>{let no='';
  const where=ROLES.find(x=>(x.id===rid||!okPair(x.id,rid))&&day[x.id].some((q,jj)=>q===p&&!(x.id===rid&&jj===j)));
  const also=ROLES.find(x=>x.id!==rid&&okPair(x.id,rid)&&day[x.id].includes(p));
  const moves=rid==='speaker'&&where&&where.id!==rid; // the team makes room for the speaker
  if(where&&!moves)no='Already '+(where.id===rid?'on this Sunday':where.one.toLowerCase()+' this Sunday');
  else if(isAway(p,d))no='Away on this date';
  else if(isOut(k,p))no='Said they can’t make it';
  else{const q=clashWith(p,on);if(q)no='Kept apart from '+q+', who is on';else no=limitWhy(p,d,T,rid,!!also)}
  const m=T.mon[p+'|'+d.getMonth()]||0,y=T.tot[p]||0,adj=T.wk[p]&&(T.wk[p].has(i-1)||T.wk[p].has(i+1));
  const why=(moves?GNAME[grpOf(where.id)]+' this Sunday ('+where.one.toLowerCase()+'); someone else takes that part · ':'')+(also?'Also '+also.one.toLowerCase()+' this Sunday · ':'')+(m?'Serves '+plural(m,'time')+' this month':'Not serving yet this month')+' · '+y+' this year'+(adj?' · also on a Sunday next to this one':'');
  return {p,no,why,s:score(r,i,T,p)}});
 const ok=list.filter(x=>!x.no).sort((a,b)=>a.s-b.s),no=list.filter(x=>x.no);
 return {was,ok,no,inv:was&&!team[rid].includes(was)?was:''}}
function openReplace(rid,j){const r=RO(rid),d=DATES[cur],c=candidates(rid,j);
 R={rid,j,was:c.was,pick:c.inv||(c.ok.length?c.ok[0].p:'')};
 $('rEye').textContent=r.one+(r.n>1?' '+(j+1):'')+' · '+fmt(d,{weekday:'short',month:'short',day:'numeric'});
 $('rTitle').textContent=c.was?'Who '+r.verb+' instead of '+c.was+'?':'Who '+r.verb+'?';
 const opt=(x,best)=>`<label class="opt${x.no?' no':''}${best?' best':''}"><input type="radio" name="rp" value="${esc(x.p)}" ${x.p===R.pick?'checked':''}>${av(x.p,'lg')}<span class="ot"><b>${esc(x.p)}</b>${best?' '+pill('ok','Best fit'):''}<small>${esc(x.no||x.why)}</small></span></label>`;
 $('rOpts').innerHTML=(c.ok.length?c.ok.map((x,n)=>opt(x,n===0)).join(''):`<p class="hint">No one else in ${esc(r.name.toLowerCase())} is free. You can still pick someone below, or leave it open.</p>`)+
  (c.no.length?`<p class="eyebrow" style="margin-top:12px">Not a good fit this Sunday</p>`+c.no.map(x=>opt(x)).join(''):'')+
  (rid==='speaker'?`<label class="opt inv"><input type="radio" name="rp" value="${esc(c.inv)}" data-inv ${c.inv&&R.pick===c.inv?'checked':''}><span class="av emp" aria-hidden="true">+</span><span class="ot"><b>Invited speaker</b><small>Someone not on the speakers list</small><input type="text" id="rInv" maxlength="60" autocomplete="off" placeholder="Name, e.g. Ptr. Samuel Lee" aria-label="Invited speaker’s name" value="${esc(c.inv)}"></span></label>`:'')+
  `<label class="opt"><input type="radio" name="rp" value="" ${R.pick===''?'checked':''}><span class="av emp" aria-hidden="true">–</span><span class="ot"><b>Leave open</b><small>Nobody for now</small></span></label>`+
  (team[rid].length<=1&&!c.was?'':'');
 $('rOutRow').hidden=!c.was;$('rOut').checked=false;$('rOutL').textContent=c.was?c.was+' can’t make it this Sunday':'';
 $('rBal').checked=false;$('rBalL').textContent='Re-balance '+fmt(d,{month:'long'})+' '+r.one.toLowerCase()+' turns';
 replaceRefresh();openModal('rmodal','rOk')}
function applyReplace(){const k=key(DATES[cur]),day=ensure(k),{rid,j,was,pick}=R;
 day[rid][j]=pick;if(pick)pins[k+'|'+rid+'|'+j]=true;else delete pins[k+'|'+rid+'|'+j];
 R.follow=rid==='speaker'&&pick?followSpeaker(cur):[];
 if(outs[k]&&pick)outs[k]=outs[k].filter(p=>p!==pick);
 if(was&&was!==pick&&$('rOut').checked&&!Object.values(day).flat().includes(was))(outs[k]=outs[k]||[]).includes(was)||(outs[k]=outs[k]||[]).push(was);
 if(outs[k]&&!outs[k].length)delete outs[k];
 return pick&&$('rBal').checked?resolveMonth(rid,DATES[cur].getMonth(),cur):[]}
function replaceRefresh(){const x=document.querySelector('#rOpts input[name=rp]:checked');R.pick=x?(x.hasAttribute('data-inv')?$('rInv').value.replace(/\s+/g,' ').trim():x.value):'';
 document.querySelectorAll('#rOpts .opt').forEach(l=>l.classList.toggle('sel',l.querySelector('input').checked));
 const r=RO(R.rid);$('rOk').textContent=R.pick?(R.was?'Replace with ':'Fill with ')+R.pick:'Leave it open';
 $('rBalRow').hidden=!R.pick;
 if(R.pick&&$('rBal').checked){const sn=snap();const ch=applyReplace();restore(sn);
  $('rPrev').textContent=ch.length?'Also changes: '+ch.join('; ')+'.':'No other Sundays change.'}
 else $('rPrev').textContent='Other Sundays stay as they are.';
 const chosen=document.querySelector('#rOpts .opt.sel.no small');$('rOk').title=chosen?chosen.textContent:''}
$('rOpts').addEventListener('change',e=>{if(e.target.id!=='rInv')replaceRefresh()});
$('rOpts').addEventListener('input',e=>{if(e.target.id!=='rInv')return;const ra=document.querySelector('#rOpts input[data-inv]');ra.checked=true;replaceRefresh()});
$('rOpts').addEventListener('click',e=>{if(e.target.id==='rInv'){const ra=document.querySelector('#rOpts input[data-inv]');if(!ra.checked){ra.checked=true;replaceRefresh()}}});$('rBal').onchange=replaceRefresh;$('rOut').onchange=replaceRefresh;
$('rCancel').onclick=()=>closeModal('rmodal');
$('rOk').onclick=()=>{if(document.querySelector('#rOpts input[data-inv]:checked')&&!R.pick){$('rInv').focus();toast('Type the invited speaker’s name.');return}
 const sn=snap(),{was,pick,rid}=R,r=RO(rid);const ch=applyReplace(),fo=R.follow||[];save();closeModal('rmodal');all();
 withUndo((pick?(was?pick+' replaces '+was+'.':pick+' fills the '+r.one.toLowerCase()+' slot.'):'Slot left open.')+fo.map(f=>' '+(f.p?f.p+' takes '+pick+'’s place as '+f.r.one.toLowerCase()+'.':pick+' is off '+f.r.one.toLowerCase()+'; that place is open.')).join('')+(ch.length?' Also changed: '+ch.join('; ')+'.':''),sn)};

// ---------- Sunday actions ----------
$('clear').onclick=()=>{closeMenus();const sn=snap(),k=key(DATES[cur]);delete sgx[k];WR.forEach(r=>sched[k][r.id]=Array(r.n).fill(''));Object.keys(pins).forEach(x=>{if(x.startsWith(k+'|')&&WIDS.includes(x.split('|')[1]))delete pins[x]});save();all();withUndo('Sunday cleared.',sn)};
$('auto').onclick=()=>{closeMenus();const sn=snap(),k=key(DATES[cur]);fillDay(cur,tallies(k),WIDS);save();all();withUndo('Refilled with whoever served least. Changes you made by hand stayed.',sn)};
function weekText(){const d=DATES[cur],day=ensure(key(d));
 return [(settings.name||'Worship team')+' line-up',fmt(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+serviceTime()+' service',
  ...GROUPS.flatMap(g=>['','*'+g.name+'*',...g.ids.map(id=>pvLabel(RO(id))+': '+(day[id].filter(Boolean).join(', ')||'open'))])].join('\n')}
$('shareSun').onclick=async()=>{closeMenus();const text=weekText();
 if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({text});return}catch(e){if(e&&e.name==='AbortError')return}}
 toast(await copyText(text)?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};

// ---------- Month ----------
let mOpen=-1,mOpenFor=-1; // the Sunday open on the Month page, and the month it was chosen for
const wideM=matchMedia('(min-width:1180px)');wideM.addEventListener('change',()=>{if(DATES.length)renderMonth()});
function renderMonth(){if(limitedView()){const u=userIdx();if(u.length)month=DATES[u[0]].getMonth()}const T=tallies(),ms=DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month);
 $('mHead').textContent=fmt(new Date(year,month,1),{month:'long',year:'numeric'});
 const all=ms.flatMap(([,i])=>problems(i,T));
 $('mSub').textContent=plural(ms.length,'Sunday')+' · '+(all.length?plural(all.length,'thing')+' to fix':'all set');
 $('monthSel').innerHTML=MON.map((m,i)=>i===month||!limitedView()?`<option value="${i}" ${i===month?'selected':''}>${fmt(new Date(year,i,1),{month:'long'})}</option>`:'').join('');
 $('mPrev').disabled=month===0||limitedView();$('mNext').disabled=month===11||limitedView();$('monthSel').disabled=limitedView();
 $('segDays').setAttribute('aria-pressed',monthView==='days');$('segWho').setAttribute('aria-pressed',monthView==='who');
 if(!isAdmin())monthView='days';$('mDays').hidden=$('mTable').hidden=monthView!=='days';$('mIssues').hidden=monthView!=='days'||!isAdmin();$('mWho').hidden=monthView!=='who';
 $('mIssues').innerHTML=all.length?`<div class="note warn"><b>To fix</b><ul>${all.map(x=>`<li><span>${dayStr(DATES[x.i])}: ${esc(x.text)}</span> ${x.r&&canEdit(x.r)?`<button class="linkb" data-go="${x.i}" data-r="${x.r}" data-j="${x.j==null?'':x.j}">Fix</button>`:''}</li>`).join('')}</ul></div>`:'';
 // phones: one short row a Sunday, tap to see everyone; wide screens: the whole month as a table
 const me=myName();if(mOpenFor!==month){mOpenFor=month;const n=ms.find(([,i])=>i===cur)||ms[0];mOpen=n?n[1]:-1}
 const rows=ms.map(([d,i])=>{const k=key(d),day=ensure(k),bad=issues(d,T),pr=problems(i,T).length,np=Object.keys(pins).filter(x=>x.startsWith(k+'|')).length,no=(outs[k]||[]).length;
  const names=(r,sep)=>day[r.id].map(p=>p?(bad[p]?`<span class="openn">${esc(p)}</span>`:p===me?`<b class="you">${esc(p)}</b>`:esc(p)):'<span class="openn">Open</span>').join(sep);
  return {d,i,day,names,past:d<today0(),fix:pr?`<span class="openn">${plural(pr,'thing')} to fix</span>`:'',
   notes:(np?pill('a','✎ '+np+' set by hand'):'')+(no?pill('a',plural(no,'person','people')+' can’t make it'):'')}});
 $('mDays').innerHTML=rows.map(o=>{const on=o.i===mOpen,mine=me?WR.filter(r=>o.day[r.id].includes(me)&&r.id!=='lead').map(r=>r.tag).join(', '):'',lead=o.day.lead[0];
  return `<div class="msun${o.past?' past':''}"><button class="mhead" data-mo="${o.i}" aria-expanded="${on}"><span class="dbox"><small>${fmt(o.d,{month:'short'})}</small><b>${o.d.getDate()}</b></span>`+
   `<span class="mw"><b>${lead?(lead===me?'You':esc(lead)):'<span class="openn">Open</span>'}</b><small>Worship leader</small></span><span class="mst">${o.fix}${mine?`<span>You: ${esc(mine)}</span>`:''}</span></button>`+
   (on?`<div class="mfull"><dl>${WR.filter(r=>r.id!=='lead').map(r=>`<div><dt>${esc(r.name)}</dt><dd>${o.names(r,'<br>')}</dd></div>`).join('')}</dl>${o.notes?`<p class="pills">${o.notes}</p>`:''}<button class="linkb" data-go="${o.i}">Open this Sunday</button></div>`:'')+'</div>'}).join('');
 // the whole month on a wide screen: a column a Sunday, a row a role. Phones never draw it
 const ni=nextIdx(),spk=RO('speaker'),wide=wideM.matches;
 const person=(p,o,bad)=>p?`<span class="mp${p===me?' you':''}${bad[p]?' bad':''}">${window.BHBC_AVL(p)}<span>${p===me?'You':esc(p)}</span></span>`:'<span class="mp openn">Open</span>';
 $('mTable').innerHTML=!wide?'':`<table class="c${rows.length}"><thead><tr><td></td>${rows.map(o=>{const you=me&&[spk,...WR].some(r=>o.day[r.id].includes(me)),wk=window.BHBC_HOME&&o.i===ni&&!o.past?BHBC_HOME.soon(key(o.d)):'';
   return `<th scope="col" class="${o.i===ni?'now':''}${o.past?' past':''}"><button data-go="${o.i}" aria-label="Open ${fmt(o.d,{weekday:'long',month:'long',day:'numeric'})}"><b>${o.d.getDate()}</b><small>${o.past?'Past Sunday':'Sunday'+(wk?', '+wk.toLowerCase():'')}</small></button>${you?'<span class="yous">You serve</span>':''}${o.fix?`<small>${o.fix}</small>`:''}</th>`}).join('')}</tr></thead><tbody>`+
  [spk,...WR].map(r=>`<tr><th scope="row">${esc(r.name)}</th>${rows.map(o=>{const bad=r===spk||!isAdmin()?{}:issues(o.d,T);return `<td data-go="${o.i}" class="${o.i===ni?'now':''}${o.past?' past':''}">${o.day[r.id].map(p=>person(p,o,bad)).join('')}</td>`}).join('')}</tr>`).join('')+'</tbody></table>';
 if(wide)BHBC_PIC.rest($('mTable'));
 const mc={};ms.forEach(([d])=>{const day=ensure(key(d));for(const r of WIDS)for(const p of day[r])if(p)mc[p]=(mc[p]||0)+1});
 const bars=(cnt,el)=>{const ps=people(),mx=Math.max(1,...ps.map(p=>cnt[p]||0));$(el).innerHTML=ps.sort((a,b)=>(cnt[b]||0)-(cnt[a]||0)||byName(a,b)).map(p=>`<div class="ld"><span>${esc(p)}</span><i style="width:${(cnt[p]||0)/mx*100}%"></i><em>${cnt[p]||0}</em></div>`).join('')||'<p class="hint">No one on the team yet.</p>'};
 bars(mc,'mLoads');bars(T.tot,'loads')}
$('mPrev').onclick=()=>setMonth(month-1);$('mNext').onclick=()=>setMonth(month+1);
$('monthSel').onchange=e=>setMonth(+e.target.value);
function setMonth(m){if(limitedView())return;month=Math.max(0,Math.min(11,m));const f=DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month);const fut=f.find(([d])=>d>=today0());cur=(fut||f[0])[1];all()}
$('mDays').addEventListener('click',e=>{const b=e.target.closest('[data-mo]');if(!b)return;const i=+b.dataset.mo;mOpen=mOpen===i?-1:i;renderMonth();const n=$('mDays').querySelector(`[data-mo="${i}"]`);if(n)n.focus({preventScroll:true})});
$('segDays').onclick=()=>{monthView='days';renderMonth()};$('segWho').onclick=()=>{monthView='who';renderMonth()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const [lo,hi]=navRange();if(+b.dataset.go<lo||+b.dataset.go>hi)return;cur=+b.dataset.go;month=DATES[cur].getMonth();location.hash='#sunday';all();scrollTo(0,0);
 if(b.dataset.r&&canEdit(b.dataset.r))setTimeout(()=>openReplace(b.dataset.r,+b.dataset.j),60)});
$('rebuildMonth').onclick=()=>{const idx=futureIdx(d=>d.getMonth()===month);if(!idx.length){toast('All Sundays in this month have passed.');return}
 const sn=snap();rebuild(idx);save();all();withUndo('Rebuilt '+plural(idx.length,'Sunday')+' in '+fmt(new Date(year,month,1),{month:'long'})+'. Changes you made by hand stayed.',sn)};
$('rebuildRest').onclick=()=>{const idx=futureIdx();const sn=snap();rebuild(idx);dirty=false;save();all();withUndo('Rebuilt '+plural(idx.length,'Sunday')+' from today. Changes you made by hand stayed.',sn)};

// year builder
function yearOptions(){const now=new Date(),ys=[now.getFullYear(),now.getFullYear()+1,now.getFullYear()+2];if(!ys.includes(year))ys.unshift(year);
 $('year').innerHTML=ys.map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}
$('buildYear').onclick=()=>{closeMenus();yearOptions();openModal('ymodal','gen')};
$('yCancel').onclick=()=>closeModal('ymodal');
$('gen').onclick=()=>{const sn=JSON.stringify({sched,pins,outs,year});const y=+$('year').value,keep=$('keepHand').checked;
 const newYear=y!==year;if(newYear){year=y;if(keep){pins={};outs={}}}
 // a new year fills the teachers too; rebuilding this year leaves the Teaching tab's line-ups alone
 generate(keep,newYear?null:WIDS);month=0;cur=nextIdx();month=DATES[cur].getMonth();closeModal('ymodal');all();
 toastAction('Built all '+DATES.length+' Sundays of '+year+'.'+(keep?' Changes you made by hand stayed.':''),'Undo',()=>{const o=JSON.parse(sn);year=o.year;DATES=sundays(year);restore(sn);save();all();toast('Undone.')},8000)};

// month summary and week preview (modals)
function monthTextOf(m){const s=month;month=m;const t=monthText();month=s;return t}
function monthText(){const L=[fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up',''];
 inMonth().forEach(([d])=>{const day=ensure(key(d));L.push(fmt(d,{weekday:'short',month:'short',day:'numeric'}));WR.forEach(r=>L.push(r.name+': '+(day[r.id].filter(Boolean).join(', ')||'open')));L.push('')});return L.join('\n')}
function inMonth(){return DATES.map((d,i)=>[d,i]).filter(([d])=>d.getMonth()===month)}
function openSum(){const ms=inMonth(),T=tallies(),who={},flags=[];
 $('ptitle').textContent=fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' line-up';
 $('psub').textContent=ms.length+' Sundays · '+serviceTime()+' service';
 $('pms').innerHTML=ms.map(([d,i])=>{const day=ensure(key(d));
  WR.forEach(r=>day[r.id].forEach(p=>{if(p)who[p]=(who[p]||0)+1}));problems(i,T).forEach(x=>flags.push(dayStr(d)+': '+x.text));
  return `<div class="ms"><h3>${dayStr(d)}</h3><dl>${WR.map(r=>`<dt>${r.name}</dt><dd>${day[r.id].map(p=>p?esc(p):'<span class="open">Open</span>').join(', ')}</dd>`).join('')}</dl></div>`}).join('');
 $('pwho').innerHTML=Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>`<span>${esc(p)}<b>${n}×</b></span>`).join('');
 const fl=[...new Set(flags)];$('pflag').innerHTML=fl.length?'<ul class="flag">'+fl.map(f=>`<li>${esc(f)}</li>`).join('')+'</ul>':'<p class="ok2">All set. Every slot filled, no conflicts.</p>';
 $('paway').innerHTML=rules.length?'<div class="chips">'+rules.map(g=>`<span>${esc(ruleText(g))}</span>`).join('')+'</div>':'<p class="sub">None.</p>';
 openModal('modal','pclose')}
$('msum').onclick=()=>openPv('wm',month);$('pclose').onclick=()=>closeModal('modal');
$('pcopy').onclick=async()=>{toast(await copyText(monthText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
$('ppdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.pdf',await schedulePdf([month],true));toast('PDF downloaded.')});
$('pxlsx').onclick=e=>busy(e.currentTarget,'Making file…',async()=>{saveFile(safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.xlsx',await makeWorkbook(sheetTabs([month])));toast('File downloaded.')});
// ---------- previews: one picture, sized to what is on it; the JPG and PDF are this same picture ----------
// Worship shows one Sunday; Teaching and Ushers show a month. Navy and sunrise orange, with a verse for each team.
const PV_W=540,PV_S=2,SERIF='"Cormorant Garamond", Georgia, serif',SANS='Outfit, system-ui, sans-serif';
const VERSE={w:['Serve the LORD with gladness: come before his presence with singing.','Psalm 100:2'],
 t:['Train up a child in the way he should go: and when he is old, he will not depart from it.','Proverbs 22:6'],
 u:['I had rather be a doorkeeper in the house of my God.','Psalm 84:10'],
 s:['Preach the word; be instant in season, out of season.','2 Timothy 4:2'],
 sw:['Whatsoever ye do, do it heartily, as to the Lord.','Colossians 3:23']};
VERSE.sm=VERSE.sw;VERSE.wm=VERSE.w;
const pvLabel=r=>r.id==='lead'?'Worship leader':r.id==='rehearsal'?'Rehearsal leader':r.n>1?r.name:r.tag;
let logoImg=null;
function loadLogo(){return logoImg||(logoImg=new Promise(res=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>res(null);im.src='img/logo-mark.png'}))}
// what goes on the picture
// the groups of a Sunday as they go on a picture: one row per place
const ALLG=[['Worship Speaker',SR],['Worship Team',WR],['Teaching',TR],['Ushers',UR]],WG=[['Worship Team',WR]];
const slotLabel=r=>r.id==='lead'?'Worship leader':r.id==='rehearsal'?'Rehearsal leader':r.id==='kids'?'Kids teacher':r.id==='juniors'?'Juniors teacher':r.one;
const shortLabel=r=>r.id==='lead'?'Worship leader':r.id==='rehearsal'?'Rehearsal leader':r.tag;
const isInv=p=>!!p&&!team.speaker.includes(p);
const daySpec=(i,G)=>{const d=DATES[i],day=ensure(key(d));
 return {d,groups:G.map(([name,rs])=>({name,rows:rs.flatMap(r=>day[r.id].map(p=>({hero:r.id==='speaker',label:r.id==='speaker'?(isInv(p)?'Invited speaker':'Speaker'):shortLabel(r),p:p||''})))}))}};
const moSub=(m,n)=>fmt(new Date(year,m,1),{month:'long',year:'numeric'})+' · '+plural(n,'Sunday');
function pvSpec(kind,m){
 if(kind==='w')return {kind,big:true,title:'Sunday line-up',sub:fmt(DATES[cur],{weekday:'long',month:'long',day:'numeric'})+' · '+serviceTime(),days:[daySpec(cur,WG)]};
 if(kind==='sw')return {kind,title:'Sunday Summary',sub:fmt(DATES[m],{weekday:'long',month:'long',day:'numeric'})+' · '+serviceTime(),days:[daySpec(m,ALLG)]};
 const ix=tIdx(m);
 if(kind==='wm')return {kind,big:true,title:'Worship Team',sub:moSub(m,ix.length),days:ix.map(i=>daySpec(i,WG))};
 if(kind==='sm')return {kind,title:'Sunday Summary',sub:moSub(m,ix.length),days:ix.map(i=>daySpec(i,ALLG))};
 const D=DUTIES[kind];return {kind,list:true,title:D.k==='s'?'Worship Speaker':D.k==='t'?'Teaching':'Ushers',sub:moSub(m,ix.length),days:ix.map(i=>daySpec(i,[[D.team,D.rs]]))}}
// modern worship style: deep navy, a warm glow from the lighthouse corner, clean type, rounded cards.
// One Sunday is a 4:5 portrait; a month is a row of Sunday cards.
async function drawCard(sp){
 try{await Promise.all(['600 40px Outfit','500 14px Outfit','400 14px Outfit','italic 600 18px "Cormorant Garamond"'].map(f=>document.fonts.load(f)))}catch(e){}
 const logo=await loadLogo(),[verse,ref]=VERSE[sp.kind]||VERSE.sw,MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
 const one=sp.days.length<=1||sp.list,n=Math.max(1,sp.days.length),M=one?32:40,CW=sp.big?290:240,GAP=14,W=one?PV_W:2*M+n*CW+(n-1)*GAP;
 const RH=sp.big?64:52,LZ=sp.big?15:12.5,NZ=sp.big?25:19,MRH=sp.big?35:27,MLZ=sp.big?14.5:12,MNZ=sp.big?20:15,LBW=sp.big?96:74;
 const cv=document.createElement('canvas');cv.width=W*PV_S;cv.height=3000*PV_S;const c=cv.getContext('2d');c.scale(PV_S,PV_S);
 const ls=v=>{if('letterSpacing' in c)c.letterSpacing=v+'px'};
 const rr=(x,y,w,h,r)=>{c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h)};
 const fit=(t,font,size,min,maxW)=>{for(let z=size;z>min;z-=.5){c.font=font(z);if(c.measureText(t).width<=maxW)return z}c.font=font(min);return min};
 const card=(x,y,w,h)=>{rr(x,y,w,h,18);c.fillStyle='rgba(255,255,255,.055)';c.fill();c.strokeStyle='rgba(255,255,255,.09)';c.lineWidth=1;c.stroke()};
 const warm=(x,y,w,h,r)=>{rr(x,y,w,h,r);const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#f8b380');g.addColorStop(1,'#e8693a');c.fillStyle=g;c.fill()};
 const name=(t,x,y,size,maxW,col)=>{const font=z=>(t?'600 ':'italic 500 ')+z+'px '+SANS;fit(t||'Open',font,size,size*.6,maxW);c.fillStyle=t?(col||'#fff'):'#ff8f7a';c.fillText(t||'Open',x,y)};
 const dot=(x,y)=>{c.fillStyle='#f89a54';c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill()};
 const later=[];let y=M+18;
 const kick=settings.name||'Beacon of Hope Baptist Church',big=one?46:56;
 later.push(()=>{ls(1.2);c.fillStyle='#f8b380';fit(kick,z=>'500 '+z+'px '+SANS,13,10,W-2*M-60);c.fillText(kick,M,M+18);ls(0)});
 y+=big+14;const ty=y;later.push(()=>{ls(-1);c.fillStyle='#fff';fit(sp.title,z=>'600 '+z+'px '+SANS,big,28,W-2*M);c.fillText(sp.title,M-2,ty);ls(0)});
 y+=18;const cy=y;later.push(()=>{c.font='500 14px '+SANS;const w=c.measureText(sp.sub).width+28;rr(M,cy,w,32,16);c.strokeStyle='rgba(255,255,255,.28)';c.lineWidth=1.2;c.stroke();c.fillStyle='#e9e4de';c.fillText(sp.sub,M+14,cy+21)});
 y+=32+26;
 if(sp.list){const BW=W-2*M;
  // one row per Sunday, going down: the date in a warm square, then the names
  sp.days.forEach(dy=>{const rows=dy.groups.flatMap(g=>g.rows),LH=40,rh=Math.max(92,32+rows.length*LH),top=y;
   later.push(()=>{card(M,top,BW,rh);
    const sq=64,sx=M+16,sy=top+(rh-sq)/2;warm(sx,sy,sq,sq,16);
    c.textAlign='center';c.fillStyle='#0b1426';c.font='600 28px '+SANS;c.fillText(String(dy.d.getDate()),sx+sq/2,sy+34);
    ls(1.2);c.font='500 11px '+SANS;c.fillStyle='rgba(11,20,38,.75)';c.fillText(MON[dy.d.getMonth()],sx+sq/2+.6,sy+52);ls(0);c.textAlign='left';
    const x0=sx+sq+20,y0=top+(rh-rows.length*LH)/2;
    rows.forEach((r,k)=>{const yy=y0+k*LH+LH/2+8;c.fillStyle='#93a0b8';c.font='400 15px '+SANS;c.textAlign='left';c.fillText(r.label,x0,yy);
     c.font='400 15px '+SANS;const lw=c.measureText(r.label).width;c.textAlign='right';name(r.p,M+BW-20,yy+2,rows.length===1?30:24,BW-(x0-M)-lw-40);c.textAlign='left';
     if(k<rows.length-1){c.fillStyle='rgba(255,255,255,.08)';c.fillRect(x0,y0+(k+1)*LH,M+BW-20-x0,1)}})});
   y+=rh+12});
  y+=18}
 else if(one&&sp.days[0]){const BW=W-2*M,gs=sp.days[0].groups;
  // the speaker first, in a warm card
  gs.forEach(g=>g.rows.filter(r=>r.hero).forEach(r=>{const hy=y;later.push(()=>{warm(M,hy,BW,100,20);c.fillStyle='rgba(11,20,38,.7)';c.font='500 13px '+SANS;ls(1);c.fillText(r.label==='Speaker'?'Worship Speaker':r.label,M+22,hy+32);ls(0);name(r.p,M+22,hy+76,36,BW-44,'#0b1426')});y+=116}));
  const rest=gs.map(g=>({name:g.name,rows:g.rows.filter(r=>!r.hero)})).filter(g=>g.rows.length);
  const big2=rest.filter(g=>g.rows.length>4),small=rest.filter(g=>g.rows.length<=4);
  const full=g=>{const cols=2,th=56+Math.ceil(g.rows.length/cols)*RH+8,wy=y;later.push(()=>{card(M,wy,BW,th);dot(M+26,wy+30);c.fillStyle='#fff';c.font='600 17px '+SANS;c.fillText(g.name,M+38,wy+36);
   const cw=(BW-44)/cols;g.rows.forEach((r,i)=>{const x=M+22+(i%cols)*cw,yy=wy+56+Math.floor(i/cols)*RH;c.fillStyle='#93a0b8';c.font='400 '+LZ+'px '+SANS;c.fillText(r.label,x,yy+LZ);name(r.p,x,yy+LZ+NZ+8,NZ,cw-16)})});y+=th+16};
  big2.forEach(full);
  for(let i=0;i<small.length;i+=2){const pair=small.slice(i,i+2);if(pair.length===1){full(pair[0]);continue}
   const hw=(BW-16)/2,sy=y,sh=52+Math.max(...pair.map(g=>g.rows.length))*52+4;
   later.push(()=>pair.forEach((g,j)=>{const x=M+j*(hw+16);card(x,sy,hw,sh);dot(x+26,sy+30);c.fillStyle='#fff';c.font='600 17px '+SANS;c.fillText(g.name,x+38,sy+36);
    g.rows.forEach((r,k)=>{const yy=sy+56+k*52;c.fillStyle='#93a0b8';c.font='400 12.5px '+SANS;c.fillText(r.label,x+22,yy+12);name(r.p,x+22,yy+36,19,hw-44)})}));y+=sh+16}
  y+=12}
 else if(!one){const gs0=sp.days[0].groups,hero=gs0.some(g=>g.rows.some(r=>r.hero)),rest0=gs0.map(g=>g.rows.filter(r=>!r.hero).length).filter(x=>x),heads=rest0.length>1;
  let ch=78+(hero?74:0);rest0.forEach((k,gi)=>{ch+=(heads?(gi?38:30)+12:(gi?20:0))+k*MRH});ch+=24;const top=y;
  sp.days.forEach((dy,j)=>{const x=M+j*(CW+GAP);later.push(()=>{card(x,top,CW,ch);
   const dn=String(dy.d.getDate());c.fillStyle='#fff';c.font='600 40px '+SANS;ls(-1);c.fillText(dn,x+18,top+56);ls(0);const nw=c.measureText(dn).width;
   c.fillStyle='#f8b380';c.font='500 13px '+SANS;ls(1.4);c.fillText(MON[dy.d.getMonth()],x+18+nw+12,top+54);ls(0);
   let yy=top+78;
   dy.groups.forEach(g=>g.rows.filter(r=>r.hero).forEach(r=>{warm(x+12,yy,CW-24,58,14);c.fillStyle='rgba(11,20,38,.7)';c.font='500 11px '+SANS;ls(.8);c.fillText(r.label,x+24,yy+21);ls(0);name(r.p,x+24,yy+45,18,CW-48,'#0b1426');yy+=74}));
   dy.groups.map(g=>({name:g.name,rows:g.rows.filter(r=>!r.hero)})).filter(g=>g.rows.length).forEach((g,gi)=>{
    if(heads){yy+=gi?38:30;c.fillStyle='#f8b380';c.font='500 11.5px '+SANS;ls(.8);c.fillText(g.name,x+18,yy);ls(0);yy+=8;c.fillStyle='rgba(255,255,255,.1)';c.fillRect(x+18,yy,CW-36,1);yy+=4}else yy+=gi?20:0;
    g.rows.forEach(r=>{yy+=MRH;c.fillStyle='#93a0b8';c.font='400 '+MLZ+'px '+SANS;c.textAlign='left';c.fillText(r.label,x+18,yy);c.textAlign='right';name(r.p,x+CW-18,yy,MNZ,CW-36-LBW);c.textAlign='left'})})})});
  y=top+ch+30}
 // the verse
 const fy=y;y+=76;
 later.push(()=>{c.fillStyle='rgba(255,255,255,.12)';c.fillRect(M,fy,W-2*M,1);
  if(logo){c.save();c.beginPath();c.arc(M+20,fy+38,20,0,Math.PI*2);c.fillStyle='#fff';c.fill();c.clip();c.drawImage(logo,M+1,fy+19,38,38);c.restore()}
  c.fillStyle='#e9e4de';const vt='“'+verse+'”';fit(vt,z=>'italic 600 '+z+'px '+SERIF,18,12,W-2*M-56);c.fillText(vt,M+54,fy+36);
  c.fillStyle='#f8b380';c.font='500 11.5px '+SANS;ls(1.2);c.fillText(ref,M+54,fy+56);ls(0)});
 const H=Math.max(y,one?W*1.25:0);
 c.textBaseline='alphabetic';c.textAlign='left';
 const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#101c36');bg.addColorStop(1,'#070d1a');c.fillStyle=bg;c.fillRect(0,0,W,H);
 const LX=W-70,LY=60;c.fillStyle='rgba(248,179,128,.05)';
 for(let i=0;i<10;i++){const a=Math.PI*(.5+(i+.5)/10),a2=a+Math.PI/10*.4;c.beginPath();c.moveTo(LX,LY);c.lineTo(LX+3000*Math.cos(a),LY+3000*Math.sin(a));c.lineTo(LX+3000*Math.cos(a2),LY+3000*Math.sin(a2));c.closePath();c.fill()}
 const gl=c.createRadialGradient(LX,LY,0,LX,LY,420);gl.addColorStop(0,'rgba(248,154,84,.42)');gl.addColorStop(.5,'rgba(232,105,58,.12)');gl.addColorStop(1,'rgba(232,105,58,0)');c.fillStyle=gl;c.fillRect(0,0,W,H);
 const gl2=c.createRadialGradient(40,H,0,40,H,500);gl2.addColorStop(0,'rgba(90,120,200,.16)');gl2.addColorStop(1,'rgba(90,120,200,0)');c.fillStyle=gl2;c.fillRect(0,0,W,H);
 later.forEach(f=>f());
 const out=document.createElement('canvas');out.width=W*PV_S;out.height=Math.ceil(H*PV_S);out.getContext('2d').drawImage(cv,0,0);return out}
let PV={kind:'w',m:0},pvTok=0;
const PVWK={w:1,sw:1};
const pvTitle=()=>({w:'Sunday preview',sw:'Sunday Summary · Sunday preview',sm:'Sunday Summary · month preview',wm:'Worship Team · month preview'})[PV.kind]||({s:'Worship Speaker',t:'Teaching',u:'Ushers'})[PV.kind]+' · month preview';
function renderPv(){const tok=++pvTok,sp=pvSpec(PV.kind,PV.m),[lo,hi]=navRange();
 $('wtitle').textContent=pvTitle();
 if(PVWK[PV.kind]){const i=PV.kind==='w'?cur:PV.m;$('wdate').textContent=fmt(DATES[i],{month:'short',day:'numeric',year:'numeric'});$('wprev').disabled=i<=lo;$('wnext').disabled=i>=hi;
  $('wprev').setAttribute('aria-label','Previous Sunday');$('wnext').setAttribute('aria-label','Next Sunday')}
 else{const ms=pvMonths();$('wdate').textContent=fmt(new Date(year,PV.m,1),{month:'short',year:'numeric'});$('wprev').disabled=PV.m<=ms[0];$('wnext').disabled=PV.m>=ms[ms.length-1];
  $('wprev').setAttribute('aria-label','Previous month');$('wnext').setAttribute('aria-label','Next month')}
 drawCard(sp).then(cv=>{if(tok!==pvTok)return;cv.setAttribute('role','img');cv.setAttribute('aria-label',sp.title+', '+sp.sub);$('wpage').replaceChildren(cv)})}
// months the person can see: a member sees the coming Sunday's month on the Worship Team and the summary
const pvMonths=()=>{if(limitedView()&&(PV.kind==='wm'||PV.kind==='sm')){const [lo,hi]=navRange();return [...new Set(DATES.slice(lo,hi+1).map(d=>d.getMonth()))]}return [0,1,2,3,4,5,6,7,8,9,10,11]};
function openPv(kind,m){PV={kind,m:m||0};renderPv();openModal('wmodal','wclose')}
$('wsum').onclick=()=>{closeMenus();openPv('w')};
$('wclose').onclick=()=>closeModal('wmodal');
const pvStep=st=>{const [lo,hi]=navRange();if(PV.kind==='w')goSunday(cur+st);else if(PV.kind==='sw')PV.m=Math.max(lo,Math.min(hi,PV.m+st));else{const ms=pvMonths();PV.m=Math.max(ms[0],Math.min(ms[ms.length-1],PV.m+st))}renderPv()};
$('wprev').onclick=()=>pvStep(-1);
$('wnext').onclick=()=>pvStep(1);
const pvText=()=>PV.kind==='w'?weekText():PV.kind==='sw'||PV.kind==='sm'?sumText(PV.kind,PV.m):PV.kind==='wm'?monthTextOf(PV.m):dutyText(DUTIES[PV.kind],PV.m);
$('wcopy').onclick=async()=>{toast(await copyText(pvText())?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
const pvFile=()=>{const n=settings.name||'BHBC';
 if(PV.kind==='w')return safeName(n+' line-up '+key(DATES[cur]));if(PV.kind==='sw')return safeName(n+' Sunday summary '+key(DATES[PV.m]));
 return safeName(n+' '+({sm:'Sunday summary',wm:'worship team',s:'worship speaker',t:'teaching',u:'ushers'})[PV.kind]+' '+year+'-'+pad2(PV.m+1))};
async function pvPdf(){const cv=await drawCard(pvSpec(PV.kind,PV.m));await loadPdf();const {jsPDF}=window.jspdf;
 const w=cv.width/PV_S*1.1,h=cv.height/PV_S*1.1,doc=new jsPDF({unit:'pt',format:[w,h],orientation:w>h?'landscape':'portrait'});
 doc.addImage(cv.toDataURL('image/jpeg',.94),'JPEG',0,0,w,h);return doc.output('blob')}
async function pvJpg(){const cv=await drawCard(pvSpec(PV.kind,PV.m));return new Promise(res=>cv.toBlob(res,'image/jpeg',.94))}
$('wjpg').onclick=e=>busy(e.currentTarget,'Making JPG…',async()=>{saveFile(pvFile()+'.jpg',await pvJpg());toast('JPG downloaded.')});
$('wpdf').onclick=e=>busy(e.currentTarget,'Making PDF…',async()=>{saveFile(pvFile()+'.pdf',await pvPdf());toast('PDF downloaded.')});

// ---------- Team ----------
// One Team page, shown from Worship, Teaching or Ushers: each lists only its own roles.
// Full Access changes everything; the Teaching and Usher admins change their own lists.
let tScope='w';
const SCOPES={w:{rs:WR,title:'Worship team',list:'worship team'},t:{rs:TR,title:'Teachers',list:'teachers'},u:{rs:UR,title:'Ushers',list:'ushers'},s:{rs:SR,title:'Speakers',list:'speakers'}};
const scopeRs=()=>SCOPES[tScope].rs;
const teamEdit=()=>isFull()||(!readOnly&&ON()&&((tScope==='t'&&access()==='ss')||(tScope==='u'&&access()==='us')));
const mayAdd=()=>teamEdit()||(tScope==='w'&&teamAdd());
const inScope=p=>scopeRs().some(r=>team[r.id].includes(p));
// a scoped admin changes limits and away dates only for people who serve nowhere else
const ownOnly=p=>isFull()||rolesOf(p).every(r=>scopeRs().includes(r));
document.addEventListener('viewchange',e=>{const sc={team:'w',tteam:'t',uteam:'u',steam:'s'}[e.detail];if(sc&&sc!==tScope){tScope=sc;tFilter='';tSearch='';$('tSearch').value='';renderTeam()}});
function renderTeam(){const T=tallies(),rs=scopeRs(),w=tScope==='w',ps=people().filter(inScope).sort((a,b)=>byName(a,b));
 if(tFilter&&!rs.some(r=>r.id===tFilter))tFilter='';
 $('tTitle').textContent=SCOPES[tScope].title;
 $('tCount').textContent=plural(ps.length,'person','people');
 $('tFilter').innerHTML=[['','Everyone',ps.length],...rs.map(r=>[r.id,r.tag,team[r.id].length])].map(([id,t,n])=>`<button class="chip" data-f="${id}" aria-pressed="${tFilter===id}">${t} <small>${n}</small></button>`).join('');
 $('tFilter').classList.toggle('nope',rs.length<2);
 const q=lc(tSearch.trim()),list=ps.filter(p=>(!tFilter||team[tFilter].includes(p))&&(!q||lc(p).includes(q)));
 $('tList').innerHTML=list.length?list.map(p=>{const l=limits[p]||{},meta=[];
   if(l.m)meta.push('Max '+l.m+' a month');if(l.y)meta.push('Max '+l.y+' a year');if(away[p])meta.push('Away '+away[p]);const ap=apartOf(p);if(ap.length)meta.push('Kept apart from '+ap.join(', '));
   const also=rolesOf(p).filter(r=>!rs.includes(r));if(!w&&also.length)meta.push('Also '+also.map(r=>r.one.toLowerCase()).join(', '));
   return `<button class="pp" data-p="${esc(p)}">${av(p,'lg')}<span class="pb"><b>${esc(p)}</b><span class="rc">${rolesOf(p).filter(r=>rs.includes(r)).map(r=>`<span>${r.tag}</span>`).join('')}</span>${meta.length?`<span class="meta${away[p]||ap.length?' amb':''}">${esc(meta.join(' · '))}</span>`:''}</span><span class="cnt"><b>${T.tot[p]||0}</b>Sundays</span></button>`}).join('')
  :`<p class="empty">${ps.length?'No one matches.':mayAdd()?'No one on the list yet. Tap <b>+ Add people</b> to paste names.':'No one on the list yet.'}</p>`;
 const need=rs.filter(r=>team[r.id].length<r.n&&!(r.id==='rehearsal'&&rl.piano&&team.piano.length));
 if(need.length&&ps.length)$('tList').insertAdjacentHTML('afterbegin',`<p class="note warn" style="margin:10px">Not enough people for: ${need.map(r=>esc(r.name.toLowerCase())+' (needs '+r.n+', has '+team[r.id].length+')').join(', ')}.</p>`);
 $('defm').value=String(defM);
 $('rlPiano').checked=rl.piano;
 const wtp=[...new Set(WT.flatMap(id=>team[id]))].sort((a,b)=>byName(a,b));if(rl.first&&!wtp.includes(rl.first))wtp.unshift(rl.first);
 $('rlFirst').innerHTML='<option value="">Nobody</option>'+wtp.map(p=>`<option ${p===rl.first?'selected':''}>${esc(p)}</option>`).join('');
 $('rLims').innerHTML=rs.map(r=>`<div class="rlim"><span class="ric">${svg(r.id,18)}</span><label for="rl-${r.id}">${r.name}</label><select id="rl-${r.id}" data-role="${r.id}"><option value="">No limit</option>${[1,2,3,4].map(n=>`<option value="${n}" ${roleLim[r.id]===n?'selected':''}>${n} a month each</option>`).join('')}</select></div>`).join('');
 // the parts that belong to the worship team only
 document.querySelectorAll('#p-team [data-w],#defmRow,#defmHint').forEach(el=>el.classList.toggle('wonly',!w));
 $('tRulesH').textContent=w?'Team rules':tScope==='t'?'Teaching rules':tScope==='s'?'Speaker rules':'Usher rules';
 const ro=!teamEdit(),full=isFull(),D=DUTIES[tScope];
 $('addPeople').classList.toggle('nope',!mayAdd());
 $('tSub').textContent=ro?(w?mayAdd()?'Tap + Add people to add someone. Only Full Access admins can change or remove people.':'The team as it is in the spreadsheet. Only Full Access admins can change it.':'The list as it is in the spreadsheet. Only the '+D.adminName+' and Full Access admins can change it.')
  :w?'Tap a person to change their roles, limits, away dates, and who they’re kept apart from.':'Tap a person to change what they do, their limits and away dates.';
 ['defm','rlPiano','rlFirst'].forEach(id=>$(id).disabled=!full);$('rLims').querySelectorAll('select').forEach(x=>x.disabled=ro);
 $('tList').querySelectorAll('button.pp').forEach(b=>b.classList.toggle('ro',ro));
 if(ON())$('teamNote').textContent=ro?(w?mayAdd()?'People you add are saved in the Team tab of the spreadsheet.':'Only Full Access admins can change the team. Ask Bro. Mac, or edit the Team tab of the spreadsheet.':'Only the '+D.adminName+' and Full Access admins can change this list.'):'The team comes from the Team tab of the spreadsheet. Changes here are saved there too.'}
$('tFilter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;tFilter=b.dataset.f===tFilter?'':b.dataset.f;renderTeam()});
$('tSearch').addEventListener('input',e=>{tSearch=e.target.value;renderTeam()});
$('tList').addEventListener('click',e=>{const b=e.target.closest('button.pp');if(b&&teamEdit())openPerson(b.dataset.p)});
$('defm').onchange=e=>{defM=+e.target.value;teamChanged()};
$('rlPiano').onchange=e=>{rl.piano=e.target.checked;rlChanged('Rehearsal leaders updated on coming Sundays.')};
$('rlFirst').onchange=e=>{rl.first=e.target.value;rlChanged('Rehearsal leaders updated on coming Sundays.')};
$('rLims').addEventListener('change',e=>{const t=e.target;if(!t.dataset.role)return;roleLim[t.dataset.role]=+t.value||0;if(!roleLim[t.dataset.role])delete roleLim[t.dataset.role];teamChanged()});
function rlChanged(msg){save();all();toast(msg)}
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
 const full=isFull(),own=isNew||ownOnly(p),also=rolesOf(p).filter(r=>!scopeRs().includes(r));
 $('pName').value=p;$('pName').disabled=!full&&!isNew;$('pNameMsg').textContent='';
 $('pApartBox').hidden=!full;
 ['pMonth','pYear','pAway'].forEach(id=>$(id).disabled=!own);
 $('pScopeMsg').hidden=own;$('pScopeMsg').textContent=own?'':'Also serves as '+also.map(r=>r.one.toLowerCase()).join(', ')+'. Ask a Full Access admin to change their limits or away dates.';
 $('pDel').textContent='Remove from '+SCOPES[tScope].list;
 $('pRoles').innerHTML=scopeRs().map(r=>`<label class="chip ck"><input type="checkbox" value="${r.id}" ${team[r.id].includes(p)?'checked':''}>${svg(r.id,16)}${r.tag}</label>`).join('');
 const l=limits[p]||{};
 $('pMonth').innerHTML=`<option value="">Team default (${defM?defM+' a month':'no limit'})</option>`+[1,2,3,4].map(n=>`<option value="${n}" ${+l.m===n?'selected':''}>${n} a month</option>`).join('');
 $('pYear').value=l.y||'';$('pAway').value=away[p]||'';awayCheck();
 renderApart();$('pDel').hidden=isNew;openModal('pmodal','pCancel')}
function renderApart(){$('pApart').innerHTML=P.apart.length?P.apart.map(q=>`<button class="chip x" data-q="${esc(q)}" aria-label="Remove ${esc(q)}">${esc(q)} ✕</button>`).join(''):'<span class="hint">No one.</span>';
 $('pApartAdd').innerHTML=`<option value="">Add someone…</option>`+people().filter(q=>q!==P.p&&!P.apart.includes(q)).sort((a,b)=>byName(a,b)).map(q=>`<option>${esc(q)}</option>`).join('')}
$('pApart').addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(!b)return;P.apart=P.apart.filter(q=>q!==b.dataset.q);renderApart()});
$('pApartAdd').onchange=e=>{if(e.target.value){P.apart.push(e.target.value);renderApart();$('pApartAdd').focus()}};
function awayCheck(){const r=parseAwayStr($('pAway').value);$('pAwayMsg').textContent=r.bad.length?'Can’t read: '+r.bad.join(', ')+'. Write dates like Mar 7, Apr 11-25 or Jul.':'Dates they can’t serve, separated by commas. A month on its own means the whole month.';$('pAwayMsg').classList.toggle('err',!!r.bad.length);return !r.bad.length}
$('pAway').addEventListener('input',awayCheck);
$('pCancel').onclick=()=>closeModal('pmodal');
$('pName').addEventListener('input',()=>{$('pNameMsg').textContent=ON()&&people().includes(P.p)&&$('pName').value.trim()!==P.p?'If they log in to the app, a Super User should change the name on the Admin tab instead.':''});
$('pSave').onclick=()=>{const old=P.p,name=$('pName').value.replace(/\s+/g,' ').trim();
 if(!name){$('pNameMsg').textContent='Add a name.';$('pName').focus();return}
 if(name!==old&&people().some(q=>lc(q)===lc(name)&&q!==old)){$('pNameMsg').textContent='Someone called '+name+' is already on the team.';$('pName').focus();return}
 if(!awayCheck()){$('pAway').focus();return}
 const roles=[...[...document.querySelectorAll('#pRoles input:checked')].map(x=>x.value),...rolesOf(old).filter(r=>!scopeRs().includes(r)).map(r=>r.id)];
 if(!roles.length){$('pNameMsg').textContent='Pick at least one role, or use Remove from team.';return}
 const full=isFull(),own=ownOnly(old)||!people().includes(old);if(full)renameAll(old,name);const p=full?name:old;
 ROLES.forEach(r=>{const has=team[r.id].includes(p);if(roles.includes(r.id)&&!has)team[r.id].push(p);if(!roles.includes(r.id)&&has)team[r.id]=team[r.id].filter(x=>x!==p)});
 if(own){const m=+$('pMonth').value||'',y=parseInt($('pYear').value)||'';if(m||y)limits[p]={m,y};else delete limits[p];
 const aw=$('pAway').value.trim();if(aw)away[p]=aw;else delete away[p];setAway(away)}
 if(full){const others=rules.map(g=>g.filter(q=>lc(q)!==lc(p))).filter(g=>g.length>1);P.apart.map(q=>q===old?p:q).forEach(q=>others.push([p,q]));setRules(rulesFrom(others))}
 closeModal('pmodal');teamChanged('Saved '+p+'.')};
$('pDel').onclick=()=>{const p=P.p,rs=scopeRs().map(r=>r.id),list=SCOPES[tScope].list,also=rolesOf(p).filter(r=>!rs.includes(r.id));
 if(!confirm('Remove '+p+' from the '+list+'?\n\nThey come off any '+list+' place from today on, and those places are left open for you to fill.'+(also.length?'\n\nThey stay on as '+also.map(r=>r.one.toLowerCase()).join(', ')+'.':'')))return;
 rs.forEach(r=>team[r]=team[r].filter(x=>x!==p));
 if(!also.length){delete limits[p];delete away[p];setAway(away);if(isFull())setRules(rulesFrom(rules.map(g=>g.filter(q=>q!==p))))}
 futureIdx().forEach(i=>{const k=key(DATES[i]),day=ensure(k);rs.forEach(r=>day[r]=day[r].map((x,j)=>{if(x===p){delete pins[k+'|'+r+'|'+j];return ''}return x}))});
 closeModal('pmodal');teamChanged(p+' removed from the '+list+'.')};

// add people
function lev(a,b){a=lc(a);b=lc(b);const m=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let prev=m[0];m[0]=i;for(let j=1;j<=b.length;j++){const t=m[j];m[j]=Math.min(m[j]+1,m[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}return m[b.length]}
function addPlan(){const ps=people(),names=parseNames($('aNames').value);
 return names.map(n=>{const ex=ps.find(p=>lc(p)===lc(n));const bn=lc(bareName(n)),tl=ex?null:ps.find(p=>lc(bareName(p))===bn);if(ex)return {n,to:ex,kind:'same'};
  const near=tl||ps.filter(p=>Math.min(p.length,n.length)>=4&&lev(p,n)<=(Math.min(p.length,n.length)>=8?2:1)).sort((a,b)=>lev(a,n)-lev(b,n))[0];
  const keepSep=($('aPrev').querySelector(`input[data-n="${CSS.escape(n)}"]`)||{}).checked;
  return near?{n,to:keepSep?n:near,kind:'near',near,keepSep:!!keepSep}:{n,to:n,kind:'new'}})}
function renderAdd(){const plan=addPlan(),roles=[...document.querySelectorAll('#aRoles input:checked')];
 $('aPrev').innerHTML=plan.length?'<div class="aprev">'+plan.map(x=>x.kind==='new'?`<div>${av(x.n)}<b>${esc(x.n)}</b> ${pill('ok','New')}</div>`
  :x.kind==='same'?`<div>${av(x.to)}<b>${esc(x.to)}</b> ${pill('g2','Already on the team: roles are added')}</div>`
  :`<div class="nearr">${av(x.n)}<span><b>${esc(x.n)}</b> looks like <b>${esc(x.near)}</b>. ${x.keepSep?'Adding as a different person.':'Treating as the same person.'}<label class="ck2"><input type="checkbox" data-n="${esc(x.n)}" ${x.keepSep?'checked':''}> It’s a different person</label></span></div>`).join('')+'</div>':'';
 $('aAdd').textContent=plan.length?'Add '+plural(plan.length,'person','people'):'Add';$('aAdd').disabled=!plan.length||!roles.length;
 $('aAdd').title=!roles.length?'Pick at least one role':''}
$('addPeople').onclick=()=>{if(!mayAdd())return;$('aSub').textContent='Paste or type names, one per line. Then pick what they can do.'+(teamEdit()?' You can change each person later.':' Check the spelling: only Full Access admins can change it later.');$('aNames').value='';$('aRoles').innerHTML=scopeRs().map(r=>`<label class="chip ck"><input type="checkbox" value="${r.id}">${svg(r.id,16)}${r.tag}</label>`).join('');renderAdd();openModal('amodal','aNames')};
$('aNames').addEventListener('input',renderAdd);$('aRoles').addEventListener('change',renderAdd);$('aPrev').addEventListener('change',renderAdd);
$('aCancel').onclick=()=>closeModal('amodal');
$('aAdd').onclick=()=>{const plan=addPlan(),roles=[...document.querySelectorAll('#aRoles input:checked')].map(x=>x.value);if(!plan.length||!roles.length)return;
 plan.forEach(x=>roles.forEach(r=>{if(!team[r].includes(x.to))team[r].push(x.to)}));
 closeModal('amodal');teamChanged('Added '+plural(plan.length,'person','people')+(!teamEdit()?'.':'. Rebuild from today on the Sunday tab when you’re ready.'))};
function emptyTeam(){ROLES.forEach(r=>team[r.id]=[]);setRules('');setAway({});pins={};outs={};limits={};roleLim={};defM=0;sample=false;generate(false);dirty=false;save();all()}
$('startEmpty').onclick=()=>{emptyTeam();location.hash='#team';toast('Team cleared. Tap + Add people to paste your names.')};
$('emptyTeam').onclick=()=>{if(!confirm('Start with an empty team?\n\nThis removes everyone and empties every Sunday. Export the team to Excel first if you want a copy.'))return;emptyTeam();toast('Team cleared. Tap + Add people to paste your names.')};

// ---------- exports ----------
const sgMax=months=>Math.max(3,...inMonths(months).map(d=>ensure(key(d)).singers.length));
const roleCols=months=>WR.flatMap(r=>{const n=r.x?sgMax(months):r.n;return n>1?Array.from({length:n},(_,j)=>r.one+' '+(j+1)):[r.name]});
const inMonths=months=>DATES.filter(d=>!months||months.includes(d.getMonth()));
function yearRows(months){const rows=[['Date',...roleCols(months)]];inMonths(months).forEach(d=>{const day=ensure(key(d));rows.push([fmt(d,{weekday:'short',year:'numeric',month:'short',day:'numeric'}),...WR.flatMap(r=>r.x?Array.from({length:sgMax(months)},(_,j)=>day[r.id][j]||''):day[r.id])])});return rows}
function countRows(months){const T={};inMonths(months).forEach(d=>{const day=ensure(key(d));for(const r of WIDS)for(const p of day[r])if(p)T[p]=(T[p]||0)+1});
 return [['Member','Roles','Sundays'],...people().filter(p=>rolesOf(p).some(r=>WIDS.includes(r.id))).map(p=>[p,rolesOf(p).filter(r=>WIDS.includes(r.id)).map(r=>r.name).join(', '),T[p]||0]).sort((a,b)=>b[2]-a[2])]}
function sheetTabs(months){const one=months&&months.length===1;
 return [...(one?[]:teamTabs().slice(0,1)),{name:one?fmt(new Date(year,months[0],1),{month:'long'}):'Schedule '+year,rows:yearRows(months),widths:[20,...roleCols(months).map(()=>16)]},{name:'Who serves',rows:countRows(months),widths:[22,34,10]}]}
async function schedulePdf(months,withSummary){
 const title=(settings.name||'Worship team')+' schedule',T=tallies();let P=null;
 for(const m of months){const ms=DATES.filter(d=>d.getMonth()===m);
  const sub=fmt(new Date(year,m,1),{month:'long',year:'numeric'})+'  ·  '+ms.length+' Sundays  ·  '+serviceTime()+' service';
  if(!P)P=await pdfStart({title,sub,landscape:true});else{P.doc.addPage();P.band(title,sub)}
  const bad=ms.map(d=>issues(d,T));
  P.table([{label:'Sunday',w:.1},...WR.map(r=>({label:r.name,w:.9/WR.length}))],
   ms.map(d=>{const day=ensure(key(d));return [dayStr(d),...WR.map(r=>day[r.id].map(p=>p||'Open').join('\n'))]}),
   {size:10,boldFirst:true,flag:(row,i)=>{if(i===0)return false;const k=ms.findIndex(d=>dayStr(d)===row[0]);return row[i].split('\n').some(n=>n==='Open'||(bad[k]&&bad[k][n]))}});
  if(withSummary){const who={};ms.forEach(d=>{const day=ensure(key(d));for(const r of WIDS)for(const p of day[r])if(p)who[p]=(who[p]||0)+1});
   P.head('Serving this month');P.para(Object.entries(who).sort((a,b)=>b[1]-a[1]).map(([p,n])=>p+' ('+n+')').join(', ')||'No one yet.',10.5);
   if(rules.length){P.head('Kept apart');P.para(rules.map(ruleText).join('; '),10.5)}}
 }
 return P.finish((settings.name||'Beacon of Hope Baptist Church')+'  ·  made '+fmt(new Date(),{month:'short',day:'numeric',year:'numeric'}))}
function closeMenus(){document.querySelectorAll('details.menu[open]').forEach(d=>d.open=false)}
const menuBtn=()=>$('smenu').querySelector('summary');
const baseName=()=>safeName((settings.name||'Worship team')+' schedule '+year);
$('s-pdf').onclick=()=>{closeMenus();busy(menuBtn(),'Making PDF…',async()=>{saveFile(baseName()+'.pdf',await schedulePdf([0,1,2,3,4,5,6,7,8,9,10,11],false));toast('PDF downloaded: one page per month.')})};
$('s-xlsx').onclick=()=>{closeMenus();busy(menuBtn(),'Making file…',async()=>{saveFile(baseName()+'.xlsx',await makeWorkbook(sheetTabs()));toast('Downloaded. In Google Sheets use File, Import, Upload.')})};
$('s-gsheet').onclick=()=>{closeMenus();if(!settings.gid){toast('Add your Google OAuth client ID in Settings to save straight to Google Sheets.');return}
 const tp=googleToken();tp.catch(()=>{});
 busy(menuBtn(),'Saving to Google…',async()=>{const url=await createGoogleSheet(baseName(),sheetTabs(),tp);const t=$('toast');showSheetLink(t,url,'Your schedule is in Google Sheets.');t.classList.add('on');t.style.pointerEvents='auto';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.classList.remove('on');t.style.pointerEvents=''},9000)})};
$('s-copy').onclick=async()=>{closeMenus();const rows=yearRows();toast(await copyText(rows.map(r=>r.join('\t')).join('\n'))?'Copied '+(rows.length-1)+' Sundays. Click cell A1 in a sheet and paste.':'Your browser blocked copying.')};
function sheetNote(){const n=$('s-gsheet-note');if(n)n.textContent=settings.gid?'Creates it in your Google Drive':'Set up in Settings first'}
document.addEventListener('settingschange',()=>{sheetNote();all();if(ON()&&!readOnly&&access()==='super')sendSuper(true)});
// a Super User's church name and service time go to the spreadsheet's script
async function sendSuper(fromSettings){const ops=[];
 const had=church?church.pm:undefined,pm=fromSettings&&joinWant!==null?joinWant:had;joinWant=null;
 if(!church||settings.name!==church.name||(settings.time||'')!==(church.time||'9:00 AM')||pm!==had)ops.push(Object.assign({t:'church',name:settings.name,time:settings.time},pm===undefined?{}:{pm}));
 if(!ops.length)return;
 try{const j=await BHBC.call('save',{ops});if(!j.ok||j.rejected)throw new Error(j.error||'Not allowed.');
  // the first link: a script from before v3.59 drops it without a word, so look whether it was kept
  let kept=true;if(pm&&had===undefined){const d=await BHBC.call('load',{});kept=!!(d.church&&d.church.pm===pm)}
  church={name:settings.name,time:settings.time,pm:kept?pm:undefined};if(window.BHBC_HOME)BHBC_HOME.render();if(window.BHBC_CAL&&BHBC_CAL.render)BHBC_CAL.render();if(window.BHBC_PM)BHBC_PM.render();myVer=j.ver||myVer;keep();toast(kept?'Saved to the spreadsheet for everyone.':'The link was not saved. Deploy the new Apps Script (New version), then try again.')}
 catch(e){toast('Could not save to the spreadsheet: '+e.message)}}sheetNote();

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
$('dopen').onclick=e=>{closeMenus();if(!settings.gid){toast('Add your Google OAuth client ID in Settings first. To load a file from your device, use Settings, Restore from backup.');return}
 const tp=googleToken(SCOPE_DRIVE);tp.catch(()=>{});
 busy(e.currentTarget,'Opening…',async()=>{const got=await driveLatestJson(tp);
  if(!got){dmsg('No saved files in that Drive folder yet.');return}
  const d=got.data;if(!d||d.app!=='worship-team-planner'||!d.schedule||!d.schedule.team){dmsg('The newest file in the folder, “'+got.file.name+'”, isn’t a schedule from this site.');return}
  const when=fmt(new Date(got.file.createdTime),{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  if(!confirm('Open “'+got.file.name+'”, saved '+when+'?\n\nIt replaces the team and schedule on this device.'))return;
  store(KEYS.schedule,d.schedule);if(d.settings){if(d.settings.name!=null)settings.name=d.settings.name;if(d.settings.time)settings.time=d.settings.time;store(KEYS.settings,settings)}
  dmsg('Opened “'+got.file.name+'”. Reloading…');setTimeout(()=>location.reload(),500)},$('dmsg'))};

// ---------- Teaching and Ushers: each has Month, Year and Team pages ----------
// Everyone on the list sees it; their admin (Sunday School Teachers or Usher) and Full Access change it.
const DUTIES={
 t:{k:'t',ids:TEACH,rs:TR,admin:'ss',title:'Sunday school teachers',team:'Teachers',one:'teacher',many:'teachers',adminName:'Teaching admin'},
 u:{k:'u',ids:USH,rs:UR,admin:'us',title:'Ushers',team:'Ushers',one:'usher',many:'ushers',adminName:'Usher admin'},
 // Worship Speaker: Month and Team only; seen by the speakers, Full Access and Super Users (own), who also change it
 s:{k:'s',ids:SPK,rs:SR,admin:'wt',title:'Sunday speakers',team:'Speakers',one:'speaker',many:'speakers',adminName:'Worship Team admin',noYear:true,own:true}};
const DUTY_OF={tmonth:'t',tyear:'t',tteam:'t',umonth:'u',uyear:'u',uteam:'u',smonth:'s',steam:'s'};
// Tools and the song files of a Sunday: the Worship Team and admins
const songTeam=()=>!isStudent()&&(access()!=='user'||GROUPS_WT.some(r=>(team[r]||[]).includes(myName())));window.BHBC_SONGS=songTeam;
window.BHBC_LEAD=d=>((sched[key(d)]||{}).lead||[])[0]||'';
// the Worship Team page on one Sunday, at its song files
window.BHBC_WTSUN=d=>{const i=DATES.findIndex(x=>key(x)===key(d));if(i>=0)goSunday(i);location.hash='#sunday';setTimeout(()=>{const b=$('tsBox');if(b&&!b.hidden)b.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},350)};
const GROUPS_WT=['lead','guitar','bass','piano','cajon','singers','rehearsal']; // who counts as the Worship Team, as in the script
const inDuty=D=>{const me=myName();return !!me&&D.ids.some(r=>(team[r]||[]).includes(me))};
const dutyView=D=>!ON()||(!D.own&&access()===D.admin)||fullish(access())||inDuty(D); // own: its admin must also be on the list
const dutyEdit=D=>!readOnly&&D.ids.some(r=>canEdit(r));
const tMon={t:null,u:null,s:null};let TA={scope:'month',D:null};
const E=(D,id)=>$(D.k+id);
const tIdx=m=>DATES.map((d,i)=>[d,i]).filter(([d])=>m==null||d.getMonth()===m).map(([,i])=>i);
const slotsOf=rs=>rs.reduce((a,r)=>a+r.n,0);
// open places and things to check, over some Sundays
function tCount(D,idx,T){let open=0,fix=0;idx.forEach(i=>{const day=ensure(key(DATES[i])),o=D.rs.reduce((a,r)=>a+day[r.id].filter(p=>!p).length,0);open+=o;fix+=problems(i,T,D.rs).length-o});return {open,fix}}
function tStatus(el,c,total){const adm=isAdmin(),fix=adm?c.fix:0;el.className='hstat '+(c.open||fix?'w':'ok');
 el.textContent=(c.open?plural(c.open,'place')+' to fill':'All '+total+' places are filled')+(fix?', '+plural(fix,'thing')+' to check':'')}
function renderDMonth(D){if(tMon[D.k]==null)tMon[D.k]=DATES[nextIdx()].getMonth();const m=tMon[D.k];
 const T=tallies(),idx=tIdx(m),me=myName(),ed=dutyEdit(D),adm=isAdmin(),ni=nextIdx();
 E(D,'mHead').textContent=fmt(new Date(year,m,1),{month:'long',year:'numeric'});
 E(D,'mPrev').disabled=m===0;E(D,'mNext').disabled=m===11;
 if(D.k==='s'){const c=tCount(D,idx,T);E(D,'mStat').className='hstat '+(c.open?'w':'ok');E(D,'mStat').textContent=c.open?plural(c.open,'Sunday')+' without a speaker':'All '+idx.length+' Sundays have a speaker'}
 else tStatus(E(D,'mStat'),tCount(D,idx,T),idx.length*slotsOf(D.rs));
 E(D,'mAuto').hidden=!ed;if(E(D,'mEmpty'))E(D,'mEmpty').hidden=!ed;E(D,'mPv').hidden=!ed;E(D,'mNote').hidden=!ed;
 E(D,'mDays').innerHTML=idx.map(i=>{const d=DATES[i],k=key(d),day=ensure(k),bad=issues(d,T),past=d<today0(),pr=problems(i,T,D.rs).length;
  const rows=D.rs.map(r=>day[r.id].map((p,j)=>{const mine=p&&p===me,isb=adm&&p&&bad[p];
   const inner=p?`${av(p)}<span>${mine?'You':esc(p)}</span>${ed&&isPin(k,r.id,j)?'<span class="pinm" title="Set by hand">✎</span>':''}`:'<span>Open</span>';
   const cls='nm'+(p?'':' open')+(mine?' mine':'')+(isb?' isbad':'')+(ed?'':' ro');
   const lab=esc(r.one)+(r.n>1?' '+(j+1):'')+' on '+fmt(d,{month:'long',day:'numeric'})+': '+(p?esc(p):'open');
   const chip=ed?`<button class="${cls}" data-ti="${i}" data-r="${r.id}" data-j="${j}" aria-label="${lab}. Tap to change">${inner}</button>`:`<span class="${cls}" aria-label="${lab}">${inner}</span>`;
   const inv=p&&D.k==='s'&&!team[r.id].includes(p)?' '+pill('a','Invited'):'';
   return `<div class="tln"><span class="lrl">${j?'':esc(r.tag)}${inv}</span>${chip}</div>`+(isb?`<div class="lwhy">⚠ ${esc(p)} ${esc(bad[p])}</div>`:'')}).join('')).join('');
  const out=(outs[k]||[]).filter(p=>D.rs.some(r=>team[r.id].includes(p)));
  const o=out.length?`<p class="tout">Can’t make it: ${out.map(p=>esc(p)+(outWhy[k+'|'+p]?' ('+esc(outWhy[k+'|'+p])+')':'')).join(', ')}</p>`:'';
  const tag=past?'Past':i===ni?'Coming up':'';
  return `<div class="tday${past?' past':''}"><div class="tdh"><b>${fmt(d,{weekday:'short',month:'short',day:'numeric'})}</b><span${adm&&pr&&!past?' class="w"':''}>${adm&&pr&&!past?plural(pr,'thing')+' to fix':tag}</span></div>${rows}${o}</div>`}).join('')}
function renderDYear(D){const T=tallies(),adm=isAdmin(),ed=dutyEdit(D),idx=tIdx();
 E(D,'yHead').textContent=String(year);
 tStatus(E(D,'yStat'),tCount(D,idx,T),idx.length*slotsOf(D.rs));
 E(D,'yAuto').hidden=!ed;
 E(D,'yGrid').innerHTML=MON.map((_,m)=>{let open=0,fix=0;const sq=tIdx(m).map(i=>{const day=ensure(key(DATES[i])),o=D.rs.reduce((a,r)=>a+day[r.id].filter(p=>!p).length,0),f=problems(i,T,D.rs).length-o;open+=o;fix+=f;
   return `<i class="${o?'o':adm&&f?'x':''}"></i>`}).join('');
  const w=open||(adm&&fix),st=open?plural(open,'place')+' to fill':adm&&fix?plural(fix,'thing')+' to check':'All filled';
  return `<button class="tym${m===tMon[D.k]?' cur':''}" data-tm="${m}" aria-label="${fmt(new Date(year,m,1),{month:'long'})}: ${st}"><b>${fmt(new Date(year,m,1),{month:'short'})}</b><small class="${w?'w':'ok'}">${st}</small><span class="sq">${sq}</span></button>`}).join('');
 const cnt={};idx.forEach(i=>{const day=ensure(key(DATES[i]));D.rs.forEach(r=>day[r.id].forEach(p=>{if(p)cnt[p]=(cnt[p]||0)+1}))});
 const ps=[...new Set([...D.rs.flatMap(r=>team[r.id]),...Object.keys(cnt)])].sort((a,b)=>(cnt[b]||0)-(cnt[a]||0)||byName(a,b)),mx=Math.max(1,...ps.map(p=>cnt[p]||0));
 E(D,'yTurns').innerHTML=ps.length?ps.map(p=>`<div class="trn">${av(p)}<span class="tnm">${esc(p)}<small>${D.rs.filter(r=>team[r.id].includes(p)).map(r=>r.tag).join(' · ')||'Not on the list now'}</small></span><span class="tbar"><i style="width:${(cnt[p]||0)/mx*100}%"></i></span><b>${cnt[p]||0}</b></div>`).join('')
  :`<p class="empty">No ${D.many} yet. Add them on the Team page.</p>`}
function renderTeaching(){Object.values(DUTIES).forEach(D=>{renderDMonth(D);if(!D.noYear)renderDYear(D)})}
const dLine=(D,i)=>{const day=ensure(key(DATES[i]));return fmt(DATES[i],{weekday:'short',month:'short',day:'numeric'})+': '+D.rs.map(r=>(D.rs.length>1?r.tag+' ':'')+(day[r.id].filter(Boolean).join(', ')||'open')).join(' · ')};
const dutyText=(D,m)=>[D.title+' · '+fmt(new Date(year,m,1),{month:'long',year:'numeric'}),'',...tIdx(m).map(i=>dLine(D,i))].join('\n');
async function shareText(text){if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({text});return}catch(e){if(e&&e.name==='AbortError')return}}
 toast(await copyText(text)?'Copied. Paste it into your group chat.':'Your browser blocked copying.')}
Object.values(DUTIES).forEach(D=>{
 E(D,'mPrev').onclick=()=>{tMon[D.k]=Math.max(0,tMon[D.k]-1);renderDMonth(D)};E(D,'mNext').onclick=()=>{tMon[D.k]=Math.min(11,tMon[D.k]+1);renderDMonth(D)};
 if(!D.noYear)E(D,'yGrid').addEventListener('click',e=>{const b=e.target.closest('[data-tm]');if(!b)return;tMon[D.k]=+b.dataset.tm;renderDMonth(D);renderDYear(D);location.hash='#'+D.k+'month'});
 // changing someone uses the same sheet as Worship: it lists who can make it first, and why the others can't
 E(D,'mDays').addEventListener('click',e=>{const b=e.target.closest('button[data-ti]');if(!b||!canEdit(b.dataset.r))return;cur=+b.dataset.ti;openReplace(b.dataset.r,+b.dataset.j)});
 E(D,'mShare').onclick=()=>shareText(dutyText(D,tMon[D.k]));
 if(!D.noYear)E(D,'yShare').onclick=()=>shareText([D.title+' · '+year,...MON.flatMap((_,m)=>['','*'+fmt(new Date(year,m,1),{month:'long'})+'*',...tIdx(m).map(i=>dLine(D,i))])].join('\n'));
 E(D,'mPv').onclick=()=>openPv(D.k,tMon[D.k]);
 E(D,'mAuto').onclick=()=>openTA(D,'month');if(!D.noYear)E(D,'yAuto').onclick=()=>openTA(D,'year')});
// Teaching, Empty month: every coming Sunday of the month on screen, also names set by hand. Past Sundays stay.
$('tmEmpty').onclick=()=>{const D=DUTIES.t,m=tMon.t;if(!dutyEdit(D))return;
 const mon=fmt(new Date(year,m,1),{month:'long',year:'numeric'}),idx=futureIdx(d=>d.getMonth()===m),sn=snap();
 if(!idx.length){toast('All Sundays of '+mon+' have passed, so they stay as they are.');return}
 const full=idx.flatMap(i=>{const k=key(DATES[i]),day=ensure(k);return D.ids.flatMap(r=>day[r].map((p,j)=>p?[k,r,j]:null).filter(Boolean))});
 if(!full.length){toast(mon+' is already empty.');return}
 const past=idx.length<tIdx(m).length;
 if(!confirm('Empty '+mon+' in Teaching?\n\n'+plural(full.length,'teacher')+(full.length===1?' is':' are')+' taken off the schedule, also names you picked yourself.'+(past?' Past Sundays stay.':'')))return;
 full.forEach(([k,r,j])=>{sched[k][r][j]='';delete pins[k+'|'+r+'|'+j]});save();all();withUndo('Emptied '+mon+'.',sn)};
// auto assign: fill the coming Sundays of a month or the year with whoever served least and can make it
function taRun(o){const D=o.D,ids=D.ids,idx=futureIdx(d=>o.scope==='year'||d.getMonth()===tMon[D.k]),before={},tmp=[];
 idx.forEach(i=>{const k=key(DATES[i]),day=ensure(k);before[k]=ROLES.map(r=>day[r.id].slice());
  ids.forEach(r=>day[r].forEach((p,j)=>{const pk=k+'|'+r+'|'+j;if(!p)return;
   if(isPin(k,r,j)){if(!o.keep){delete pins[pk];day[r][j]=''}return}
   if(o.redo)day[r][j]='';else{pins[pk]=true;tmp.push(pk)}}))}); // filled places stay: held like names set by hand while filling
 const rl0=roleLim;roleLim=Object.assign({},roleLim);ids.forEach(r=>{if(o.max)roleLim[r]=o.max;else delete roleLim[r]});
 try{const T=tallies();idx.forEach(i=>fillDay(i,T,ids,null,true))}finally{roleLim=rl0;tmp.forEach(pk=>delete pins[pk])}
 const ch=[];idx.forEach(i=>{const k=key(DATES[i]),day=sched[k];ROLES.forEach((r,n)=>day[r.id].forEach((p,j)=>{const was=before[k][n][j]||'';if(p!==was)ch.push(dayStr(DATES[i])+' '+r.tag+': '+(was||'Open')+' → '+(p||'Open'))}))});
 return {ch,n:idx.length}}
const taOpts=()=>({D:TA.D,scope:TA.scope,keep:$('taKeep').checked,redo:$('taRedo').checked,max:+$('taMax').value||0});
function openTA(D,scope){TA={D,scope};$('taMonth').textContent=fmt(new Date(year,tMon[D.k],1),{month:'long',year:'numeric'});$('taYear').textContent='All of '+year;
 $('taTitle').textContent='Auto assign '+D.many;
 $('taSub').textContent='Fills each coming Sunday with the '+D.one+' who has served least and can make it. Anyone away or who can’t make it is skipped. Past Sundays stay as they are.';
 $('taKeepSub').textContent=D.many[0].toUpperCase()+D.many.slice(1)+' you picked yourself stay.';$('taMaxLbl').textContent='Each '+D.one+' at most';
 $('taMax').innerHTML='<option value="">No limit</option>'+[1,2,3,4].map(n=>`<option value="${n}">${plural(n,'Sunday')} a month</option>`).join('');
 const lim=D.ids.map(r=>roleLim[r]).find(Boolean);$('taMax').value=lim?String(lim):'';
 $('taKeep').checked=true;$('taRedo').checked=false;taRefresh();openModal('tamodal','taGo')}
function taRefresh(){$('taMonth').setAttribute('aria-pressed',String(TA.scope==='month'));$('taYear').setAttribute('aria-pressed',String(TA.scope==='year'));
 const sn=snap();let r;try{r=taRun(taOpts())}finally{restore(sn)}
 $('taPrev').innerHTML=!r.n?'<b>All these Sundays have passed.</b>':r.ch.length?`<b>${plural(r.ch.length,'change')}</b><ul>${r.ch.slice(0,8).map(c=>`<li>${esc(c)}</li>`).join('')}${r.ch.length>8?`<li>and ${r.ch.length-8} more</li>`:''}</ul>`
  :`<b>No changes.</b> Every coming Sunday already has ${D_AN(TA.D)} who can make it.`;
 $('taGo').disabled=!r.ch.length;$('taGo').textContent=r.ch.length?'Assign '+plural(r.ch.length,'place'):'Assign'}
const D_AN=D=>(/^[aeiou]/.test(D.one)?'an ':'a ')+D.one;
$('taMonth').onclick=()=>{TA.scope='month';taRefresh()};$('taYear').onclick=()=>{TA.scope='year';taRefresh()};
['taKeep','taRedo','taMax'].forEach(id=>$(id).onchange=taRefresh);
$('taCancel').onclick=()=>closeModal('tamodal');
$('taGo').onclick=()=>{if(!dutyEdit(TA.D))return;const sn=snap(),r=taRun(taOpts());save();closeModal('tamodal');all();withUndo('Assigned '+plural(r.ch.length,'place')+'.',sn)};

// ---------- start ----------
// ---------- Sunday Summary: every schedule but the prayer meeting, a Sunday or a month at a time ----------
let ssK='w',ssI=null,ssM=null;
const ssMonths=()=>{const [lo,hi]=navRange();return [...new Set(DATES.slice(lo,hi+1).map(d=>d.getMonth()))]};
function renderSummary(){if(!$('p-ssum')||!DATES.length)return;const [lo,hi]=navRange();
 if(ssI==null||ssI<lo||ssI>hi)ssI=Math.max(lo,Math.min(hi,cur));
 const ms=ssMonths();if(ssM==null||!ms.includes(ssM))ssM=ms.includes(DATES[ssI].getMonth())?DATES[ssI].getMonth():ms[0];
 $('ssW').setAttribute('aria-pressed',String(ssK==='w'));$('ssMo').setAttribute('aria-pressed',String(ssK==='m'));
 let idx;
 if(ssK==='w'){idx=[ssI];const d=DATES[ssI],day=ensure(key(d));
  $('ssHead').textContent=fmt(d,{weekday:'short',month:'short',day:'numeric'});$('ssSub').innerHTML='<span class="wd">'+fmt(d,{year:'numeric'})+' · </span>'+esc(serviceTime())+'<span class="wd"> service</span>';
  $('ssPrev').disabled=ssI<=lo;$('ssNext').disabled=ssI>=hi;
  $('ssBody').innerHTML='<div class="card"><dl class="sswk">'+ALLG.map(([g,rs])=>`<div class="ssgr"><dt class="g">${g}</dt>`+rs.flatMap(r=>day[r.id].map(p=>`<dt>${slotLabel(r)}</dt><dd class="${p?'':'o'}">${p?esc(p)+(r.id==='speaker'&&isInv(p)?' <span class="pill a">Invited</span>':''):'Open'}</dd>`)).join('')+'</div>').join('')+'</dl></div>'}
 else{idx=tIdx(ssM).filter(i=>i>=lo&&i<=hi);
  $('ssHead').textContent=fmt(new Date(year,ssM,1),{month:'long',year:'numeric'});$('ssSub').textContent=plural(idx.length,'Sunday');
  $('ssPrev').disabled=ssM<=ms[0];$('ssNext').disabled=ssM>=ms[ms.length-1];
  const days=idx.map(i=>ensure(key(DATES[i])));
  $('ssBody').innerHTML=`<div class="card ssgw"><table class="ssg${idx.length>4?' c5':''}"><thead><tr><th scope="col"><span class="vh">Role</span></th>${idx.map(i=>`<th scope="col">${dayStr(DATES[i])}</th>`).join('')}</tr></thead><tbody>`+
   ALLG.map(([g,rs])=>`<tr class="g"><th colspan="${idx.length+1}" scope="rowgroup">${g}</th></tr>`+rs.flatMap(r=>Array.from({length:Math.max(r.n,...days.map(day=>(day[r.id]||[]).length))},(_,j)=>`<tr><th scope="row">${esc(r.id==='rehearsal'?'Rehearsal leader':r.tag)}</th>${days.map(day=>{const p=day[r.id][j];return `<td class="${p?'':'o'}${r.id==='speaker'&&isInv(p)?' i':''}" title="${esc(p||'Open')}">${p?esc(p):'Open'}</td>`}).join('')}</tr>`)).join('')).join('')+'</tbody></table></div>'}
 let tot=0,fil=0;idx.forEach(i=>{const day=ensure(key(DATES[i]));ROLES.forEach(r=>day[r.id].forEach(p=>{tot++;if(p)fil++}))});
 $('ssStat').textContent=tot?(fil===tot?'Every place is filled':fil+' of '+tot+' places filled'):'No Sundays';$('ssStat').className='hstat'+(tot&&fil===tot?' ok':' w')}
function sumText(kind,x){const line=(i)=>{const d=DATES[i],day=ensure(key(d));
  return [fmt(d,{weekday:'long',month:'long',day:'numeric'}),...ALLG.flatMap(([g,rs])=>['*'+g+'*',...rs.map(r=>slotLabel(r)+': '+(day[r.id].filter(Boolean).join(', ')||'open'))])].join('\n')};
 const n=settings.name||'Beacon of Hope Baptist Church';
 if(kind==='sw')return n+' · Sunday summary\n'+serviceTime()+' service\n\n'+line(x);
 return n+' · Sunday summary · '+fmt(new Date(year,x,1),{month:'long',year:'numeric'})+'\n\n'+tIdx(x).map(line).join('\n\n')}
$('ssW').onclick=()=>{ssK='w';renderSummary()};$('ssMo').onclick=()=>{ssK='m';renderSummary()};
$('ssPrev').onclick=()=>{if(ssK==='w')ssI--;else ssM--;if(ssK==='w')ssM=DATES[ssI].getMonth();renderSummary()};
$('ssNext').onclick=()=>{if(ssK==='w')ssI++;else ssM++;if(ssK==='w')ssM=DATES[ssI].getMonth();renderSummary()};
$('ssPv').onclick=()=>openPv(ssK==='w'?'sw':'sm',ssK==='w'?ssI:ssM);
$('ssShare').onclick=async()=>{const text=sumText(ssK==='w'?'sw':'sm',ssK==='w'?ssI:ssM);
 if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({text});return}catch(e){if(e&&e.name==='AbortError')return}}
 toast(await copyText(text)?'Copied. Paste it into your team group chat.':'Your browser blocked copying.')};
function all(){renderSunday();renderMonth();renderTeam();renderTeaching();renderMe();renderSummary()}

// ---------- Me: my Sundays (this week, this month) ----------
window.pull=()=>pull(); // survey.js and calendar.js ask for fresh data after a change
window.BHBC_SUN={go:i=>goSunday(i),
 // the Sundays of the month on screen, for the list beside the line-up (desk.js)
 month:()=>{const [lo,hi]=navRange(),T=tallies(),adm=isAdmin(),me=myName();return DATES.map((d,i)=>[d,i]).filter(([d,i])=>d.getMonth()===DATES[cur].getMonth()&&i>=lo&&i<=hi).map(([d,i])=>{const day=ensure(key(d));
  return {i,k:key(d),on:i===cur,past:d<today0(),lead:day.lead[0]||'',you:WR.filter(r=>day[r.id].includes(me)).map(r=>r.one).join(', '),fix:adm?problems(i,T).length:0}})},day:k=>sample?null:sched[k]||null,time:()=>settings.time||'9:00 AM',mine:k=>{const day=sched[k],me=myName();return day&&me?ROLES.filter(r=>(day[r.id]||[]).includes(me)).map(r=>r.name):[]}};
function mineOn(i){const day=sched[key(DATES[i])],me=myName();return day&&me?ROLES.filter(r=>(day[r.id]||[]).includes(me)):[]}
function renderMe(){if(window.BHBC_HOME)BHBC_HOME.render()}
// what home.js (the Me tab) needs from the worship schedule
window.BHBC_ME={av,sees:i=>{const [lo,hi]=navRange();return i!=null&&i>=lo&&i<=hi},roles:()=>rolesOf(myName()).map(r=>r.id),outs:k=>(outs[k]||[]).map(n=>({n,why:outWhy[k+'|'+n]||''})),get year(){return year},get readOnly(){return readOnly},icon:(id,n)=>svg(id,n),
 sundays:()=>{const me=myName();return DATES.map((d,i)=>{const k=key(d);return {i,k,roles:mineOn(i).map(r=>({id:r.id,one:r.one})),out:isOut(k,me),why:outWhy[k+'|'+me]||''}})},
 cant:i=>BHBC_ME.cantK(key(DATES[i])),
 // my Sundays between a and b from every schedule (any year), one entry per Sunday with my roles and their group
 days:(a,b)=>BHBC_ME.daysOf(sched,myName(),a,b),
 daysOf:(sched,me,a,b)=>{if(!me)return [];return Object.keys(sched).map(k=>[k,dOfK(k)]).filter(([,d])=>d>=a&&d<=b).sort((x,y)=>x[1]-y[1]).map(([k])=>{
  const day=sched[k],rs=ROLES.filter(r=>(day[r.id]||[]).includes(me));const i=DATES.findIndex(d=>key(d)===k);
  return {k,i:i<0?null:i,out:isOut(k,me),why:outWhy[k+'|'+me]||'',mates:(day.ushers||[]).filter(p=>p&&p!==me),
   // who else is on, role by role: ushers with ushers, teachers with teachers, speakers and the worship team with the worship team
   team:g=>ROLES.filter(r=>grpOf(r.id)===(g==='s'?'w':g)).map(r=>({role:r.n>1?r.name:r.one,one:r.one,ps:(day[r.id]||[]).filter(p=>p&&p!==me)})).filter(x=>x.ps.length),
   roles:rs.map(r=>({id:r.id,one:r.one,g:grpOf(r.id)}))}}).filter(x=>x.roles.length)},
 cantK:k=>{const day=sched[k]||{},me=myName();cantI=k;$('oEye').textContent=fmt(dOfK(k),{weekday:'long',month:'long',day:'numeric'})+' · '+[...ROLES.filter(r=>(day[r.id]||[]).includes(me)).map(r=>r.one),...(window.BHBC_PM?BHBC_PM.mine(me).filter(x=>x.k===k).flatMap(x=>x.parts):[])].join(', ');$('oWhy').value='';openModal('omodal','oWhy')},
 // the Teaching or Ushers Month page, at the month of k when it is in the year shown
 goDuty:(g,k)=>{const d=dOfK(k);if(d.getFullYear()===year)tMon[g]=d.getMonth();location.hash='#'+g+'month'},
 back:k=>{const me=myName();outs[k]=(outs[k]||[]).filter(p=>p!==me);if(!outs[k].length)delete outs[k];delete outWhy[k+'|'+me];save();all();toast('Thanks. You’re back on for that day.')}};
let cantI=null;
$('oCancel').onclick=()=>closeModal('omodal');
$('oOk').onclick=()=>{if(cantI==null)return;const k=cantI,me=myName(),why=$('oWhy').value.trim();
 if(!isOut(k,me))(outs[k]=outs[k]||[]).push(me);if(why)outWhy[k+'|'+me]=why;else delete outWhy[k+'|'+me];
 closeModal('omodal');save();all();toast('Sent. The admins will see it and find someone to cover.')};

// ---------- Drive (shared folder, through the spreadsheet) ----------
$('pdrive').onclick=e=>busy(e.currentTarget,'Saving to Drive…',async()=>{await BHBC.saveToDrive('lineups',safeName(fmt(new Date(year,month,1),{month:'long',year:'numeric'})+' worship line-up')+'.pdf',await schedulePdf([month],true));toast('Saved the PDF in the Line-ups folder.')});

// ---------- what this person sees ----------
function needOk(n){return n.split(/\s+/).every(w=>w==='super'?(!ON()||access()==='super'):w==='full'?(!ON()||fullish(access())):w==='admin'?isAdmin():w==='online'?ON():w==='local'?!ON():true)}
// Sunday School and Printing Request load after this file: until then the copy kept on this device tells if they are there,
// so that a refresh stays on them and doesn't show Me first
function pageOn(v){if(!ON())return false;const m=v==='print'?window.PRINTS:window.SUNDAY;if(m)return !!m.on;
 const c=load(v==='print'?'bhbc-prn':'bhbc-ss'),d=c&&BHBC.me&&c.me===BHBC.me.name&&c.d;return !!d&&(v==='print'||(d.cls||[]).length>0||(!!d.old&&BHBC.me.access==='super'))}
function applyAccess(){const a=access();
 document.querySelectorAll('[data-need]').forEach(el=>el.classList.toggle('nope',!needOk(el.dataset.need)));
 document.body.dataset.access=ON()?a:'local';
 if(ON()&&BHBC.me){$('setWho').innerHTML='<b>'+esc(BHBC.me.name)+'</b><small>'+esc(ACCESS_LABEL[a])+'</small>'}
 setViews(v=>isStudent()?v==='sschool':v==='sschool'||v==='print'?pageOn(v):!ON()?v!=='me'&&v!=='admin'&&v!=='logins'&&v!=='prayer'&&v!=='finance'&&v!=='survey'&&v!=='calendar'&&v!=='meetings'&&v!=='announce'&&v!=='pastor'&&v!=='groups'&&v!=='tools'&&v!=='notes'&&v!=='find'&&v!=='person':v==='me'||v==='notes'||v==='find'||v==='person'||v==='sunday'||v==='month'||v==='ssum'||(a!=='user'&&v==='team')||(v==='meetings'&&(fullish(a)||hasTab('finance')||hasTab('survey')||hasTab('meetings')))||(DUTY_OF[v]&&dutyView(DUTIES[DUTY_OF[v]]))||(v==='prayer'&&hasTab('schedules'))||(v==='finance'&&hasTab('finance'))||(v==='survey'&&hasTab('survey'))||((v==='admin'||v==='groups'||v==='logins')&&a==='super')||v==='calendar'||v==='announce'||v==='pastor'||(v==='tools'&&songTeam()),()=>isStudent()?'sschool':ON()?'me':'sunday')}
$('logout').onclick=()=>{if(confirm('Log out of BHBC Portal on this device?')){closeModal('settings');BHBC.logout()}};
$('setPwGo').onclick=e=>busy(e.currentTarget,'Saving…',async()=>{const n=$('setPwNew').value;if(n.length<4){$('setPwMsg').textContent='Use at least 4 characters.';return}
 const j=await BHBC.call('password',{old:$('setPwOld').value,password:n});$('setPwMsg').textContent=j.ok?'':(j.error||'Could not change it.');if(j.ok){$('setPwOld').value='';$('setPwNew').value='';BHBC_SET.page('');toast('Password changed.')}},$('setPwMsg'));

if(ON()){
 // start from the last copy on this device (read-only), then load the spreadsheet once logged in
 const c=load(CACHE),me=BHBC.me;readOnly=true;year=today0().getMonth()===11?today0().getFullYear()+1:today0().getFullYear();DATES=sundays(year);ROLES.forEach(r=>team[r.id]=[]);
 if(c&&c.data&&me&&c.me===me.name){applyData(c.data);myVer=c.ver||0;myStamp=c.stamp||'';
  // usable at once: changes made now are saved once the spreadsheet has answered
  base=clone(stateObj());readOnly=false}
 cur=nextIdx();month=DATES[cur].getMonth();
 window.teamPeople=()=>people();applyAccess();all();route();
 if(me&&!base)syncStat('Loading','load');
 BHBC.ready().then(()=>{applyAccess();if(!base)syncStat('Loading','load');pull(true)});
 setInterval(()=>{if(!document.hidden)check()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 addEventListener('online',()=>check());
}else{
{const st=load(KEYS.schedule),now=new Date(),y0=now.getMonth()===11?now.getFullYear()+1:now.getFullYear();
 if(st&&st.team){limits=st.limits||{};roleLim=st.roleLim||{};defM=st.defM||0;team=st.team;rulesTxt=st.rulesTxt||'';year=st.year||y0;sched=st.sched||{};sample=!!st.sample;pins=st.pins||{};outs=st.outs||{};setAway(st.away||{});dirty=!!st.dirty;rl=Object.assign({piano:true,first:''},st.rl||{});DATES=sundays(year)}
 else{sample=true;limits={'Grace Uy':{m:2},'Joy Santos':{m:2},'Mark Reyes':{y:20}};team=JSON.parse(JSON.stringify(SAMPLE));rulesTxt=SAMPLE_RULES;setAway(SAMPLE_AWAY);year=y0;DATES=sundays(year)}
 if(sample&&!(team.rehearsal||[]).length)team.rehearsal=SAMPLE.rehearsal.slice();
 ROLES.forEach(r=>team[r.id]=(team[r.id]||[]).filter(Boolean));setRules(rulesTxt);
 if(!Object.keys(sched).length)generate(false);save();
 cur=nextIdx();month=DATES[cur].getMonth()}
window.teamPeople=()=>people();
applyAccess();all();route();
}
})();
