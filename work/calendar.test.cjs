'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(__dirname+'/calendar.js','utf8');
const load = request => Function('GM_xmlhttpRequest', "'use strict';\n"+source+'\nreturn Calendar;')(request);
const Calendar = load();
const utc = Date.parse;
const feed = (...events) => ['BEGIN:VCALENDAR','VERSION:2.0','X-WR-TIMEZONE:Asia/Shanghai',
  ...events.map(e=>['BEGIN:VEVENT', e.trim(), 'END:VEVENT'].join('\r\n')),'END:VCALENDAR'].join('\r\n');
const options = { from:utc('2026-01-01Z'),to:utc('2027-01-01Z'),aliases:{'Lin Fang':'方林'} };
const read = (...events) => Calendar.parse(feed(...events),options);
const text = '一对一1小时反馈作业项目预约时间表格 w/ ';
const one = (start, name='Lin Fang', id='sample')=>'UID:'+id+'@example.test\nSUMMARY:'+text+name+'\nDTSTART:'+start+'\nDURATION:PT1H';
const url = 'https://calendar.google.com/calendar/ical/example%40example.test/private-test-key/basic.ics';

test('Google 标题、拼音映射、中国姓名顺序',()=>{
  assert.equal(Calendar.student(text+'云舟 周'), '周云舟');
  assert.equal(Calendar.student(text+'夏青山'), '夏青山');
  assert.equal(Calendar.student(text+' LIN  Fang ', options.aliases), '方林');
  assert.equal(Calendar.student('一对一：唐山月'), '唐山月');
  assert.equal(Calendar.student('一对一作业反馈'), '');
});
test('折行、转义、提醒、最小数据、改期去重',()=>{
  const raw = feed('UID:a@test\nSUMMARY:一对一\\, 课\\; 表格 w/ 云舟\r\n  周\nDTSTART:20261214T040000Z\nDTEND:20261214T050000Z\nDESCRIPTION:extra\nBEGIN:VALARM\nSUMMARY:alarm\nEND:VALARM');
  const [a] = Calendar.parse(raw,options);
  const [b] = Calendar.parse(raw.replaceAll('20261214','20261215'),options);
  assert.equal(a.start,utc('2026-12-14T04:00:00Z'));
  assert.equal(a.title,'一对一, 课; 表格 w/ 云舟 周');
  assert.equal(a.key,b.key);
  assert.equal(a.name,'周云舟');
  assert.equal(a.minutes,60);
  assert.deepEqual(Object.keys(a).sort(), ['cancelled','key','minutes','name','start','title']);
  assert.doesNotMatch(JSON.stringify(a),/alarm|extra|@test/);
});
test('四个案例与排除关键词、本地时区和 TZID',()=>{
  const x = read(one('20261214T040000Z','云舟 周','z'),
    'UID:h\nSUMMARY:'+text+'夏青山\nDTSTART;TZID="America/Los_Angeles":20261214T180000\nDTEND;TZID=America/Los_Angeles:20261214T190000',
    one('20261217T120000'), one('20261221T040000Z','唐山月','m'),
    one('20261215T080000Z','80LV','skip'),one('20261215','全天','fullday'),
    'UID:other\nSUMMARY:meeting\nDTSTART:20261220T020000Z\nDURATION:PT30M');
  assert.deepEqual(x.map(e=>e.name), ['周云舟','夏青山','方林','唐山月']);
  assert.deepEqual(x.map(e=>new Date(e.start).toISOString().slice(5,16)), ['12-14T04:00','12-15T02:00','12-17T04:00','12-21T04:00']);
  assert.ok(x.every(e=>e.minutes===60&&!e.cancelled));
  assert.deepEqual(x.warnings,[]);
  const y = Calendar.parse(feed(one('20261214T040000Z','跳过','1'),one('20261214T040000Z','小林','2')),{...options,match:'约课，反馈',exclude:'例会,跳过'});
  assert.equal(y.length,1);
  assert.equal(y[0].name,'小林');
});
test('跨夏令时周课、跳过日期、改期例外和取消实例',()=>{
  const weekly = 'UID:g\nSUMMARY:'+text+'小周\nDTSTART;TZID=America/Los_Angeles:20260301T100000\nDTEND;TZID=America/Los_Angeles:20260301T110000\nRRULE:FREQ=WEEKLY;BYDAY=SU;COUNT=5\nEXDATE;TZID=America/Los_Angeles:20260315T100000';
  const changes = ['UID:g\nRECURRENCE-ID:20260322T170000Z\nDTSTART:20260323T190000Z\nDURATION:PT45M',
                   'UID:g\nRECURRENCE-ID;TZID=America/Los_Angeles:20260329T100000\nSTATUS:CANCELLED'];
  const x=read(weekly,...changes);
  assert.deepEqual(x.warnings,[]);
  assert.deepEqual(x.map(e=>new Date(e.start).toISOString().slice(5,16)), ['03-01T18:00','03-08T17:00','03-23T19:00','03-29T17:00']);
  assert.deepEqual(x.map(e=>e.minutes),[60,60,45,60]);
  assert.deepEqual(x.map(e=>e.cancelled),[false,false,false,true]);
  assert.deepEqual(read(weekly).map(e=>e.key),x.map(e=>e.key));
});
test('同 UID 取最新记录，单次取消及范围边界',()=>{
  const x=read(one('20261216T030000Z')+'\nSTATUS:CANCELLED\nSEQUENCE:3',one('20261217T010000Z')+'\nSEQUENCE:2');
  assert.equal(x.length,1);
  assert.equal(x[0].cancelled,true);
  assert.equal(x[0].start,utc('2026-12-16T03:00:00Z'));
  const y=read(one('20260101T000000Z','甲','1'),one('20270101T000000Z','乙','2'));
  assert.equal(y.length,1);assert.equal(y[0].name,'甲');
});
test('每月最后一个周五、隔日、附加日期',()=>{
  const monthly=one('20260130T010000Z')+'\nRRULE:FREQ=MONTHLY;COUNT=3;BYDAY=-1FR';
  assert.deepEqual(read(monthly).map(e=>new Date(e.start).getUTCDate()),[30,27,27]);
  const daily=one('20260101T010000Z')+'\nRRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20260105T010000Z\nRDATE:20260106T010000Z';
  assert.deepEqual(read(daily).map(e=>new Date(e.start).getUTCDate()),[1,3,5,6]);
});
test('异常活动及来源不会猜测信息',()=>{
  const bad = read('UID:a\nSUMMARY:一对一\nDTSTART;TZID=Unknown/Zone:20260423T120000\nDURATION:PT1H',one('20260230T010000Z','x','bad-date'),one('20260220T010000Z')+'\nRRULE:FREQ=SECONDLY;COUNT=9000000000');
  assert.equal(bad.length,0);
  assert.equal(bad.warnings.length,1);
  assert.throws(()=>Calendar.parse('BEGIN:VCALENDAR\nBEGIN:VEVENT\nEND:VCALENDAR',options),/不完整/);
});
test('拒绝非订阅地址和重定向，匿名请求，禁止暴露令牌',async()=>{
  const good = load(details=>{
    assert.equal(details.redirect,'error');assert.equal(details.anonymous,true);
    assert.equal(details.method,'GET');assert.equal(details.url,url);
    details.onload({status:200,finalUrl:url,responseText:feed()});
  });
  assert.equal(await good.fetchICS(url),feed());
  assert.equal(Calendar.checkURL(url.replace('private-test-key','public')),url.replace('private-test-key','public'));
  const failures = [
    url.replace('https','http'),url.replace('.com/', '.com.other.test/'),url.replace('calendar.google', 'x@calendar.google'),
    url.replace('basic.ics','not.ics'),url+'?track=123',url.replace('%40','%2f')
  ];
  for(const s of failures) await assert.rejects(good.fetchICS(s),e=>!e.message.includes('test-key') && e.message.includes('iCal'));
  for (const req of [d=>d.onload({status:200,finalUrl:'https://other.test/',responseText:feed()}),
    d=>{throw Error(d.url);}, d=>d.onerror(d.url),d=>d.onload({status:403})]) {
    await assert.rejects(load(req).fetchICS(url),e=>!e.message.includes('test-key')&&e.message.includes('Google'));
  }
});
