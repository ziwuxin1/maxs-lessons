const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bj=t=>Number.isFinite(t)?new Date(t+28800000).toISOString().slice(0,16).replace('T',' '):'';
const fromBJ=s=>Date.parse(String(s).replace(' ','T')+'+08:00');
let displayZone='bj';
const zoneName=z=>z==='la'?'洛杉矶时间':z==='bj'?'北京时间':ZonedClock.label(z);
const displayTime=t=>displayZone==='bj'?bj(t):ZonedClock.format(t,displayZone);
const monthOf=t=>displayTime(t).slice(0,7), day=86400000;
function shift(m,n){const [y,i]=m.split('-').map(Number);return new Date(Date.UTC(y,i-1+n,1)).toISOString().slice(0,7)}
const elapsed=n=>!Number.isFinite(n)?'待核对':(n>=60?Math.floor(n/60)+' 小时':'')+(n%60||!n?' '+(n%60)+' 分':'');
const fmt=n=>Math.round(n*10)/10, action=(k,label,v='',c='',attr='')=>`<button type="button" data-do="${esc(k)}" data-v="${esc(v)}" class="${c}" ${attr}>${label}</button>`;
const ico=(i,size=17)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 18h4',google:'M5 4h14q2 0 2 2v13l-2 2H5q-2 0-2-2V6q0-2 2-2ZM8 2v4M16 2v4M3 9h18M8 13q4-1 2 2 2 3-2 2M14 14l2-1v4',imports:'M5 3h10l4 4v14H5zM12 9v8m-3-3 3 3 3-3',agendaList:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',board:'M4 19V9m8 10V4m8 15v-6',calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',draft:'M13 4H4v16h16v-9M10 14l1-4 8-8 3 3-8 8z',settings:'M3 7h5m4 0h9M3 17h9m4 0h5M8 5v4h4V5zM12 15v4h4v-4z',close:'M6 6l12 12M6 18L18 6',sync:'M21 4v6h-6M3 20v-6h6M5 8a8 8 0 0 1 15 1M19 16a8 8 0 0 1-15-1',download:'M4 15v5h16v-5m-8 0V3m-5 7 5 5 5-5',moon:'M20 14A9 9 0 1 1 10 3a8 8 0 0 0 10 11z',sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',add:'M12 4v16M4 12h16',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',copy:'M9 9h11v12H9zM15 5V3H4v12h2',check:'m4 12 5 5L20 6'})[i]}"/></svg>`;
const logo=`<span class="logo"><svg viewBox="0 0 34 34" width="34" height="34"><rect width="34" height="34" rx="10" fill="var(--accent)"/><path d="M8 23V12l5-2v15zm7 2V8l5-2v17zm7-3v-9l5-2v9z" fill="var(--ink)"/></svg></span>`;
const option=(v,t,c)=>`<option value="${esc(v)}" ${v===c?'selected':''}>${esc(t)}</option>`;
const optList=(list,c)=>list.map(s=>option(s,s,c)).join('');
const baseTheme={mode:'system',dark:84,tint:'#62789f',accent:'#4362df',site:false};
const isDark=()=>theme.mode==='dark'||(theme.mode==='system'&&media.matches);
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
const blend=(a,b,x)=>'#'+rgb(a).map((v,i)=>Math.round(v+(rgb(b)[i]-v)*x).toString(16).padStart(2,'0')).join('');
function luminance(c){return rgb(c).reduce((n,v,i)=>n+[.2126,.7152,.0722][i]*(v<11?v/3294.6:((v/255+.055)/1.055)**2.4),0)}
function applyTheme(){
 const dark=isDark(), b='#000000', w='#ffffff', a=theme.accent;
 const bg=dark?blend(b,theme.tint,(110-theme.dark)/185):'#f4f6fa';
 const panel=dark?blend(bg,w,.045):w, soft=dark?blend(bg,w,.092):'#f2f5fa';
 const text=dark?'#eff4fc':'#17253e', muted=dark?blend(panel,w,.66):'#596982', line=dark?blend(panel,w,.115):'#e2e8f1';
 let accent=a;
 for(let i=0;i<20&&(Math.max(luminance(accent),luminance(panel))+.05)/(Math.min(luminance(accent),luminance(panel))+.05)<4.55;i++)accent=blend(accent,dark?w:b,.09);
 const ink=luminance(accent)>.18?'#050910':w;
 const p={bg,panel,soft,line,text,muted,accent,ink,trans:blend(panel,accent,.11),good:dark?'#6de2bf':'#007357',warn:dark?'#ffbd7e':'#a35107',bad:dark?'#ff9c9c':'#be3443'};
 for(const [k,v] of Object.entries(p))host.style.setProperty('--'+k,v);
 host.style.colorScheme=dark?'dark':'light';
 host.classList.toggle('dark',dark);
 if(!OFFLINE){HostTheme.apply(p,dark&&theme.site);Desk.paintSiteNight()}
 else document.documentElement.style.backgroundColor=bg;
}
function themePanel(){return `<div class="sect"><div class="between"><h3>外观</h3>${action('reset-theme','恢复默认','','link')}</div>
 <div class="modes">${['system','light','dark'].map((m,i)=>action('mode',['跟随系统','浅色','深色'][i],m,theme.mode===m?'sel':'')).join('')}</div>
 <div class="row spread"><label>深色浓度 <b id="darknum">${theme.dark}%</b><input type="range" min="55" max="100" id="dark" value="${theme.dark}"></label>
 <label>深色底色<input type="color" id="tint" value="${theme.tint}"></label><label>强调色<input type="color" id="accent" value="${theme.accent}"></label></div>
 <div class="row swatches">${['#4165e5','#9964e8','#16836d','#d96730','#b84e83'].map(c=>action('swatch','',c,'swatch',`style="background:${c}" aria-label="强调色 ${c}"`)).join('')}</div>
 ${OFFLINE?'':`<label class="inline"><input type="checkbox" id="site" ${theme.site?'checked':''}>深色同步应用到原教务页面</label><p class="hint">正在使用 Dark Reader 时建议关闭此项。若出现重复调色，可在 Dark Reader 中仅对本站停用，并改用此开关。</p>`}
 </div>`}
