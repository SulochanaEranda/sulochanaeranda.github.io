// FRONT END. All sign-in and data goes through backend.js.
import * as api from './backend.js';
const GIPHY_KEY=''; // optional: free key from developers.giphy.com turns on GIF search
const $=id=>document.getElementById(id);
const SUBS={maths:['Combined Maths','--maths'],physics:['Physics','--phys'],chemistry:['Chemistry','--chem']};
const ST=[1,2,3,4],EA=[5,6,7],EB=[8,9,10],ALL=[...ST,...EA,...EB],max=n=>n<5?100:150;
let papers=[],ready=false,current=null,metric='total',group='st',sig='';
let me=null,viewing=null,partnerId=null,users={},all={},msgs=[],attach=null,openBar=null;
const mine=()=>viewing===me;
const nameOf=api.displayName,picOf=api.picture;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=v=>v==null?'–':String(+v.toFixed(1));
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;

function score(p){
  const q=p.q||{},has=n=>q[n]!=null,sum=a=>a.reduce((t,n)=>t+(q[n]||0),0);
  const mcq=p.mcq==null?null:p.mcq*2,p2=ALL.some(has)?sum(ALL)/10:null;
  return {mcq,p2,total:mcq!=null&&p2!=null?(mcq+p2)/2:null};
}
const sorted=(list=papers)=>[...list].sort((a,b)=>(a.date+a.created).localeCompare(b.date+b.created));
const GROUPS={mcq:['MCQ',[0]],st:['Structured',ST],a:['Essay A',EA],b:['Essay B',EB]};
const qget=n=>n?p=>p.q?.[n]==null?null:p.q[n]/max(n)*100:p=>score(p).mcq;
const series=get=>sorted().map(p=>({v:get(p),name:p.name,date:p.date})).filter(d=>d.v!=null);

/* charts: one series each, 0-100 % */
function chart(el,data,{h=240,mini=false,color='var(--acc)',target=null}={}){
  const W=Math.max(el.clientWidth,160),L=mini?3:30,R=mini?5:12,T=8,B=mini?5:24,n=data.length;
  const x=i=>n<2?(W+L-R)/2:L+i*(W-L-R)/(n-1),y=v=>T+(100-v)*(h-T-B)/100;
  let s=`<svg height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${n?'Latest '+fmt(data[n-1].v)+'% of '+n+' marks':'No marks'}">`;
  for(const v of mini?[0,50,100]:[0,25,50,75,100])s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>`+(mini?'':`<text x="0" y="${y(v)+4}" font-size="11" fill="var(--mute)">${v}</text>`);
  if(target!=null)s+=`<line x1="${L}" x2="${W-R}" y1="${y(target)}" y2="${y(target)}" stroke="var(--mute)" stroke-dasharray="6 5"/><text x="${L+4}" y="${y(target)-5}" font-size="11" fill="var(--mute)">Target ${target}</text>`;
  if(n){
    const pts=data.map((d,i)=>x(i)+','+y(d.v)).join(' L');
    if(n>1)s+=`<path class="fade" d="M${x(0)},${y(0)} L${pts} L${x(n-1)},${y(0)}Z" fill="${color}" opacity=".12"/><path class="draw" pathLength="1" d="M${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    data.forEach((d,i)=>{if(!mini&&n<25||i==n-1)s+=`<circle class="fade" cx="${x(i)}" cy="${y(d.v)}" r="4.5" fill="${color}" stroke="var(--card)" stroke-width="2"/>`});
  }
  if(!mini&&n){s+=`<text x="${n>1?L:x(0)}" y="${h-5}" font-size="11" fill="var(--mute)" text-anchor="${n>1?'start':'middle'}">${esc(data[0].name.slice(0,20))}</text>`;if(n>1)s+=`<text x="${W-R}" y="${h-5}" font-size="11" fill="var(--mute)" text-anchor="end">${esc(data[n-1].name.slice(0,20))}</text>`}
  el.innerHTML=s+`<line class="cross" y1="${T}" y2="${h-B}" stroke="var(--mute)" visibility="hidden"/></svg><div class="tip" hidden></div>`;
  if(!n)return;
  const tip=el.querySelector('.tip'),cross=el.querySelector('.cross');
  el.onpointermove=el.onpointerdown=e=>{
    const px=e.clientX-el.getBoundingClientRect().left;
    const i=data.reduce((b,_,j)=>Math.abs(x(j)-px)<Math.abs(x(b)-px)?j:b,0),d=data[i];
    tip.textContent=`${d.name}: ${fmt(d.v)}% (${d.date})`;tip.hidden=false;
    const half=tip.offsetWidth/2;tip.style.left=Math.min(W-half,Math.max(half,x(i)))+'px';tip.style.top=Math.max(30,y(d.v))+'px';
    cross.setAttribute('x1',x(i));cross.setAttribute('x2',x(i));cross.setAttribute('visibility','visible');
  };
  el.onpointerleave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
}
function countUp(root){
  root.querySelectorAll('[data-count]').forEach(el=>{
    const end=+el.dataset.count;if(still)return el.textContent=fmt(end)+'%';
    const t0=performance.now();
    const tick=t=>{const k=Math.min(1,Math.max(0,(t-t0)/900));el.textContent=fmt(end*(1-(1-k)**3))+'%';if(k<1)requestAnimationFrame(tick)};
    requestAnimationFrame(tick);
  });
}

