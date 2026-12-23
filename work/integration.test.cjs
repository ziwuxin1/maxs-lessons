const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const file=f=>fs.readFileSync(path.join(__dirname,'../outputs',f),'utf8'),src=file('Maxs-Lessons.user.js');
const read=f=>fs.readFileSync(path.join(__dirname,f+'.js'),'utf8');
function browser(html){
 return new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){}});w.HTMLElement.prototype.scrollIntoView=()=>{}
 }})
}
test('复制安装源码与交付油猴文件逐字符相同，脚本不包含私有日历令牌或本地测试服务器地址',()=>{
 const dom=browser(file('安装助手.html'));
 try{assert.equal(dom.window.document.querySelector('textarea').value,src);assert.equal(src.startsWith('// ==UserScript=='),true);
 assert.doesNotMatch(src,/private-[a-z0-9]{6,}|127\.0\.0\.1|GM_setValue=\(|locallab/);
 assert.match(src,/\/\/ @match +https:\/\/maxsacademyportal\.com\/\*/);assert.equal(src.match(/\/\/ @connect /g).length,1);
 new Function(src)}finally{dom.window.close()}
});
test('使用合成课堂记录验证离线看板、异常标记、筛选与调色',()=>{
 const history=[
   ['模拟甲','2025-02-11',60,'100%'],['模拟乙','2025-02-10',null,'80%'],
   ['模拟甲','2025-01-21',45,'40%'],['模拟甲','2025-01-21',30,'30%']
 ].map(([name,date,minutes,progress])=>({name,start:Date.parse(date+'T05:00Z'),course:'项目一',minutes,progress}));
 const dom=browser('<body></body>'),w=dom.window;
 try{
 w.eval('const OFFLINE=true, css="", state='+JSON.stringify({history})+';\n'+['zoned-clock','base','board','offline'].map(read).join('\n'));
 const root=w.document.body.querySelector('div').shadowRoot;
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 assert.equal(all('tbody tr').length,2);assert.deepEqual(all('.metrics strong').map(x=>x.textContent),['2','4','2','1']);assert.match($('.metrics').textContent,/15 分/);
 assert.equal(all('.trend button').length,2);assert.equal(all('.tile').length,4);
 $('[data-do="issues"]').click();assert.equal(all('.details tbody tr').length,3);
 $('[data-do="clear"]').click();$('[data-do="month"][data-v="2025-02"]').click();assert.equal(all('.metrics strong')[1].textContent,'2');
 $('[data-do="clear"]').click();$('[data-do="person"][data-v="模拟甲"]').click();assert.equal(all('tbody tr').length,3);
 $('[data-do="tab"][data-v="settings"]').click();$('[data-do="mode"][data-v="dark"]').click();const slider=$('#dark');slider.value='99';slider.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal($('#darknum').textContent,'99%');
 }finally{dom.window.close()}
});
test('提交保护覆盖重复课、取消、未下课、待核对、老师不符、已提交及未选类型',()=>{
 const a=read('project')+'\n'+read('base')+'\n'+read('board')+'\n'+read('core').split('const media=')[0];
 const {d,state,blocker}=new Function(a+`\nowner='模拟';return {state,blocker,d:blankDraft({name:'测试',start:Date.parse('2025-03-03T03:00:00Z'),course:'项目二',progress:'70%'})}`)();
 assert.equal(blocker(d),'');assert.match(blocker({...d,teacher:'另一位'}),/不匹配/);
 assert.match(blocker({...d,progress:'10%'}),/类型/);assert.match(blocker(d,d.start),/下课/);
 assert.ok(blocker({...d,status:'done'}));assert.ok(blocker({...d,status:'unknown'}));
 state.events.push({key:'old',cancelled:true});assert.match(blocker({...d,eventKey:'old'}),/取消/);
 state.drafts.push({...d,id:'other',status:'submitting'});assert.match(blocker(d),/多份/);state.drafts.pop();
 state.history.push({...d,start:d.start+30000});assert.match(blocker(d),/已有/);
});
test('用户确认后仅处理快照中未被更改的草稿，回执不明停止后续队列',async()=>{
 const a=read('project')+'\n'+read('base')+'\n'+read('board')+'\n'+read('core').split('const media=')[0]+'\n'+read('tasks');
 const mock=`
 const GM_getValue=()=>stored,GM_setValue=(k,v)=>{stored=v};
 let stored='',posted=0;owner='测试老师';popup='review';
 let fake={name:'同学甲',start:Date.parse('2025-05-06T01:00:00Z'),course:'项目一',progress:'30%'};
 state.drafts.push(blankDraft(fake),blankDraft({...fake,name:'同学乙'}));const queue=structuredClone(state.drafts);if(change)state.drafts[0].updated++;
 const Portal={teacher:()=>owner,fill:async q=>q,submit:async (q,doc,signal,beforeClick)=>{beforeClick();posted++;if(unknown)fail('无回执');return {record:q}}};
 save();task=new AbortController();runTask=async (label,f)=>{try{await f()}catch{}};frame=async()=>({});stage=noteTask=()=>{};readAll=async()=>{};
 return processBatch(queue).then(()=>({posted,status:state.drafts.map(x=>x.status),history:state.history.length}))`;
 const run=new Function('change','unknown',a+mock);
 assert.deepEqual(await run(false,false),{posted:2,status:['done','done'],history:2});
 assert.deepEqual(await run(true,false),{posted:1,status:['draft','done'],history:1});
 assert.deepEqual(await run(false,true),{posted:1,status:['unknown','draft'],history:0});
});

