// Keep lesson timestamps absolute. Only the displayed or entered wall time changes.
const ZonedClock = (() => {
  'use strict';
  function clock(timeZone) {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone, calendar:'gregory', numberingSystem:'latn', hourCycle:'h23',
      era:'short', year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', second:'2-digit'
    });
    return {formatter, cache:new Map()};
  }
  const bj=clock('Asia/Shanghai'), la=clock('America/Los_Angeles');
  const clocks=new Map([['bj',bj],['la',la]]);
  function system(){
    try{
      const id=new Intl.DateTimeFormat().resolvedOptions().timeZone;
      if(!id||!/^[-+a-zA-Z0-9_/:.]+$/.test(id))return null;
      if(id==='Asia/Shanghai')return 'bj';
      if(id==='America/Los_Angeles')return 'la';
      if(!clocks.has(id)){
        const extra=clock(id);
        const parts=new Intl.DateTimeFormat('zh-CN',{timeZone:id,timeZoneName:'longGeneric'}).formatToParts(0);
        extra.label=parts.find(p=>p.type==='timeZoneName')?.value||id;
        clocks.set(id,extra)
      }
      return id
    }catch{return null}
  }
  function label(z){return clocks.get(z)?.label||'当地时间'}
  function wallTime(year,month,day,hour,minute,second=0) {
    // setUTCFullYear preserves four-digit years below 0100, unlike Date.UTC.
    const date=new Date(0);
    date.setUTCFullYear(year,month-1,day);
    date.setUTCHours(hour,minute,second,0);
    return date.getTime();
  }
  function read(ms,z) {
    const zone=clocks.get(z);
    if(!zone||!Number.isFinite(ms)||Math.abs(ms)>8640000000000000)return null;
    const instant=Math.floor(Math.trunc(ms)/1000)*1000;
    const {formatter,cache}=zone;
    const cached=cache.get(instant);
    if(cached)return cached;
    const p={};
    for(const part of formatter.formatToParts(instant))if(part.type!=='literal')p[part.type]=part.value;
    if(p.era!=='AD'||p.year.length>4)return null;
    const result={
      text:p.year.padStart(4,'0')+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute,
      offset:wallTime(+p.year,+p.month,+p.day,+p.hour,+p.minute,+p.second)-instant
    };
    if(cache.size>=1024)cache.delete(cache.keys().next().value);
    cache.set(instant,result);
    return result;
  }
  function format(ms,z) {
    return read(ms,z)?.text||'';
  }
  function offsetMinutes(ms,z) {
    return (read(ms,z)?.offset??NaN)/60000;
  }
  function candidates(value,z) {
    if(typeof value!=='string'||value.length!==16)return [];
    const m=/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)$/.exec(value);
    if(!m||m[1]==='0000')return [];
    const wall=wallTime(+m[1],+m[2],+m[3],+m[4],+m[5]);
    const wanted=value.replace('T',' ');
    if(new Date(wall).toISOString().slice(0,16).replace('T',' ')!==wanted)return [];
    // The probes bracket both sides of a clock change.
    // Round-tripping rejects nonexistent times and retains both repeated times.
    const offsets=new Set(), matches=[];
    for(const hours of [-36,0,36]){
      const sample=read(wall+hours*3600000,z);
      if(sample)offsets.add(sample.offset);
    }
    for(const offset of offsets){
      const instant=wall-offset;
      if(format(instant,z)===wanted)matches.push(instant);
    }
    return matches.sort((a,b)=>a-b);
  }
  return {format,candidates,offsetMinutes,system,label};
})();