/* subject chooser with flasks */
const FLASK='M45 8H75M50 8V55L14 128Q8 144 25 144H95Q112 144 106 128L70 55V8';
function renderChooser(){
  const t=series(p=>score(p).total),last=t.at(-1)?.v;
  $('hello').textContent=mine()?`Hi ${nameOf(me)}, which subject today?`:`${nameOf(viewing)}'s subjects`;
  $('subs').innerHTML=Object.entries(SUBS).map(([k,[name,c]])=>{
    const v=k==='chemistry'?last:null;
    return `<button class="sub" data-sub="${k}" style="--c:var(${c})">
<svg viewBox="0 0 120 150" aria-hidden="true"><clipPath id="clip-${k}"><path d="${FLASK}Z"/></clipPath>
<g clip-path="url(#clip-${k})"><g class="level" style="transform:translateY(150px)" data-y="${144-(v??8)*1.3}"><path class="wave" d="M0 0q15-7 30 0t30 0t30 0t30 0t30 0t30 0V160H0Z" fill="var(${c})" opacity=".8"/></g></g>
<path d="${FLASK}" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h2>${name}</h2>${k==='chemistry'?`<span class="num">${v==null?'–':fmt(v)+'%'}</span><span class="mute">${papers.length?papers.length+(papers.length>1?' papers':' paper'):'No papers yet'}</span>`:'<span class="num">–</span><span class="mute">Coming soon</span>'}</button>`}).join('');
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.level').forEach(g=>g.style.transform=`translateY(${g.dataset.y}px)`)));
}

