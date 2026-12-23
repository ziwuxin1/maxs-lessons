'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<main id="main"></main>',{url:'https://example.invalid/#/my',pretendToBeVisual:true});
const w = dom.window;
for(const key of 'window document Event HTMLElement Element SVGElement Node MouseEvent KeyboardEvent HTMLInputElement MutationObserver FocusEvent CompositionEvent HTMLTextAreaElement HTMLTableElement HTMLTableRowElement'.split(' ')) global[key]=w[key];
for(const key of ['getComputedStyle','requestAnimationFrame','cancelAnimationFrame']) global[key]=w[key].bind(w);
w.ResizeObserver=global.ResizeObserver=class {observe(){}unobserve(){}disconnect(){}};
w.HTMLElement.prototype.scrollIntoView=function(){};
const {createApp,reactive,nextTick}=require('vue');
const ElementPlus=require('element-plus');
const locale=require('element-plus/dist/locale/zh-cn.js');
const load=name=>fs.readFileSync(path.join(__dirname,name+'.js'),'utf8');
const scan = new Function('"use strict";\n'+load('portal')+'\n'+load('history')+'\nreturn HistoryScan')();
const live = new Function('"use strict";\n'+load('portal')+'\n'+load('live-rows')+'\nreturn LiveRows')();
test('真实 Vue 3 + Element Plus 组件，离线模拟中文分页、异步换页、展开详情和作业获取',async()=>{
  const rows=Array.from({length:45},(_,i)=>({
    id:i,name:'测试学生'+(i===20?19:i),time:'2026/12/18 12:00',
    course:'项目二',content:'讲解'+i,homework:'作业'+i
  }));
  const s=reactive({n:1,size:20,rows:rows.slice(0,20)});
  let requests=0;
  const page=n=>{requests++;setTimeout(()=>{s.rows=rows.slice((n-1)*20,n*20);},160);};
  const app=createApp({
    setup(){return {s,page};},
    template:[
      '<div class="topbar"><div class="who">任课教师 <span>老师</span></div></div>',
      '<el-table :data="s.rows" row-key="id">',
      '<el-table-column type="expand"><template #default="{row}"><p>上课内容：{{row.content}}</p><p>作业布置：{{row.homework}}</p></template></el-table-column>',
      '<el-table-column prop="time" label="上课时间"/><el-table-column prop="name" label="学生"/>',
      '<el-table-column prop="course" label="课程"/><el-table-column label="进度"><template #default>30%</template></el-table-column>',
      '<el-table-column label="时长"><template #default>1小时</template></el-table-column>',
      '<el-table-column prop="content" label="上课内容"/></el-table>',
      '<el-pagination :total="45" v-model:current-page="s.n" v-model:page-size="s.size" layout="total, sizes, prev, pager, next" @current-change="page"/>'
    ].join('')
  });
  try {
    app.use(ElementPlus,{locale});app.mount('#main');
    await nextTick();await new Promise(r=>setTimeout(r,100));
    // The workspace keeps the original Element Plus table mounted but hidden.
    const target=document.querySelector('#main');
    target.style.display='none';
    const record=live.read(document).rows[3];
    assert.equal(record.homework,'');
    const [first,second]=await Promise.all([live.withDetails(record),live.withDetails(record)]);
    assert.equal(first.homework,rows[3].homework);
    assert.equal(second.homework,rows[3].homework);
    await nextTick();
    assert.equal(live.read(document).rows[3].homework,'');
    assert.equal((await live.withDetails(record)).homework,rows[3].homework);
    target.style.display='';
    await nextTick();
    const data=await scan.collect(document);
    assert.equal(data.length,45);assert.equal(requests,2);
    for(const [i,r] of data.entries()){
      assert.equal(r.homework,rows[i].homework);
      assert.equal(r.content,rows[i].content);
      assert.equal(r.name,rows[i].name);
      assert.equal(r.teacher,'任课教师');
      assert.equal(r.minutes,60);
      assert.equal(r.start,Date.UTC(2026,11,18,4,0));
    }
  } finally {app.unmount();w.close();}
});
