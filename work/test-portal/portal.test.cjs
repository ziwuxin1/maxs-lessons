// Offline DOM integration test. Does not contact the real portal.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { JSDOM } = require('jsdom')
process.env.TZ = 'America/Los_Angeles'
const dom = new JSDOM('<body><main id="fixture"></main></body>', {pretendToBeVisual:true,url:'https://example.invalid/#/lesson'})
const w = dom.window
for (const n of ['window','document','Event','HTMLElement','Element','SVGElement','Node','MouseEvent','KeyboardEvent','HTMLInputElement','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']) global[n] = typeof w[n] === 'function' && ['requestAnimationFrame','cancelAnimationFrame','getComputedStyle'].includes(n)? w[n].bind(w) : w[n]
w.ResizeObserver = global.ResizeObserver = class{observe(){} disconnect(){} unobserve(){}}
global.FocusEvent = w.FocusEvent
global.CompositionEvent = w.CompositionEvent
global.HTMLTextAreaElement = w.HTMLTextAreaElement
w.HTMLElement.prototype.scrollIntoView = function(){}
const {createApp, reactive} = require('vue')
const ElementPlus = require('element-plus')
const src=['project','portal'].map(name=>fs.readFileSync(require.resolve('../'+name+'.js'),'utf8')).join('\n')
const getPortal = new Function('"use strict";'+src+'\nreturn Portal')
let portal
test.beforeEach(()=>{portal=getPortal()})
const fixture=document.querySelector('#fixture')
const clock = Date.parse('2026-12-14T12:00:00+08:00')
const input={name:'测试甲',start:clock,course:'项目一',teacher:'测试教师',progress:'30%',minutes:60,last:'完成',content:'反馈\n画面',homework:'按反馈调整',note:'课后',next:'继续制作'}
const students=['测试甲 · DEMO-10 · 辅导班','测试甲二 · DEMO-20 · 辅导班','测试乙 · DEMO-22 · 辅导班']
function mount({duplicate=false,locked=false,success=true,wrongDate=false,segmented=false,disableType=false}={}){
 const state=reactive({time:new Date('2026-12-15T03:00:00Z'),student:'',type:'',course:'',progress:'',duration:'',studentReady:false,submits:0,summary:false,notes:{},students:[...students,...(duplicate?['测试甲 · DEMO-11 · 留学班']:[])],locked,wrongDate})
 const app = createApp({
   setup(){
     const bj=date=>new Date(date.getTime()+8*3600000).toISOString().slice(0,16).replaceAll('-','/').replace('T',' ')
     function pick(){ setTimeout(()=>{state.course='项目二';state.progress='20%'; state.studentReady=true},260) }
     function submit(){state.submits++;setTimeout(()=>{state.summary=success},190)}
     return {s:state,bj,pick,submit}
   },
   template:`
     <div class="topbar"><div class="who">测试教师 <span class="el-tag">老师</span></div></div>
     <div class="summary-wrap" v-if="s.summary">
      <div class="summary-side"><div role="alert">上课记录已保存到飞书</div></div>
      <div class="lesson-card">
       <div class="lc-name">{{s.student.split(' · ')[0]}}</div>
       <div class="lc-time">{{bj(s.time)}} · {{s.duration}}</div>
       <div class="lc-meta"><b>测试教师</b><b>{{s.course}}</b></div>
       <div class="lc-progress"><div class="el-progress__text"><span>{{s.progress}}</span></div></div>
       <div class="lc-section"><div class="lc-label">本节课内容</div><div class="lc-text">{{s.notes.content}}</div></div>
       <div class="lc-section"><div class="lc-label">本次作业</div><div class="lc-text">{{s.notes.homework}}</div></div>
      </div>
     </div>
     <el-form v-else>
      <el-form-item label="上课时间"><el-date-picker type="datetime" format="YYYY/MM/DD HH:mm" v-model="s.time"></el-date-picker>
      <div class="lf-hint">按你电脑的时区填写；对应北京时间 {{ s.wrongDate ? '2001/01/02 11:00' : bj(s.time) }}</div></el-form-item>
      <el-form-item label="上课老师"><el-select disabled model-value="测试教师"><el-option value="测试教师"/></el-select></el-form-item>
      <el-form-item label="上课学生"><el-select v-model="s.student" filterable placeholder="输入姓名 / 学号 / 拼音首字母搜索" @change="pick">
      <el-option v-for="name in s.students" :value="name" :label="name" :key="name"/></el-select>
      <div class="lf-hint" v-if="s.studentReady">上次：2026/07/09</div>
      <div class="proj-board" v-if="s.studentReady"><span class="pchip" :class="s.locked?'proj-taken':'proj-free'">项目一：{{s.locked?'其他老师 40%':'空'}}</span></div></el-form-item>
      <el-form-item label="课程名称"><el-select v-model="s.course" filterable>
       <el-option value="项目一" label="项目一" :disabled="s.locked&&s.studentReady"><span>项目一</span><small v-if="s.locked&&s.studentReady">其他老师 在上</small></el-option><el-option value="项目二"/>
      </el-select></el-form-item>
      <el-form-item label="上课时长"><el-select allow-create filterable v-model="s.duration">
       <el-option value="30分钟"/><el-option value="45分钟"/><el-option value="1小时"/><el-option value="1.5小时"/><el-option value="2小时"/>
      </el-select></el-form-item>
      <el-form-item label="作品集进度（很重要，一定要填）"><el-select v-model="s.progress">
       <el-option value="10%" label="10%（立项，刚开始阶段）"/><el-option value="20%"/><el-option value="30%"/><el-option value="100%" label="100%（结项）"/><el-option value="N/A" label="N/A（基础课）"/>
      </el-select></el-form-item>
      <el-form-item label="项目类型" v-if="['10%','100%'].includes(s.progress)"><el-radio-group v-model="s.type" :disabled="${disableType}">
      <el-radio-button v-if="${segmented}" value="电子游戏">电子游戏</el-radio-button><el-radio v-else value="电子游戏">电子游戏</el-radio><el-radio value="桌面游戏">桌面游戏</el-radio><el-radio value="N/A">N/A（非游戏设计项目）</el-radio></el-radio-group>
      <small>立项和结项时都要选；电子游戏和桌面游戏的课酬不同。</small></el-form-item>
      <el-form-item v-for="(label,key) in {last:'上节课作业完成情况',content:'上课内容',homework:'作业布置',next:'下节课安排',note:'备注'}" :key="key" :label="label"><el-input type="textarea" v-model="s.notes[key]"/></el-form-item>
      <el-button @click="submit">提交上课记录</el-button>
     </el-form>
   `
 })
 app.use(ElementPlus)
 app.mount(fixture)
 return {s:state,unmount:()=>app.unmount()}
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
test('Vue + Element Plus: empty → auto-fill → confirmed summary',async()=>{
 const {s,unmount}=mount()
 try{
   await wait(110)
   assert.ok(portal.ready())
   assert.equal(portal.teacher(),'测试教师')
   assert.equal(portal.read().name,'')
   const result=await portal.fill(input)
   assert.equal(result.student,students[0])
   assert.equal(result.course,input.course)
   assert.equal(result.progress,'30%')
   assert.equal(s.submits,0)
   assert.equal(s.time.getTime(),clock)
   assert.equal(s.notes.content,input.content)
   const ok=await portal.submit(result)
   assert.ok(ok.message)
   assert.equal(s.submits,1)
   assert.equal(portal.summary().homework,input.homework)
   assert.equal(portal.summary().start,clock)
   await assert.rejects(portal.submit(result))
   assert.equal(s.submits,1)
 }finally{unmount()}
})
test('同名学生、已占用项目和教师不符不提交',async()=>{
 for(const [config,d,re] of [[{duplicate:true},input,/同名/],[{locked:true},input,/锁定|禁用|不可选|占用/],[{}, {...input,teacher:'别的老师'},/老师|教师/]]){
  const {s,unmount}=mount(config)
  try{ await wait(50); await assert.rejects(portal.fill(d),re); assert.equal(s.submits,0) }finally{unmount()}
 }
})
test('同名按完整选项匹配、10%立项类型、预约时长、复核拦截',async()=>{
 const {s,unmount}=mount({duplicate:true})
 try{
  await wait(60)
  const d={...input,student:'测试甲 · DEMO-11 · 留学班',progress:'10%',type:'电子游戏',minutes:90}
  const result=await portal.fill(d)
  assert.equal(result.type,'电子游戏')
  assert.equal(result.minutes,90)
  assert.equal(s.student,d.student)
  s.notes.homework='手动改过'
  await wait(60)
  await assert.rejects(portal.submit(result),/不符|不一致|核对|变动|改变|变化/)
  assert.equal(s.submits,0)
 }finally{unmount()}
})
test('错误时区和取消均拒绝提交',async()=>{
 const {s,unmount}=mount({wrongDate:true})
 try{
  await wait(60)
  await assert.rejects(portal.fill(input,document,AbortSignal.abort()))
  await assert.rejects(portal.fill(input),/北京时间/)
  assert.equal(s.submits,0)
 }finally{unmount()}
})
test('展开行作业、分数、类型和北京时间',()=>{
 const page=new JSDOM(`<div class="topbar"><span class="who">测试教师<span class="el-tag">老师</span></span></div>
 <table class="el-table__body"><tbody><tr class="el-table__row"><td></td><td>2026/12/14 12:00</td><td>测试甲</td><td><div>项目一 <span class="ptype">电子游戏</span></div></td><td>30%</td><td>2小时30分钟</td><td>反馈</td><td>修改</td></tr>
 <tr><td class="el-table__expanded-cell"><p>上课内容：反馈详情</p><p>作业布置：优化</p></td></tr>
 <tr class="el-table__row"><td></td><td>2026/12/15 12:00</td><td>测试乙</td><td>项目二</td><td>20%</td><td>半小时</td><td>辅导</td><td></td></tr></tbody></table>`).window.document
 const rows=portal.rows(page)
 assert.equal(rows.length,2)
 assert.equal(rows[0].start,clock)
 assert.equal(rows[0].minutes,150)
 assert.equal(rows[0].content,'反馈详情')
 assert.equal(rows[0].course,'项目一')
 assert.equal(rows[0].type,'电子游戏')
 assert.equal(rows[0].homework,'优化')
 assert.equal(rows[1].minutes,30)
 assert.equal(rows[1].homework,'')
})
test('历史时长、未填记录、同名同时间和无单位内容',()=>{
 const cases={'半小时':30,'1个半小时':90,'2个半小时':150,'一个半小时。':90,'2个小时37分钟':157,'1小时47分':107,'11:52':null,'10:55':null,'—':null}
 const body=Object.keys(cases).map(v=>'<tr class="el-table__row"><td></td><td>2026/12/14 12:00</td><td>测试甲</td><td>（未填课程）</td><td>—</td><td>'+v+'</td><td>反馈</td></tr>').join('')
 const page=new JSDOM('<table class="el-table__body">'+body+'</table>').window.document
 const rows=portal.rows(page)
 assert.equal(rows.length,Object.keys(cases).length)
 for(const r of rows){assert.equal(r.minutes,cases[r.durationRaw]);assert.equal(r.course,'（未填课程）');assert.equal(r.progress,'—')}
})
test('自定义时长、立项及异常回执只点一次',async()=>{
 const {s,unmount}=mount({success:false})
 try{
  await wait(60)
  const d={...input,start:Date.parse('2026-06-10T12:30:00+08:00'),minutes:150,type:'N/A',progress:'10%'}
  const result=await portal.fill(d)
  assert.equal(result.minutes,150)
  assert.equal(result.type,'N/A')
  assert.equal(result.start,d.start)
  const attempt=portal.submit(result)
  s.course='项目二'
  s.summary=true
  await assert.rejects(attempt,e=>e.verifyHistory===true&&/课程名称.*不一致/.test(e.message))
  await assert.rejects(portal.submit(result),/重复/)
  assert.equal(s.submits,1)
 }finally{unmount()}
})
for(const progress of ['10%','100%']){
 test(progress+' 草稿自动选中电子游戏，复核时漏选会停止',async()=>{
  const {s,unmount}=mount({segmented:true})
  try{
   await wait(60)
   const result=await portal.fill({...input,progress,status:'draft',type:''})
   assert.equal(result.type,'电子游戏')
   assert.equal(s.type,'电子游戏')
   assert.equal(s.submits,0)
   const item=[...document.querySelectorAll('.el-form-item')].find(e=>e.textContent.includes('电子游戏'))
   item.hidden=true
   await assert.rejects(portal.submit(result),/项目类型/)
   assert.equal(s.submits,0)
  }finally{unmount()}
 })
}
test('不会绕过项目类型禁用状态',async()=>{
 const {s,unmount}=mount({segmented:true,disableType:true})
 try{
   await wait(60)
   await assert.rejects(portal.fill({...input,progress:'10%',type:'电子游戏'}),/已锁定项目类型/)
   assert.equal(s.type,'')
   assert.equal(s.submits,0)
 }finally{unmount()}
})
test('同名时带回可选的完整档案，不替老师选择',async()=>{
 const {s,unmount}=mount({duplicate:true})
 try{
   await wait(60)
   await assert.rejects(portal.fill(input),err=>{assert.deepEqual(err.students,[students[0],'测试甲 · DEMO-11 · 留学班']);return true})
   assert.equal(s.student,'')
   assert.equal(s.submits,0)
 }finally{unmount()}
})
test('课名包含项目类型时分别读取，临时遮罩消失后等到真实回执',async()=>{
 const {s,unmount}=mount({success:false,segmented:true})
 const overlay=document.createElement('div')
 try{
   await wait(60)
   const d=await portal.fill({...input,status:'draft',progress:'10%',type:'电子游戏'})
   const attempt=portal.submit(d)
   overlay.className='el-overlay';document.body.appendChild(overlay)
   await wait(300)
   overlay.remove();s.summary=true;await Promise.resolve()
   document.querySelector('.lc-meta b:last-child').textContent='项目一（电子游戏）'
   const receipt=await attempt
   assert.equal(receipt.record.course,'项目一')
   assert.equal(receipt.record.type,'电子游戏')
   assert.equal(s.submits,1)
 }finally{overlay.remove();unmount()}
})
test('确实出现原站确认框时暂停，不操作按钮',async()=>{
 const {s,unmount}=mount({success:false})
 const modal=document.createElement('div')
 try{
   await wait(60)
   const d=await portal.fill(input)
   const attempt=portal.submit(d)
   modal.innerHTML='<div role="alertdialog"><div class="el-message-box__message">核对课程</div><button>确定</button></div>'
   let clicks=0;modal.querySelector('button').onclick=()=>clicks++
   document.body.appendChild(modal)
   await assert.rejects(attempt,e=>!e.verifyHistory&&/核对课程/.test(e.message))
   assert.equal(clicks,0);assert.equal(s.submits,1)
 }finally{modal.remove();unmount()}
})
test.after(()=>dom.window.close())