/* subject page */
function renderSubject(){
  const [name,c]=SUBS[current],el=$('subject');
  if(current!=='chemistry'){el.innerHTML=`<h1>${name}</h1><div class="panel empty" style="margin-top:16px"><h2>Coming soon</h2><p class="mute">The paper structure for ${name} isn't set up yet.</p></div>`;return}
  if(!papers.length){el.innerHTML=`<h1>${name}</h1><div class="panel empty" style="margin-top:16px"><h2>${mine()?'Add your first paper':'No papers yet'}</h2><p class="mute">Progress charts appear here after the first paper.</p>${mine()?'<button class="go" data-add>＋ Add paper</button>':''}</div>`;return}
  const t=series(p=>score(p).total),v=t.map(d=>d.v),diff=v.length>1?v.at(-1)-v.at(-2):null;
  const stat=(label,val,extra='')=>`<div><span class="num" ${val==null?'':`data-count="${val}"`}>–</span><span class="mute">${label} ${extra}</span></div>`;
  el.innerHTML=`<div class="head"><h1>${name}</h1>${mine()?'<button class="go" data-add>＋ Add paper</button>':''}</div>
<div class="panel"><div class="stats">${stat('latest total',v.at(-1),diff==null?'':`<b class="${diff<0?'down':'up'}">${diff<0?'▼':'▲'} ${fmt(Math.abs(diff))}</b>`)}${stat('average',v.length?v.reduce((a,b)=>a+b)/v.length:null)}${stat('best',v.length?Math.max(...v):null)}</div>
<div class="head" style="margin-bottom:8px"><h2>Mark progress</h2><div class="seg">${[['total','Total'],['mcq','MCQ'],['p2','Paper II']].map(([k,l])=>`<button data-metric="${k}" aria-pressed="${k===metric}">${l}</button>`).join('')}</div></div><div class="chart" id="main"></div></div>
<h2>Question by question</h2><p class="mute">Each mark as a percentage of the question's maximum.</p>
<div class="seg qtabs">${Object.entries(GROUPS).map(([k,[l]])=>`<button data-group="${k}" aria-pressed="${k===group}">${l}</button>`).join('')}</div><div class="minis" id="minis"></div>
<div class="panel"><h2>Your papers (${papers.length})</h2><div class="papers" tabindex="0" role="region" aria-label="Your papers">${sorted().reverse().map(p=>{const s=score(p);return `<div class="row"><div><b>${esc(p.name)}</b><div class="mute">${esc(p.date)}, MCQ ${fmt(s.mcq)}, Paper II ${fmt(s.p2)}</div></div><span class="num">${s.total==null?'–':fmt(s.total)+'%'}</span><button data-fb="${esc(p.id)}" aria-label="Feedback on ${esc(p.name)}">💬 ${api.feedbackFor(viewing,p.id).length||''}</button>${mine()?`<button data-edit="${esc(p.id)}">Edit</button><button data-del="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">✕</button>`:''}</div>`}).join('')}</div></div>`;
  drawMain();drawQuestions();
  countUp(el);
}
function drawQuestions(){
  const box=$('minis');if(!box)return;const nums=GROUPS[group][1];
  box.innerHTML=nums.map(n=>{
    const d=series(qget(n)),last=d.at(-1),ch=d.length>1?last.v-d.at(-2).v:null;
    return `<article class="mini"><header><h3>${n?'Question '+n:'MCQ'}</h3><span class="num">${last?fmt(last.v)+'%':'–'}</span></header><div class="mute">${ch==null?(d.length?'1 mark so far':'Not attempted yet'):`${ch?`<b class="${ch<0?'down':'up'}">${ch<0?'▼':'▲'} ${fmt(Math.abs(ch))}</b> since last time`:'Same as last time'}, best ${fmt(Math.max(...d.map(x=>x.v)))}%`}</div>${d.length?`<div class="chart" data-q="${n}"></div>`:''}</article>`}).join('');
  box.querySelectorAll('[data-q]').forEach(c=>chart(c,series(qget(+c.dataset.q)),{h:180}));
}
function drawMain(){if($('main'))chart($('main'),series(p=>score(p)[metric]),{})}

const face=id=>picOf(id)?`<img src="${esc(picOf(id))}" alt="" referrerpolicy="no-referrer">`:esc(nameOf(id)[0].toUpperCase());
function avatar(){$('avatar').innerHTML=face(me);$('bigava').innerHTML=face(viewing)}
function render(){
  if(!me)return;
  papers=all[viewing]||[];
  avatar();$('login').hidden=true;$('chooser').hidden=!!current;$('subject').hidden=!current;$('home').hidden=!current;
  for(const id of['who','inboxbtn','avatar'])$(id).hidden=false;
  $('who').innerHTML=`<button data-view="${esc(me)}" aria-pressed="${mine()}">${picOf(me)?face(me):''}Me</button>`+(partnerId?`<button data-view="${esc(partnerId)}" aria-pressed="${!mine()}">${picOf(partnerId)?face(partnerId):''}${esc(nameOf(partnerId))}</button>`:'<button disabled>Partner not joined</button>');
  $('banner').hidden=mine();$('banner').textContent=mine()?'':`Viewing ${nameOf(viewing)}'s marks (view only)`;
  $('welcome').textContent=mine()?api.welcomeForMe():'';
  document.documentElement.style.setProperty('--acc',current?`var(${SUBS[current][1]})`:'var(--chem)');
  current?renderSubject():renderChooser();
}
function refresh(){
  const people=Object.entries(users).map(([id,u])=>[id,u.name,u.pic,u.photo,u.welcomeForPartner]);
  const next=JSON.stringify([viewing,partnerId,people,all,msgs.map(m=>m.target?.paperId)]);
  if(next!==sig){sig=next;render()}
}
function animate(){const v=current?$('subject'):$('chooser');v.classList.remove('view');void v.offsetWidth;v.classList.add('view')}
function go(sub){current=sub;render();scrollTo(0,0);animate()}

