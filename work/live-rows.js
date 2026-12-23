// read() 只读快照。仅在用户打开详情或生成打卡图时，按需展开对应原站行。
const LiveRows = (() => {
  'use strict';
  const origins=new WeakMap(), pending=new WeakMap();
  const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const text = el => clean(el?.textContent);
  const all = (el, selector) => Array.from(el?.querySelectorAll(selector) || []);
  const labels = new Map([
    ['上节课作业完成情况','last'], ['上课内容','content'], ['本次上课内容','content'],
    ['作业布置','homework'], ['本次作业','homework'], ['下节课安排','next'], ['备注','note']
  ]);
  function lines(el) {
    if (!el) return '';
    if (!el.querySelector('br')) return el.textContent.trim();
    const walk = n => n.nodeType === 3 ? n.nodeValue : n.nodeName === 'BR' ? '\n' : Array.from(n.childNodes, walk).join('');
    return walk(el).trim();
  }
  function startTime(value) {
    // 列表和回执为北京时间，只有填写页的日期控件使用电脑时区。
    const m = value.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(Z|[+-]\d\d:?\d\d|北京时间))?$/i);
    if (!m) return null;
    const [y,mo,d,h,mi,s] = m.slice(1,7).map(n=>Number(n || 0));
    const ms = Date.UTC(y,mo-1,d,h,mi,s);
    const check = new Date(ms);
    if (check.getUTCFullYear()!==y || check.getUTCMonth()!==mo-1 || check.getUTCDate()!==d || h>23 || mi>59 || s>59) return null;
    const zone = m[7]?.replace(':','');
    if (!zone || zone==='北京时间') return ms - 8*3600000;
    if (/^Z$/i.test(zone)) return ms;
    const hh = Number(zone.slice(1,3)), mm = Number(zone.slice(3));
    if (hh>23 || mm>59) return null;
    return ms - (zone[0]==='-'?-1:1) * (hh*60 + mm) * 60000;
  }
  function duration(value) {
    const s = value.replace(/\s/g,'').replace(/[。.]+$/,'').replace(/^一/,'1').replace(/^两/,'2').replace('个','');
    if (s==='半小时') return 30;
    if (/^\d+半小时$/.test(s)) return parseInt(s,10)*60 + 30;
    if (/^\d+分(?:钟)?$/.test(s)) return parseInt(s,10);
    const m = s.match(/^(\d+(?:\.\d+)?)小时(?:(\d+)分(?:钟)?|半)?$/);
    return m ? Math.round(+m[1]*60) + (s.endsWith('半') ? 30 : Number(m[2] || 0)) : null;
  }
  function nativeTable(doc) {
    const tables = all(doc,'.el-table').filter(t=>!t.closest('.el-dialog,.el-drawer,.el-table__expanded-cell'));
    const matching = tables.find(t => {
      const labels = text(t.querySelector('.el-table__header'));
      return labels.includes('上课时间') && labels.includes('学生') && labels.includes('上课内容');
    });
    if (matching) return matching;
    if (tables.length) return tables.length === 1 ? tables[0] : null;
    return doc.querySelector('.el-table__body')?.parentElement || null;
  }
  function editButton(tr) {
    const buttons = all(tr,'button').filter(b =>
      [text(b), b.getAttribute('aria-label'), b.title].includes('修改') &&
      !b.matches(':disabled,[aria-disabled="true"],.is-disabled,[hidden],[aria-hidden="true"]') &&
      b.style.display!=='none' && b.style.visibility!=='hidden');
    return buttons.length===1 ? buttons[0] : null;
  }
  function record(tr, teacher) {
    const c = tr.cells, dateRaw = text(c[1]), durationRaw = text(c[5]);
    const ptype = text(c[3].querySelector('.ptype'));
    const course = text(c[3]).replace(ptype,'').trim();
    const progress = text(c[4]);
    const row = {
      dateRaw, start:startTime(dateRaw), name:text(c[2]), student:'', teacher, course,
      type:ptype.match(/^(电子游戏|桌面游戏|N\/A)/)?.[1] || '',
      progress:progress.match(/^(?:\d{1,3}%|N\/A)/i)?.[0]?.toUpperCase() || progress,
      durationRaw, minutes:duration(durationRaw), content:lines(c[6]), last:'', homework:'', next:'', note:'',
      edit:editButton(tr)
    };
    if(typeof Portal!=='undefined'&&Portal.details)Object.assign(row,Portal.details(tr));
    else for (const p of all(tr.nextElementSibling,'.el-table__expanded-cell p')) {
      const s = lines(p), idx = s.search(/[：:]/);
      const key = idx >= 0 && labels.get(clean(s.slice(0,idx)));
      if (key) row[key] = s.slice(idx+1).trim();
    }
    origins.set(row,{tr,signature:signature(tr)});
    return row;
  }
  const signature=tr=>JSON.stringify(Array.from(tr.cells).slice(1,7).map(text));
  const sameLesson=(a,b)=>['teacher','name','start','course'].every(k=>a[k]===b[k]);
  const sameVersion=(a,b)=>sameLesson(a,b)&&['progress','minutes','content'].every(k=>a[k]===b[k]);
  const missingHomework=value=>!String(value??'').trim()||/^[—–-]+$/.test(String(value).trim());
  async function expand(row,origin,doc){
    const {tr,signature:expected}=origin,hash=doc.location.hash;
    const current=()=>tr.isConnected&&tr.ownerDocument===doc&&doc.location.hash===hash&&
      signature(tr)===expected&&Portal.teacher(doc)===row.teacher;
    const stale=()=>{throw Error('上课记录已变化，请重新打开这节课')};
    if(!current())stale();
    const icon=tr.querySelector('.el-table__expand-icon');
    const expanded=()=>icon?.matches('.el-table__expand-icon--expanded,[aria-expanded="true"]');
    const deadline=Date.now()+2200;
    let opened=false;
    try{
      if(!Portal.details(tr)&&!expanded()&&icon&&!icon.matches(':disabled,.is-disabled,[aria-disabled="true"]')){
        opened=true;
        icon.click()
      }
      do{
        if(!current())stale();
        const detail=Portal.details(tr);
        if(detail&&Object.hasOwn(detail,'homework')&&!missingHomework(detail.homework)){
          return {...record(tr,row.teacher),...detail}
        }
        if(!icon&&!detail)break;
        await new Promise(resolve=>setTimeout(resolve,45))
      }while(Date.now()<deadline);
      throw Error('未读到这节课的作业布置，请同步全部记录后重试。')
    }finally{
      // Do not close a pre-existing expansion or touch another row after navigation.
      if(opened&&current()&&icon.isConnected&&expanded()&&Portal.details(tr))icon.click()
    }
  }
  async function withDetails(row,doc=document){
    if(!row?.name||!row.start)throw Error('请重新打开上课记录');
    if(!origins.has(row)){
      // An off-page record can only be matched to a unique live lesson.
      const same=read(doc).rows.filter(r=>sameLesson(r,row));
      if(same.length){
        if(same.length!==1||!sameVersion(same[0],row))throw Error('这节课的记录有变化或存在重名，请从上课明细重新选择。');
        row=same[0]
      }else{
        if(missingHomework(row.homework))throw Error('尚未读取这节课的作业布置，请同步全部记录后重试。');
        return row
      }
    }
    const origin=origins.get(row);
    if(!pending.has(origin.tr)){
      const work=expand(row,origin,doc).finally(()=>pending.delete(origin.tr));
      pending.set(origin.tr,work)
    }
    return pending.get(origin.tr)
  }
  function read(doc = document) {
    const table = nativeTable(doc);
    const teacher = typeof Portal !== 'undefined' && Portal.teacher ? Portal.teacher(doc) :
      clean(Array.from(doc.querySelector('.topbar .who')?.childNodes || []).filter(n=>n.nodeType===3).map(n=>n.nodeValue).join(' '));
    const rows = all(table,'.el-table__body tr.el-table__row')
      .filter(tr=>tr.cells.length>=7 && !tr.closest('.el-table__fixed,.el-table__fixed-right,.el-table__expanded-cell'))
      .map(tr=>record(tr,teacher));
    const pager = all(doc,'.el-pagination').find(el=>!el.closest('.el-dialog,.el-drawer,.el-table__expanded-cell'));
    const count = text(pager?.querySelector('.el-pagination__total')).replace(/[,\s]/g,'').match(/共(\d+)条/) ||
      doc.body?.textContent.match(/共\s*([\d,]+)\s*条上课记录/);
    const current = text(pager?.querySelector('.el-pager li[aria-current="true"],.el-pager li.is-active'));
    const size = text(pager?.querySelector('.el-pagination__sizes .el-select__placeholder')).match(/(\d+)\s*条/);
    return {
      rows, total:count ? Number(count[1].replaceAll(',','')) : null,
      page:Number(current)||null, pageSize:size ? Number(size[1]) : null,
      next:pager?.querySelector('button.btn-next,button[aria-label="下一页"]') || null,
      prev:pager?.querySelector('button.btn-prev,button[aria-label="上一页"]') || null
    };
  }
  return {read,withDetails,sameVersion,missingHomework};
})();
