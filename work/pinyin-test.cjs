// Synthetic name and spelling fixtures for search behavior.
'use strict';
const test = require('node:test'), assert=require('node:assert/strict');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname,file),'utf8');
const p = Function('"use strict";\n'+read('pinyin-data.js')+'\n'+read('pinyin.js')+'\nreturn Pinyin;')();
test('全拼、局部拼音、首字母和混拼',()=>{
  const name='龙星河';
  for (const q of ['l','lo','longx','longxing','longxinghe','lxh','longxh','xinghe','xh','龙xh','lx河','x河','星he','longxingh','lXinH','Long Xing He','lóng xīng hé','long2xing1he2','ＬＯＮＧＸＨ']) {
    assert.equal(p.match(name,q),true,q);
  }
  for (const q of ['lh','lxx','longxingyu','xinghu','方','longxins','hh']) assert.equal(p.match(name,q),false,q);
  assert.equal(p.initials(name),'lxh');
  assert.equal(p.match('龍星河','longxh'),true);
});
test('常见姓氏、完整与不完整音节、无姓氏首字母',()=>{
  for (const [query,initials,surname] of [
    ['longx','lx','龙'],['longxh','lxh','龙'],['fanglin','fl','方'],
    ['xiaqingshan','xqs','夏'],['tangshanyue','tsy','唐'],['zhōu yún zhōu','zyz','周'],
    ['ouyangxiaoming','oyxm','欧阳'],['LiU Hua','lh','刘'],['lxh','lxh',''],['','','']
  ]) assert.deepEqual(p.hints(query),{initials,surname},query);
});
test('多音字、带变音的韵母及混合英文',()=>{
  assert.equal(p.initials('单小苗'),'sxm');
  assert.ok(p.match('单小苗','shanxm'));
  assert.ok(p.match('单小苗','danxm'));
  assert.ok(p.match('吕染','lǚran'));
  assert.ok(p.match('吕染','lvran'));
  assert.ok(p.match('吕染','luran'));
  assert.ok(p.match('何小鱼Orchid','hxyo'));
  assert.ok(p.match('何小鱼Orchid','orchi'));
  assert.ok(p.match('Fang Lin','fl'));
  assert.ok(p.match('周云舟',''));
  assert.equal(p.match(null,'x'),false);
  assert.equal(p.initials(''),'');
});
test('数据规模和许可',()=>{
  const text=read('pinyin-data.js');
  assert.match(text,/Copyright \(c\) 2022-present zh-lx/);
  const data=Function(text+';return PinyinData;')();
  assert.ok(Object.values(data.groups).join('').length>=21000);
  assert.ok(Object.keys(data.family).length>=490);
});
test('看板允许跳字与音节内片段，教务匹配仍要求连续',()=>{
  for (const q of ['lh','龙河','longhe','龙h','ongxi','Lóng河']) {
    const {hits,approximate}=p.searchNames(['龙星河','周云舟'],q);
    assert.deepEqual([...hits],['龙星河'],q);
    assert.equal(approximate,false);
    assert.equal(p.match('龙星河',q),false);
  }
});
test('长拼音近似结果只在无直接匹配时显示，无短首字母猜测',()=>{
  for (const q of ['longxinge','longxinghhe','longxingheX','longxingeh','longxinghu']) {
    const {hits,approximate}=p.searchNames(['龙星河','周云舟'],q);
    assert.equal(approximate,true,q);
    assert.deepEqual([...hits],['龙星河'],q);
  }
  for (const names of [['龙星河','龙星湖'],['龙星湖','龙星河']]){
    const {hits,approximate}=p.searchNames(names,'longxinghu');
    assert.deepEqual([...hits],['龙星湖']);
    assert.equal(approximate,false);
  }
  for(const q of ['lyz','longhz','longxingzx']) assert.equal(p.searchNames(['龙星河'],q).hits.size,0,q);
});