/* saving: the backend uses marks:{mcq,q1..}, the screens use mcq and q */
const toUI=p=>{
  const num=v=>Number.isFinite(v)?v:null,q={};
  for(const n of ALL)if(num(p.marks?.['q'+n])!=null)q[n]=p.marks['q'+n];
  return {id:p.id,name:String(p.name||''),date:String(p.date||''),created:String(p.created||''),notes:p.notes||'',mcq:num(p.marks?.mcq),q};
};
const save=p=>api.savePaper({id:p.id,subject:'chemistry',name:p.name,date:p.date,created:p.created,notes:p.notes,
  marks:{mcq:p.mcq,...Object.fromEntries(Object.entries(p.q).map(([n,v])=>['q'+n,v]))}});

function toast(text,action,fn){
  document.querySelector('.toast')?.remove();
  const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=text;
  if(action){const b=document.createElement('button');b.textContent=action;b.onclick=()=>{t.remove();fn()};t.append(b)}
  document.body.append(t);setTimeout(()=>t.remove(),6000);
}
function confetti(){
  if(still)return;
  for(let i=0;i<60;i++){
    const b=document.createElement('i');b.className='bit';b.style.cssText=`left:50%;top:45%;background:var(${['--chem','--maths','--phys'][i%3]})`;document.body.append(b);
    const a=Math.random()*6.28,r=80+Math.random()*220;
    b.animate([{transform:'none',opacity:1},{transform:`translate(${Math.cos(a)*r}px,${Math.sin(a)*r+160}px) rotate(${r*3}deg)`,opacity:0}],{duration:1100+Math.random()*500,easing:'cubic-bezier(.1,.7,.4,1)'}).onfinish=()=>b.remove();
  }
}
const open=d=>{d.classList.remove('closing');d.showModal()};
function close(d){if(!d.open||d.classList.contains('closing'))return;if(still)return d.close();d.classList.add('closing');setTimeout(()=>{d.close();d.classList.remove('closing')},220)}