function themeInput(e){
 const k=e.target.id;
 if(!['dark','tint','accent','site'].includes(k))return;
 theme[k]=k==='site'?e.target.checked:k==='dark'?+e.target.value:e.target.value;
 if(['dark','tint'].includes(k)&&!isDark()){theme.mode='dark';$$('.modes button').forEach(b=>b.classList.toggle('sel',b.dataset.v==='dark'))}
 $('#darknum').textContent=theme.dark+'%';applyTheme();saveTheme();
}
function downloadText(text,name,type='text/plain'){
 const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'})); const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
const lessonCourse=r=>OFFLINE?r.course:Enrollment.courseLabel(r);
const studentLabel=r=>OFFLINE?r.name:Enrollment.canonical(r.name);
function csv(records){
 const cell=s=>{let x=String(s??''); if(/^\s*[+=@-]/.test(x))x="'"+x;return '"'+x.replaceAll('"','""')+'"'};
 const rows=[['学生','北京时间','课程','时长（分钟）','进度','原始时长','上课内容','作业',...(OFFLINE?[]:['方向','结课状态','报名班型'])],...records.map(r=>[studentLabel(r),bj(r.start),lessonCourse(r),r.minutes,r.progress,r.durationRaw,r.content,r.homework,...(OFFLINE?[]:[Enrollment.direction(r.name),Enrollment.closed(r)?'已结课':'',Enrollment.group(r.name)])])];
 downloadText('\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'上课记录-'+bj(Date.now()).slice(0,10)+'.csv','text/csv')
}
let toastTimer;
function toast(s,err=false){let x=$('#toast');x.textContent=s;x.className=err?'error':'';x.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>x.hidden=true,err?10500:5000)}
function fail(s){throw new Error(s)}
function titlebar(tab,subtitle=''){
 const current=!OFFLINE&&isAgenda(tab)?'calendar':tab;
 const tabs=OFFLINE?{board:'学生看板',settings:'外观'}:{board:'学生看板',calendar:'我的课表',draft:'草稿箱',settings:'设置'};
 return `<header><div class="brand">${logo}<div>课录<span>教学工作台</span></div></div><nav>${Object.entries(tabs).map(([k,v])=>action('tab',ico(k)+v+(k==='draft'&&subtitle?`<small>${subtitle}</small>`:''),k,k===current?'sel':'')).join('')}</nav><div class="row">${OFFLINE?'':LessonTime.buttons(true)}${action('night',ico(isDark()?'sun':'moon',19),'','icon','title="切换明暗" aria-label="切换明暗"')}${OFFLINE?'':action('shut',ico('close',21),'','icon','title="收起" aria-label="收起"')}</div></header>`
}
function empty(text,extra=''){return `<div class="empty"><strong>${esc(text)}</strong>${extra}</div>`}
function tableCellInfo(d){return `<b>${esc(d.name||'待匹配')}</b><span class="sub">${esc(d.course||'课程未选')} · ${esc(d.progress||'未填进度')}</span>`}
function onThemeAction(k,v){
 if(k==='mode')theme.mode=v;
 else if(k==='night')theme.mode=isDark()?'light':'dark';
 else if(k==='swatch')theme.accent=v;
 else if(k==='reset-theme')theme={...baseTheme};
 else return false;
 applyTheme();saveTheme();
 const n=$('[data-do="night"]');if(n)n.innerHTML=ico(isDark()?'sun':'moon',19);
 const panel=$('#dark')?.closest('.sect');
 if(panel)panel.outerHTML=themePanel();
 return true
}
