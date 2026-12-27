'use strict';
// No browser, file picker, OS clipboard, network or local directories.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname,'card.js'),'utf8');
const sample = {name:'测试同学',student:'测试同学 · 学号 · 辅导班',teacher:'任课教师',start:Date.UTC(2026,11,17,4),
  minutes:60,course:'项目二',progress:'90%',type:'电子游戏',last:'不显示上次作业',note:'不显示备注',
  content:'一对一作业与项目反馈',homework:'根据本次反馈修改并完善项目',next:'不显示预约'};
const png = new Blob(['png'],{type:'image/png'});
const problem = name => Object.assign(new Error(name),{name});
function fakeDirectory() {
  const files = new Map(), events = [];
  const dir = {
    name:'模拟打卡目录', state:'granted',files,events,
    queryPermission:async()=>dir.state,
    requestPermission:async()=>{events.push('requestPermission');return dir.state;},
    getFileHandle:async(name,opts={})=>{
      events.push(['getFileHandle', name, opts.create === true]);
      if(!files.has(name)) {
        if(!opts.create) throw problem('NotFoundError');
        files.set(name,new Blob([]));
      }
      let written;
      return {
        getFile:async()=>files.get(name),
        createWritable:async opts=>{
          assert.equal(opts.mode,'exclusive');
          return {
            write:async b=>{if(dir.broken) throw problem('QuotaExceededError');written=b;},
            abort:async()=>events.push('abort'),
            close:async()=>{files.set(name,written);}
          };
        }
      };
    }
  };
  return dir;
}
function create(memory = new Map(),dir = fakeDirectory()) {
  const text=[], downloads=[], canvases=[], clips=[], drawings=[],images=[],rects=[];
  const ctx = {
    measureText:s=>({width:Array.from(s).length*17}),
    fillText(s,x,y,max){text.push({s,x,y,max,color:this.fillStyle})},
    drawImage:(...a)=>drawings.push(a),
    fillRect(x,y,w,h){rects.push({x,y,w,h,color:this.fillStyle})},
    scale(){},translate(){},transform(){},beginPath(){},roundRect(){},clip(){},fill(){},save(){},restore(){}
  };
  const document = {
    baseURI:'https://example.test/',
    querySelectorAll:()=>images,
    body:{appendChild(){}},
    createElement(type){
      if(type==='canvas'){
        const c={getContext:()=>ctx,toBlob:cb=>cb(png)};
        canvases.push(c);return c;
      }
      if(type==='a') return {click(){downloads.push(this.download);},remove(){}};
      throw Error('unsupported element');
    }
  };
  const indexedDB={
    open:()=>{
      const db={
        transaction:()=>{
          const tx={objectStore:()=>({
            put:(v,k)=>{memory.set(k,v);return {result:k};},
            get:k=>({result:memory.get(k)}),
            delete:k=>({result:memory.delete(k)})
          })};
          queueMicrotask(()=>tx.oncomplete());
          return tx;
        },
        close(){}
      };
      const req={result:db};queueMicrotask(()=>req.onsuccess());return req;
    }
  };
  const window={showDirectoryPicker:async opts=>{assert.equal(opts.mode,'readwrite');return dir;},indexedDB};
  const env={window,document,indexedDB,URL,location:{origin:'https://example.test'},setTimeout:fn=>fn(),
    navigator:{clipboard:{write:async items=>{clips.push(items[0]['image/png']);}}},
    ClipboardItem:class {constructor(data){Object.assign(this,data);}}
  };
  const card=vm.runInNewContext("'use strict';\n"+src+'\nCard;',env);
  return {card,text,downloads,canvases,clips,drawings,images,dir,env,rects};
}
function luminance(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b;
}
test('课堂反馈的页头、信息栏、正文和页脚始终为亮色，文字在各自底色上清晰可读',async()=>{
  for(const dark of [false,true]){
    const {env,card,text,rects}=create();
    env.matchMedia=env.window.matchMedia=()=>({matches:dark});
    env.isDark=()=>dark;
    await card.render(sample);
    for(const s of [sample.name,'授课老师',sample.teacher,'课程',sample.course,'作品集进度','90%',
      '本次上课内容',sample.content,'本次作业',sample.homework,'和做游戏的人学游戏']){
      const label=text.find(t=>t.s===s);
      assert.ok(label,s);
      const {x,y}=label;
      const bg=rects.findLast(r=>r.x<=x&&x<r.x+r.w&&r.y<=y&&y<r.y+r.h);
      assert.ok(luminance(bg.color)>0.8,s+' 背景应为浅色');
      assert.ok((luminance(bg.color)+0.05)/(luminance(label.color)+0.05)>=4.5,s+' 对比度不足');
    }
  }
});
test('北京时间、日期换日、进度、标准尺寸、未披露私密字段',async()=>{
  const {card,text,canvases}=create();
  assert.equal(await card.render(sample),png);
  assert.equal(canvases[0].width,1050);
  assert.equal(canvases[0].height,1224);
  const all=text.map(t=>t.s).join(' ');
  assert.match(all,/2026\/12\/17 12:00 · 1小时/);
  assert.match(all,/90%/);
  assert.doesNotMatch(all,/不显示|学号|辅导班/);
  assert.equal(card.filename({...sample,start:Date.UTC(2026,11,31,16)}),'2027-01-01_0000_测试同学_项目二_课堂反馈.png');
  assert.doesNotMatch(card.filename({...sample,name:'x/..\\:*?<>|"y'}),/[\\/:*?"<>|]/);
  assert.throws(()=>card.filename({...sample,start:NaN}),/上课时间/);
});
test('换行和英文混排保留全部文本，长内容增加高度，限制异常尺寸',async()=>{
  const {card,text,canvases}=create();
  const content='中英文 Mixed words。'.repeat(16)+'\n'+'長'.repeat(51)+'ABC'.repeat(20);
  await card.render({...sample,content,progress:'N/A',minutes:90});
  assert.ok(canvases[0].height>1224);
  const all=text.map(t=>t.s).join('');
  assert.ok(all.replace(/\s/g,'').includes(content.replace(/\s/g,'')));
  assert.match(all,/1小时30分钟/);
  assert.match(all,/N\/A/);
  await assert.rejects(card.render({...sample,homework:'a'.repeat(12300)}),/文字太长/);
});
test('仅取同源品牌标识，缺失则用文字标识',async()=>{
  const {card,images,drawings,text}=create();
  images.push({complete:true,naturalWidth:85,naturalHeight:12,alt:'MAXs',src:'https://other.test/logo.svg'});
  await card.render(sample);
  assert.equal(drawings.length,0);
  assert.ok(text.some(t=>t.s==='MAXs'));
  images.push({...images[0],src:'/static/logo-white.svg'});
  await card.render(sample);
  assert.equal(drawings.length,2);
  assert.equal(drawings[0][0],images[1]);
});
test('剪贴板在点击调用栈内立即执行，未设置目录时只请求浏览器下载',async()=>{
  const {card,clips,downloads,dir}=create();
  const source=Promise.resolve(png);
  const copying=card.copy(source);
  assert.equal(clips[0],source);
  await copying;
  assert.equal(await card.folder(),'');
  assert.match(await card.save(source,'demo.png'),/下载/);
  assert.deepEqual(downloads,['demo.png']);
  assert.equal(dir.files.size,0);
});
test('记住目录、重名自增、并行请求不覆盖、忘记后不触及文件',async()=>{
  const memory=new Map();
  const {card,dir}=create(memory);
  assert.equal(await card.choose(),dir.name);
  const later=create(memory).card;
  assert.equal(await later.folder(),dir.name);
  dir.files.set('demo.png',new Blob(['initial']));
  await Promise.all([later.save(png,'demo.png'),later.save(png,'demo.png')]);
  assert.deepEqual([...dir.files.keys()],['demo.png','demo (2).png','demo (3).png']);
  assert.equal(await dir.files.get('demo.png').text(),'initial');
  await later.forget();
  assert.equal(await card.folder(),'');
  assert.equal(dir.files.size,3);
});
test('取消选择保持原设置，权限失效不另存，空间不足中断写入',async()=>{
  const {card,dir,downloads,env}=create();
  await card.choose();
  env.window.showDirectoryPicker=async()=>{throw problem('AbortError');};
  await assert.rejects(card.choose(),/原设置/);
  assert.equal(await card.folder(),dir.name);
  dir.state='denied';
  await assert.rejects(card.save(png,'test.png'),/权限已失效/);
  assert.equal(dir.files.size,0);
  assert.deepEqual(downloads,[]);
  dir.state='granted';dir.broken=true;
  await assert.rejects(card.save(png,'test.png'),/剩余空间/);
  assert.ok(dir.events.includes('abort'));
});