/* add / edit pop-up */
let draft,step=0,editing=null;
const blank=()=>({name:'',date:today(),mcq:'',q:{},pick:{a:[],b:[]}});
const field=(n)=>`<label>Question ${n} (out of ${max(n)})<input data-n="${n}" type="number" inputmode="decimal" min="0" max="${max(n)}" value="${esc(draft.q[n]??'')}"></label>`;
function parsed(){
  const q={},active=[...ST,...draft.pick.a,...draft.pick.b];
  for(const n of active)if(draft.q[n]!=null&&draft.q[n]!=='')q[n]=Number(draft.q[n]);
  return {name:draft.name.trim(),date:draft.date||today(),mcq:draft.mcq===''?null:Number(draft.mcq),q};
}
function problem(at){
  const p=parsed();
  if(!p.name)return [0,'Give the paper a name.'];
  if(p.mcq!=null&&!(Number.isInteger(p.mcq)&&p.mcq>=0&&p.mcq<=50))return [0,'MCQ is a whole number from 0 to 50.'];
  for(const n in p.q)if(!(p.q[n]>=0&&p.q[n]<=max(+n)))return [n<5?1:2,`Question ${n} must be from 0 to ${max(+n)}.`];
  if(at===2&&p.mcq==null&&!Object.keys(p.q).length)return [0,'Enter at least one mark.'];
  return null;
}
function live(){const s=score(parsed());$('live').textContent=s.total!=null?`Total ${fmt(s.total)}%`:s.mcq!=null?`MCQ ${fmt(s.mcq)}%`:s.p2!=null?`Paper II ${fmt(s.p2)}%`:''}
function essays(part,nums,label){
  return `<div><h3>Essay ${label}</h3><p class="mute">Tap the 2 questions you did.</p><div class="chips">${nums.map(n=>`<button type="button" data-chip="${part}${n}" aria-pressed="${draft.pick[part].includes(n)}">Q${n}</button>`).join('')}</div><div class="two">${[...draft.pick[part]].sort((a,b)=>a-b).map(field).join('')}</div></div>`;
}
function renderForm(){
  $('steps').innerHTML=['MCQ','Structured','Essay'].map((l,i)=>`<button type="button" data-step="${i}" ${i===step?'aria-current="step"':''}>${l}</button>`).join('');
  $('form').innerHTML=`<div class="page">${[
    ()=>`<label>Paper name<input data-k="name" maxlength="60" placeholder="Full paper 14" value="${esc(draft.name)}"></label>${!editing&&nextNames().length>1?`<div class="chips" style="margin:-4px 0 0;flex-wrap:wrap">${nextNames().map(n=>`<button type="button" data-name="${esc(n)}" aria-pressed="${n===draft.name}">${esc(n)}</button>`).join('')}</div>`:''}<label>Date<input data-k="date" type="date" value="${esc(draft.date)}"></label><label>MCQ correct answers (out of 50)<input data-k="mcq" type="number" inputmode="numeric" min="0" max="50" value="${esc(draft.mcq)}"></label>`,
    ()=>`<p class="mute">Leave a box empty if you have no mark for it.</p><div class="two">${ST.map(field).join('')}</div>`,
    ()=>essays('a',EA,'Part A')+essays('b',EB,'Part B')
  ][step]()}</div>`;
  $('back').style.visibility=step?'visible':'hidden';$('next').textContent=step===2?'Save paper':'Next';$('err').textContent='';live();
}
/* next name in each series, most recently added series first */
function nextNames(){
  const taken=new Set(papers.map(p=>p.name.toLowerCase())),seen=new Set(),out=[];
  for(const p of [...papers].sort((a,b)=>String(b.created).localeCompare(String(a.created)))){
    const m=p.name.match(/^(.*?)(\d+)(\D*)$/);if(!m)continue;
    const key=(m[1]+'#'+m[3]).toLowerCase();if(seen.has(key))continue;seen.add(key);
    const top=Math.max(...papers.map(x=>{const k=x.name.match(/^(.*?)(\d+)(\D*)$/);return k&&(k[1]+'#'+k[3]).toLowerCase()===key?+k[2]:0}));
    let n=top+1,name;do{name=m[1]+String(n++).padStart(m[2].length,'0')+m[3]}while(taken.has(name.toLowerCase()));
    out.push(name);if(out.length===3)break;
  }
  return out;
}
function openPaper(p){
  editing=p?.id||null;step=0;draft=blank();if(!p)draft.name=nextNames()[0]||'';
  if(p){Object.assign(draft,{name:p.name,date:p.date,mcq:p.mcq??'',q:{...p.q}});draft.pick={a:EA.filter(n=>p.q?.[n]!=null),b:EB.filter(n=>p.q?.[n]!=null)}}
  $('ptitle').textContent=p?'Edit paper':'Add a paper';renderForm();open($('paper'));
}
function fail([at,msg]){step=at;renderForm();$('err').textContent=msg;const d=$('paper');d.classList.add('shake');setTimeout(()=>d.classList.remove('shake'),400)}
async function next(){
  const bad=problem(step);
  if(bad&&bad[0]<=step)return fail(bad);
  if(step<2){step++;return renderForm()}
  if(bad)return fail(bad);
  if(!ready)return $('err').textContent='Your marks are still loading. Try again in a moment.';
  const p=parsed(),old=papers.find(x=>x.id===editing),id=editing;
  p.id=id;p.notes=old?.notes||'';
  p.created=old?.created||new Date().toISOString();
  const best=Math.max(-1,...papers.filter(x=>x.id!==id).map(x=>score(x).total??-1)),t=score(p).total;
  $('next').disabled=true;
  try{save(p).catch(()=>toast('That paper could not be saved'));draft=null;close($('paper'));if(t!=null&&best>=0&&t>best){confetti();toast(`New best: ${fmt(t)}%`)}else toast('Paper saved')}
  catch{$('err').textContent='Could not save. Your marks are still here, so try again.'}
  $('next').disabled=false;
}
$('form').addEventListener('input',e=>{const t=e.target;if(t.dataset.k)draft[t.dataset.k]=t.value;else draft.q[t.dataset.n]=t.value;$('err').textContent='';live()});
$('form').onsubmit=e=>e.preventDefault();
$('form').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();next()}};
$('next').onclick=next;$('back').onclick=()=>{step--;renderForm()};
$('home').onclick=()=>go(null);
$('avatar').onclick=()=>{
  $('pname').value=nameOf(viewing);$('pnote').value=users[me]?.welcomeForPartner||'';$('pmsg').textContent='';
  $('prtitle').textContent=mine()?'Your profile':`${nameOf(viewing)}'s profile`;
  $('mineonly').hidden=!mine();avatar();open($('profile'));
};

