// RFC 5545. UTC instants avoid ambiguous local times; fold by UTF-8 octets.
const Proton=(()=>{
 const stamp=ms=>new Date(ms).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
 const escape=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&').replace(/[\u0000-\u001f\u007f]/g,' ');
 function fold(line){
   let size=0,text='';
   for(const ch of line){
     const code=ch.codePointAt(0),bytes=code<128?1:code<2048?2:code<65536?3:4;
     if(size+bytes>75){text+='\r\n ';size=1}
     text+=ch;size+=bytes
   }
   return text
 }
 function encode(events,names=true){
   const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Maxs Lessons//Manual Bookings//ZH','CALSCALE:GREGORIAN','X-WR-CALNAME:课录 · 手动约课'];
   for(const e of events){
     if(!Booking.manual(e)||!Booking.active(e))continue;
     const modified=stamp(e.updated||e.start);
     lines.push('BEGIN:VEVENT','UID:'+escape(e.key.slice(7))+'@lessons.local','DTSTAMP:'+modified,'LAST-MODIFIED:'+modified,
       'SEQUENCE:'+(e.sequence||0),'DTSTART:'+stamp(e.start),'DTEND:'+stamp(e.start+e.minutes*60000),
       'SUMMARY:'+escape(names?e.name+' · '+e.title:'一对一课程'),'STATUS:CONFIRMED','TRANSP:OPAQUE','END:VEVENT')
   }
   return lines.map(fold).join('\r\n')+'\r\nEND:VCALENDAR\r\n'
 }
 const selected=(scope,key)=>state.events.filter(e=>Booking.manual(e)&&Booking.active(e)&&
   (key?e.key===key:scope==='all'||(scope==='future'?e.start+e.minutes*60000>Date.now():monthOf(e.start)===agendaViews.calendar.month)));
 function dialog(key){
   load();
   const scope=key?'single':'month';
   const choices=key?[['single','当前预约']]:[['month',agendaViews.calendar.month+' 当月'],['future','现在起的预约'],['all','全部手动预约']];
   pop('导出至 Proton 日历',`<p class="hint">仅导出有效的手动预约，不含 Google、导入的日程和教师备注。</p>
    <div class="formgrid"><label>导出范围<select id="ics-scope">${choices.map(([k,t])=>option(k,t+' · '+selected(k,key).length+' 节',scope)).join('')}</select></label>
    <label>事件标题<select id="ics-details">${option('named','学生姓名 · 课程','named')}${option('private','仅显示「一对一课程」','named')}</select></label></div>
    <p class="bookPreview">下载后打开 Proton Calendar 网页版，在「设置 → 所有设置 → 导入/导出」选择从 ICS 导入，再选目标日历。</p>
    <p class="hint">文件是一次性快照。改期或取消后，请在 Proton 中同步调整，避免重复导入。</p>
    <div class="row bottom">${action('close','关闭')}<a class="protonLink" target="_blank" rel="noopener noreferrer" href="https://calendar.proton.me/">打开 Proton 日历 ↗</a><span class="push"></span>${action('ics-download',ico('download')+'下载 ICS',key,'primary')}</div>`,'proton');
   if(!key&&!selected('month','').length)$('#ics-scope').value=selected('future','').length?'future':'all'
 }
 function download(key){
   if(popup!=='proton')return;
   load();
   const scope=$('#ics-scope').value,rs=selected(scope,key);
   if(!rs.length)fail('此范围没有可导出的手动预约');
   downloadText(encode(rs,$('#ics-details').value==='named'),'课录-手动约课-'+(scope==='month'?agendaViews.calendar.month:scope==='single'?displayTime(rs[0].start).slice(0,10):scope)+'.ics','text/calendar');
   toast('已生成 '+rs.length+' 节预约的 ICS 文件，请在 Proton 中导入')
 }
 return {dialog,download,encode}
})();
