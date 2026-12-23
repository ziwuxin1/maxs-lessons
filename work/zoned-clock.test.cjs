'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'zoned-clock.js'),'utf8');
const create=()=>new Function(src+'\nreturn ZonedClock;')();
const {format,candidates,offsetMinutes}=create();
const utc=s=>Date.parse(s+'Z');

test('北京冬季上午九点对应洛杉矶前一天五点，夏季为六点',()=>{
  for(const [date,local,offset] of [
    ['2026-12-23','2026-12-22 17:00',-480],
    ['2026-07-15','2026-07-14 18:00',-420],
    ['2026-01-01','2025-12-31 17:00',-480]
  ]){
    const ms=utc(date+'T01:00');
    assert.equal(format(ms,'bj'),date+' 09:00');
    assert.equal(format(ms,'la'),local);
    assert.deepEqual(candidates(date+'T09:00','bj'),[ms]);
    assert.deepEqual(candidates(local,'la'),[ms]);
    assert.equal(offsetMinutes(ms+59999,'bj'),480);
    assert.equal(offsetMinutes(ms+59999,'la'),offset);
  }
});
test('2026 年洛杉矶春季切换跳过整个 02 点，北京时间连续',()=>{
  const change=utc('2026-03-08T10:00');
  assert.equal(format(change-1,'la'),'2026-03-08 01:59');
  assert.equal(format(change,'la'),'2026-03-08 03:00');
  assert.equal(format(change-1,'bj'),'2026-03-08 17:59');
  assert.equal(format(change,'bj'),'2026-03-08 18:00');
  assert.equal(offsetMinutes(change-1,'la'),-480);
  assert.equal(offsetMinutes(change,'la'),-420);
  for(let i=0;i<60;i++)assert.deepEqual(candidates('2026-03-08T02:'+String(i).padStart(2,'0'),'la'),[]);
  assert.deepEqual(candidates('2026-03-08 01:59','la'),[change-60000]);
  assert.deepEqual(candidates('2026-03-08 03:00','la'),[change]);
  assert.deepEqual(candidates('2026-03-08 02:30','bj'),[utc('2026-03-07T18:30')]);
});
test('2026 年洛杉矶秋季 01 点出现两次，按 UTC 时间先后返回',()=>{
  const change=utc('2026-11-01T09:00');
  assert.equal(format(change-1,'la'),'2026-11-01 01:59');
  assert.equal(format(change,'la'),'2026-11-01 01:00');
  assert.equal(offsetMinutes(change-1,'la'),-420);
  assert.equal(offsetMinutes(change,'la'),-480);
  for(let i=0;i<60;i++){
    const time='2026-11-01 01:'+String(i).padStart(2,'0');
    const possible=candidates(time,'la');
    assert.deepEqual(possible,[change-3600000+i*60000,change+i*60000]);
    assert.ok(possible.every(ms=>format(ms,'la')===time));
  }
  assert.deepEqual(candidates('2026-11-01T01:30','la').map(ms=>format(ms,'bj')),['2026-11-01 16:30','2026-11-01 17:30']);
  assert.deepEqual(candidates('2026-11-01 00:59','la'),[utc('2026-11-01T07:59')]);
  assert.deepEqual(candidates('2026-11-01 02:00','la'),[utc('2026-11-01T10:00')]);
});
test('午夜、跨年、闰日及时间戳 0 均可往返',()=>{
  assert.equal(format(0,'bj'),'1970-01-01 08:00');
  assert.equal(format(0,'la'),'1969-12-31 16:00');
  for(const z of ['bj','la']){
    for(const time of ['2024-02-29 00:00','2025-12-31 23:59','2026-01-01 00:00']){
      const result=candidates(time,z);
      assert.equal(result.length,1);
      assert.equal(format(result[0],z),time);
    }
    assert.deepEqual(candidates(format(0,z),z),[0]);
  }
});
test('拒绝非法日期、格式、时间戳和未知时区',()=>{
  for(const val of ['',null,undefined,123,[],{},'0000-01-01 00:00','2026-02-29 12:00','2026-04-31 10:00',
    '2026-00-01 09:00','2026-13-01 01:23','2026-10-00 12:00','2026-12-31 24:00','2026-01-02 00:60',
    '2026-1-02 02:00','2026-01-02 9:00','2026-01-02T09:00Z','2026-01-02T09:00:00','2026/01/02 09:00']){
    assert.deepEqual(candidates(val,'la'),[]);
  }
  for(const ms of [NaN,Infinity,-Infinity,1e19,null,undefined,'123',new Date(0)]){
    assert.equal(format(ms,'bj'),'');
    assert.ok(Number.isNaN(offsetMinutes(ms,'bj')));
  }
  assert.equal(format(0,'other'),'');
  assert.deepEqual(candidates('2026-01-02 09:00','other'),[]);
});
test('运行环境默认时区变化不影响换算，大量日期后结果仍一致',()=>{
  const original=process.env.TZ;
  try{
    for(const tz of ['UTC','Asia/Tokyo','America/New_York']){
      process.env.TZ=tz;
      const c=create(),ms=utc('2026-12-23T01:00');
      assert.equal(c.format(ms,'la'),'2026-12-22 17:00');
      for(let i=1;i<=1200;i++)c.format(ms+i*3600000,'la');
      assert.deepEqual(c.candidates('2026-12-22T17:00','la'),[ms]);
      assert.equal(c.format(ms,'bj'),'2026-12-23 09:00');
      assert.deepEqual(c.candidates('2026-11-01 01:30','la'),[utc('2026-11-01T08:30'),utc('2026-11-01T09:30')]);
    }
  }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original}
});