document.addEventListener('click',async e=>{
  if(e.target.tagName==='DIALOG'){const r=e.target.getBoundingClientRect();if((e.target.id==='profile'||e.target.id==='inbox')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))close(e.target);return}
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('close' in d)close(b.closest('dialog'));
  if(d.sub)go(d.sub);
  if(d.view&&d.view!==viewing){viewing=d.view;refresh();animate()}
  if(d.fb){const p=papers.find(x=>x.id===d.fb);attach={owner:viewing,paperId:p.id,name:p.name,field:'paper'};openInbox()}
  if('add' in d)openPaper();
  if(d.edit)openPaper(papers.find(p=>p.id===d.edit));
  if(d.metric){metric=d.metric;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));drawMain()}
  if(d.group){group=d.group;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));const m=$('minis');m.style.animation='none';void m.offsetWidth;m.style.animation='';drawQuestions()}
  if(d.name){draft.name=d.name;renderForm()}
  if(d.step){const bad=problem(0);if(+d.step>step&&bad&&bad[0]<+d.step)return fail(bad);step=+d.step;renderForm()}
  if(d.chip){const part=d.chip[0],n=+d.chip.slice(1),list=draft.pick[part];
    if(list.includes(n))draft.pick[part]=list.filter(x=>x!==n);
    else if(list.length<2)list.push(n);
    else return $('err').textContent='You can pick only 2. Tap a chosen one to swap it.';
    renderForm()}
  if(d.del){const p=papers.find(x=>x.id===d.del);if(!p)return;
    try{await api.deletePaper(p.id);toast('Paper deleted','Undo',()=>save(p).catch(()=>toast('Could not restore it')))}catch{toast('Could not delete. Try again.')}}
});

/* profile: name and picture can be changed for either of you */
async function profileTask(task,done){
  try{await task();avatar();$('pmsg').textContent=done}catch{$('pmsg').textContent='Could not save. Try again.'}
}
$('psave').onclick=()=>profileTask(async()=>{
  await api.saveProfile(viewing,{name:$('pname').value});
  if(mine())await api.setWelcomeForPartner($('pnote').value);
},'Saved');
$('pick').onclick=$('bigava').onclick=()=>$('pic').click();
$('nopic').onclick=()=>profileTask(()=>api.saveProfile(viewing,{pic:''}),'Picture removed');
$('pic').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)profileTask(async()=>api.saveProfile(viewing,{pic:await api.pictureFromFile(f)}),'Picture updated')};
function download(filename,data){
  const url=URL.createObjectURL(new Blob([data])),a=document.createElement('a');a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);$('pmsg').textContent='Downloaded '+filename;
}
$('exjson').onclick=()=>api.downloadBackup();
$('excsv').onclick=()=>{
  const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
  const rows=[['Paper','Date','MCQ correct',...ALL.map(n=>'Q'+n),'Paper II','Total'],...sorted(all[me]||[]).map(p=>{const s=score(p);return [p.name,p.date,p.mcq,...ALL.map(n=>p.q?.[n]),s.p2,s.total]})];
  download(`chemistry-marks-${today()}.csv`,rows.map(r=>r.map(cell).join(',')).join('\r\n'));
};
$('imp').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  $('pmsg').textContent='Importing…';
  try{const n=await api.importBackup(f);$('pmsg').textContent=`Imported ${n} paper${n===1?'':'s'}.`}
  catch{$('pmsg').textContent="Couldn't import that file. Use a backup from this tracker."}
};

