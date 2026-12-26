// 仅在专用的同源「我的上课记录」页中执行。翻页只点一次，异步渲染未完成时不读取上一页。
const HistoryScan = (() => {
  const tableRows = doc => Array.from(doc.querySelectorAll('.el-table__body tr.el-table__row'))
    .filter(el => !el.checkVisibility || el.checkVisibility({checkVisibilityCSS:true}));
  const words = el => (el?.textContent || '').replace(/\s+/g, '');
  const busy = doc => [...doc.querySelectorAll('.el-table .el-loading-mask,.el-pagination .el-loading-mask')]
    .some(el => !el.checkVisibility || el.checkVisibility({checkVisibilityCSS:true}));
  const disabled = button => !button || button.disabled || button.getAttribute('aria-disabled') === 'true' ||
    button.classList?.contains('is-disabled');
  const fail = message => { throw Error(message); };
  function guard(signal) {
    if (signal?.aborted) throw Object.assign(Error('已停止读取上课记录'), {name:'AbortError'});
  }
  function wait(ms, signal) {
    guard(signal);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', stop);
        resolve();
      }, ms);
      function stop() {
        clearTimeout(timer);
        try { guard(signal); } catch (e) { reject(e); }
      }
      signal?.addEventListener('abort', stop, {once:true});
    });
  }
  function meta(doc) {
    const field = selector => words(doc.querySelector(selector)).replaceAll(',', '');
    const total = field('.el-pagination__total').match(/共(\d+)条/) ||
      (doc.body?.textContent || '').match(/共\s*(\d+)\s*条上课记录/);
    const size = field('.el-pagination__sizes .el-select__placeholder').match(/(\d+)条/);
    const current = field('.el-pager li[aria-current="true"]') || field('.el-pager li.is-active');
    return {
      total: total ? Number(total[1]) : null,
      size: size ? Number(size[1]) : 0,
      current: Number(current) || 0,
      next: doc.querySelector('.el-pagination .btn-next')
    };
  }
  const stamp = trs => JSON.stringify(trs.map(tr => tr.textContent));
  const key = r => JSON.stringify([r.start, r.name, r.teacher, r.course, r.type, r.progress, r.durationRaw, r.minutes]);
  const expanded = tr => !!tr.nextElementSibling?.querySelector('.el-table__expanded-cell') ||
    !!tr.querySelector('.el-table__expand-icon--expanded');
  async function collect(doc, onProgress = () => {}, signal, {summary=false}={}) {
    guard(signal);
    const first = meta(doc);
    const total = first.total;
    if (total === null || !Number.isSafeInteger(total)) fail('未找到上课记录总条数，请检查登录状态和页面加载情况');
    if (doc.querySelector('input[placeholder="学生 / 课程 / 上课内容"]')?.value.trim()) fail('请先清空上课记录页的搜索条件');
    if (!total) {
      if (busy(doc) || tableRows(doc).length || !doc.body?.textContent.includes('暂无数据'))
        fail('无法确认上课记录为空，请稍后重试');
      onProgress(0, 0);
      return [];
    }
    if (!first.size && tableRows(doc).length !== total) fail('无法确认教务系统的每页记录数');
    const size = first.size || total, pages = Math.ceil(total / size);
    if (pages > 500) fail('上课记录超过 500 页，未导入不完整的记录');
    if ((first.current || 1) !== 1) fail('读取记录需要从第 1 页开始');
    if (pages > 1 && !first.current) fail('无法识别教务系统当前页码');
    const all = [];
    let previous, firstKey, lastKey;
    onProgress(0, total);

    function checkMeta(m, page) {
      if (m.total !== total || m.size !== first.size) fail('读取过程中上课记录总数或每页条数已变化，请重新读取');
      if ((m.current || 1) !== page) fail('教务系统的当前页码与目标页不符，请重新读取');
      if ((page < pages) === disabled(m.next)) fail('第 ' + page + ' 页的翻页状态与总条数不一致');
    }
    async function settledPage(page, count) {
      const end = Date.now() + 16000;
      let stable = null;
      while (Date.now() < end) {
        guard(signal);
        const m = meta(doc);
        if (m.current > page || m.current && m.current < page - 1) fail('上课记录出现跳页，已停止读取');
        if (m.total && m.total !== total) fail('读取过程中记录总数已变化，请重新读取');
        let current = null;
        if (!busy(doc) && (m.current || 1) === page && m.total === total) {
          const trs = tableRows(doc);
          if (trs.length === count) {
            const signature = stamp(trs);
            // 翻页后，至少要看到行内容变化或全部行节点已换新。只变更页码不足以证明数据已到达。
            if (!previous || signature !== previous.signature || trs.every(el => !previous.nodes.has(el))) {
              if (signature === stable) {
                checkMeta(m, page);
                return {trs, signature};
              }
              current = signature;
            }
          }
        }
        stable = current;
        await wait(summary ? 32 : 90, signal);
      }
      fail('第 ' + page + ' 页未完整加载或仍显示上一页内容，已停止读取');
    }
    for (let page = 1; page <= pages; page++) {
      const expected = Math.min(size, total - all.length);
      const {trs, signature} = await settledPage(page, expected);
      const before = Portal.rows(doc);
      if (before.length !== expected) fail('第 ' + page + ' 页解析到的记录数不符');
      let clicked = false;
      if (!summary) for (const tr of trs) {
        guard(signal);
        const icon = tr.querySelector('.el-table__expand-icon');
        if (disabled(icon) || expanded(tr)) continue;
        try { icon.click(); clicked = true; } catch { /* 不支持展开时保留列表字段 */ }
      }
      if (clicked) {
        // The icon changes before Vue has inserted its detail cells. Wait for
        // the actual feedback with a bound for older records without homework.
        const until=Date.now()+1400;
        await wait(110, signal);
        while(Portal.details&&Date.now()<until){
          const pending=tableRows(doc).some(tr=>{
            const icon=tr.querySelector('.el-table__expand-icon');
            return !disabled(icon)&&!Portal.details(tr)?.homework
          });
          if(!pending)break;
          await wait(80,signal)
        }
      }
      guard(signal);
      const m = meta(doc);
      checkMeta(m, page);
      const now = tableRows(doc);
      if (busy(doc) || now.length !== expected || stamp(now) !== signature)
        fail('读取时第 ' + page + ' 页的记录发生变化，请重新读取');
      const batch = Portal.rows(doc);
      if (batch.length !== expected || batch.some((r, i) => !r.name || !Number.isFinite(r.start) || !r.start || key(r) !== key(before[i])))
        fail('第 ' + page + ' 页有记录无法识别或顺序已变化');
      if (page === 1) firstKey = key(before[0]);
      lastKey = key(before[before.length - 1]);
      // 同一学生同一时刻可有多条独立记录，保留系统原顺序和重复次数。
      all.push(...batch);
      onProgress(all.length, total);
      guard(signal);
      if (page < pages) {
        previous = {nodes:new Set(now), signature};
        m.next.click();
      }
    }
    checkMeta(meta(doc), pages);
    if (all.length !== total || key(all[0]) !== firstKey || key(all[all.length - 1]) !== lastKey)
      fail('上课记录首尾或总数核对失败，请重新读取');
    return all;
  }
  return {collect};
})();