let rz,width=innerWidth;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(innerWidth!==width){width=innerWidth;if(current)renderSubject()}},200)});
/* inbox */
const EMOJI=['❤️','😂','😮','😢','👏','🔥'];
let shown=new Set();
function badge(){const n=api.unreadCount();$('badge').hidden=!n;$('badge').textContent=n}
function markRead(){if($('inbox').open)Promise.resolve(api.markRead()).catch(()=>{})}
function renderMsgs(){
  const box=$('msgs'),atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<80;
  box.innerHTML=msgs.length?msgs.map(m=>{
    const counts={};Object.values(m.reactions||{}).forEach(r=>{if(EMOJI.includes(r))counts[r]=(counts[r]||0)+1});
    const gif=/^https:\/\//.test(m.gif||'')?`<img src="${esc(m.gif)}" alt="GIF" referrerpolicy="no-referrer">`:'';
    return `<div class="msg ${m.from===me?'mine':''} ${shown.has(m.id)?'':'new'}">
<button class="bubble" data-msg="${esc(m.id)}">${m.target?`<span class="ref">📄 ${esc(nameOf(m.target.owner))}: ${esc(m.target.label)}</span>`:''}${gif}${esc(m.text||'')}</button>
<div class="reacts">${Object.entries(counts).map(([r,n])=>`<button data-react="${r}" data-id="${esc(m.id)}">${r} ${n>1?n:''}</button>`).join('')}</div>
${openBar===m.id?`<div class="bar">${EMOJI.map(r=>`<button data-react="${r}" data-id="${esc(m.id)}">${r}</button>`).join('')}${m.from===me?`<button data-unsend="${esc(m.id)}">Delete</button>`:''}</div>`:''}
<span class="stamp">${esc(nameOf(m.from))}, ${new Date(m.at).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</span></div>`}).join(''):'<p class="mute">Say hi, or tap 💬 on a paper to leave feedback. Tap a message to react.</p>';
  shown=new Set(msgs.map(m=>m.id));
  if(atEnd)box.scrollTop=box.scrollHeight;
}
const FIELDS=[['paper','Whole paper'],['total','Total'],['mcq','MCQ'],...ALL.map(n=>['q'+n,'Q'+n]),['notes','Notes']];
function showAttach(){
  $('attach').hidden=!attach;if(!attach)return;
  $('about').textContent=`Feedback on ${nameOf(attach.owner)}: ${attach.name}`;
  const p=(all[attach.owner]||[]).find(x=>x.id===attach.paperId);
  $('fields').innerHTML=FIELDS.filter(([k])=>k==='paper'||k==='total'||(k==='mcq'?p?.mcq!=null:k==='notes'?p?.notes:p?.q[k.slice(1)]!=null))
    .map(([k,l])=>`<button type="button" data-field="${k}" aria-pressed="${attach.field===k}">${l}</button>`).join('');
}
$('fields').onclick=e=>{const k=e.target.closest('[data-field]')?.dataset.field;if(k){attach.field=k;showAttach();$('text').focus()}};
function openInbox(){showAttach();renderMsgs();if(!$('inbox').open)open($('inbox'));$('msgs').scrollTop=$('msgs').scrollHeight;markRead()}
function send(extra){
  const target=attach&&{owner:attach.owner,paperId:attach.paperId,field:attach.field,label:`${attach.name}, ${FIELDS.find(f=>f[0]===attach.field)[1]}`};
  api.send({target,...extra}).catch(()=>toast('Message not sent. Check your connection and try again.'));
  attach=null;showAttach();
}
$('inboxbtn').onclick=()=>{attach=null;openInbox()};
$('unattach').onclick=()=>{attach=null;showAttach()};
$('send').onsubmit=e=>{
  e.preventDefault();const text=$('text').value.trim();if(!text)return;$('text').value='';
  send(/^https:\/\/\S+\.gif(\?\S*)?$/i.test(text)?{gif:text}:{text});
};
EMOJI.forEach(x=>{const b=document.createElement('button');b.type='button';b.textContent=x;b.onclick=()=>{$('text').value+=x;$('text').focus()};$('quick').append(b)});
$('msgs').addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.msg){openBar=openBar===d.msg?null:d.msg;renderMsgs()}
  if(d.react){openBar=null;renderMsgs();api.react(d.id,d.react).catch(()=>toast('Could not react'))}
  if(d.unsend){openBar=null;api.deleteMessage(d.unsend).catch(()=>toast('Could not delete'))}
});

/* GIFs: a pasted .gif link also works */
let gifTimer;
async function findGifs(){
  const grid=$('gifgrid'),q=$('gifq').value.trim();
  if(/^https:\/\/\S+\.gif(\?\S*)?$/i.test(q)){grid.innerHTML=`<button type="button" data-gif="${esc(q)}"><img src="${esc(q)}" alt="Send this GIF"></button>`;return}
  if(!GIPHY_KEY){grid.innerHTML='<p class="mute">Paste a .gif link above to send it.</p>';return}
  try{
    const res=await fetch(`https://api.giphy.com/v1/gifs/${q?'search':'trending'}?${new URLSearchParams({api_key:GIPHY_KEY,q,limit:'12',rating:'pg-13'})}`);
    if(!res.ok)throw 0;
    const {data}=await res.json();
    grid.innerHTML=data.map(g=>`<button type="button" data-gif="${esc(g.images.fixed_width.url)}"><img src="${esc(g.images.fixed_width.url)}" alt="${esc(g.title||'GIF')}" loading="lazy"></button>`).join('')||'<p class="mute">No GIFs found.</p>';
  }catch{grid.innerHTML='<p class="mute">GIF search is unavailable right now. Try again later.</p>'}
}
$('gifbtn').onclick=()=>{$('gifs').hidden=!$('gifs').hidden;if(!$('gifs').hidden)findGifs()};
$('gifq').oninput=()=>{clearTimeout(gifTimer);gifTimer=setTimeout(findGifs,600)};
$('gifgrid').onclick=e=>{const b=e.target.closest('[data-gif]');if(b){send({gif:b.dataset.gif});$('gifs').hidden=true}};

/* sign-in and live data */
const opened=Date.now();let known=new Set();
function loginScreen(text,button){
  $('login').hidden=false;$('signin').hidden=!button;$('status').textContent=text;
  for(const id of['chooser','subject','home','who','inboxbtn','avatar','banner'])$(id).hidden=true;
}
$('signin').onclick=()=>api.signIn().catch(e=>$('status').textContent=`Sign-in didn't finish (${e.code}). Try again.`);
$('signout').onclick=()=>{close($('profile'));api.signOut()};
api.start(state=>{
  if(state.status!=='ready'){
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    me=viewing=current=partnerId=attach=null;ready=false;users={};all={};msgs=[];sig='';shown=new Set();known=new Set();
    if(state.error)return loginScreen(`Something went wrong: ${state.error}`,true);
    if(state.status==='loading')return loginScreen('Loading…',false);
    return loginScreen(state.status==='denied'?'That account is not allowed, or the database rules are not published yet.':'Sign in with your own Google account.',true);
  }
  me=state.me;viewing||=me;partnerId=state.partner;users=state.users;msgs=state.messages;
  all=Object.fromEntries(Object.entries(state.papers).map(([id,list])=>[id,list.filter(p=>p.subject==='chemistry').map(toUI)]));
  ready=!!state.papers[me];
  if(state.error)toast("Can't reach some of your data: "+state.error);
  const fresh=msgs.filter(m=>m.from!==me&&m.at>opened&&!known.has(m.id));known=new Set(msgs.map(m=>m.id));
  if($('inbox').open){renderMsgs();markRead()}else if(fresh.length)toast(`New message from ${nameOf(partnerId)}`,'Open',openInbox);
  refresh();badge();
});
