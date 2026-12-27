// 课堂反馈图。仅使用本页的品牌图片与本地字体，不上传文字或图片。
const Card = (() => {
  const family = '"Microsoft YaHei UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').trim();
  const plain = value => clean(value).replace(/\s+/g, ' ');
  const studentName = d => (plain(d.name) || plain(d.student)).split(/\s+[·•]\s+/)[0];
  function time(start) {
    if (!Number.isFinite(start) || !Number.isFinite(new Date(start).getTime())) throw Error('请先填写上课时间');
    const t = Object.fromEntries(dateFormat.formatToParts(start).map(p => [p.type, p.value]));
    return t.year + '/' + t.month + '/' + t.day + ' ' + t.hour + ':' + t.minute;
  }
  function duration(value, raw) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) return plain(raw) || '时长待定';
    return (n >= 60 ? Math.floor(n / 60) + '小时' : '') + (n % 60 ? n % 60 + '分钟' : '');
  }
  function safeName(input) {
    const s = plain(input).replace(/\.png$/i, '').replace(/[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, '_');
    let base = Array.from(s).slice(0, 60).join('').replace(/^[.\s]+|[.\s]+$/g, '') || '课堂反馈';
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = '_' + base;
    return base + '.png';
  }
  function filename(d) {
    return safeName([time(d.start).replaceAll('/', '-').replace(' ', '_').replace(':', ''),
      studentName(d), d.course, '课堂反馈'].filter(Boolean).join('_'));
  }

  // 按实际字体宽度断行。英文单词优先整体换行，超长单词再拆成字素。
  const segments = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', {granularity: 'grapheme'}) : null;
  function wrap(ctx, value, maxWidth) {
    const lines = [];
    for (const raw of value.split('\n')) {
      const start = lines.length;
      let line = '';
      const chars = segments ? Array.from(segments.segment(raw), part => part.segment) : Array.from(raw);
      const tokens = [];
      for (const ch of chars) {
        if (/^[a-zA-Z0-9_]+$/.test(ch) && /^[a-zA-Z0-9_]+$/.test(tokens.at(-1) || '') && tokens.at(-1).length < 64) {
          tokens[tokens.length - 1] += ch;
        } else tokens.push(ch);
      }
      function push(token) {
        if (line && ctx.measureText(line + token).width > maxWidth) {
          let tail = '';
          if (/^[，。！？：；、）》】…,.!?]/.test(token) || /[（《【]$/.test(line)) {
            const a = Array.from(line);
            if (a.length > 1) { tail = a.pop(); line = a.join(''); }
          }
          lines.push(line.trimEnd());
          line = tail;
        }
        if (line || token.trim()) line += token;
      }
      for (const token of tokens) {
        if (ctx.measureText(token).width > maxWidth) for (const ch of token) push(ch);
        else push(token);
      }
      // 当末行仅剩一两个字，优先在上一行标点后换行。
      if (lines.length > start && /^\p{Script=Han}/u.test(line) && ctx.measureText(line).width < maxWidth * 0.25) {
        const prev = lines.at(-1);
        const breaks = [...prev.matchAll(/[，。；！？、,.!?]/gu)].map(m => m.index + 1);
        const cut = breaks.filter(idx => {
          const left = ctx.measureText(prev.slice(0, idx)).width;
          return left > maxWidth * 0.4 && left < maxWidth * 0.8 &&
            ctx.measureText(prev.slice(idx) + line).width <= maxWidth;
        }).sort((a,b) => Math.abs(a - prev.length * 0.6) - Math.abs(b - prev.length * 0.6))[0];
        if (cut) {
          lines[lines.length-1] = prev.slice(0, cut);
          line = prev.slice(cut).trimStart() + line;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }

  function pageLogo() {
    return [...document.querySelectorAll('.topbar .brand img[alt="麦壳思 MAXs"], .lesson-card .lc-brand img[alt="MAXs"]')].find(img => {
      if (!img.complete || !img.naturalWidth || !img.naturalHeight) return false;
      try { return new URL(img.currentSrc || img.src, document.baseURI).origin === location.origin; }
      catch { return false; }
    });
  }
  async function render(d) {
    const name = studentName(d) || '未填写学生';
    const date = time(d.start) + ' · ' + duration(d.minutes, d.durationRaw);
    const teacher = plain(d.teacher) || '—', course = plain(d.course) || '—';
    const pct = /^(\d{1,3})\s*%/.exec(plain(d.progress));
    const progress = pct && Number(pct[1]) <= 100 ? Number(pct[1]) : null;
    const items = [['本次上课内容', clean(d.content) || '—'], ['本次作业', clean(d.homework) || '—']];
    if (name.length + teacher.length + course.length + items[0][1].length + items[1][1].length > 12000)
      throw Error('课堂反馈文字太长，请缩短后再生成图片');
    const W = 525, scale = 2;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('浏览器未启用 Canvas，无法生成打卡图');
    function font(size, weight = 400) { ctx.font = weight + ' ' + size + 'px ' + family; }
    function fit(value, width, max, min) {
      let size = max;
      font(size, 700);
      while (size > min && ctx.measureText(value).width > width) font(--size, 700);
      return {size, lines: wrap(ctx, value, width)};
    }
    const label = fit(name, 461, 36, 23);
    const info = [fit(teacher, 201, 19, 15), fit(course, 200, 19, 15)];
    const head = 224 + (label.lines.length - 1) * 36;
    const meta = 83 + (Math.max(...info.map(f => f.lines.length)) - 1) * 25;
    const body = head + meta;
    font(17);
    let foot = body + 90;
    const sections = items.map(([title, value]) => {
      const lines = wrap(ctx, value, 443);
      const y = foot, h = 57 + (lines.length - 1) * 27;
      foot += h + 21;
      return {title, lines, y, h};
    });
    foot += 6;
    const H = foot + 53;
    if (H > 7400) throw Error('课堂反馈行数过多，请减少换行或缩短内容');
    canvas.width = W * scale;
    canvas.height = H * scale;
    ctx.scale(scale, scale);
    // 打卡图固定使用亮色，独立于工作台和系统主题。
    const ink = '#142744', blue = '#1d40ad', accent = '#2052bd', muted = '#50627e';
    function box(x, y, w, h, fill, r = 0) {
      ctx.fillStyle = fill;
      if (r && ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
      } else ctx.fillRect(x, y, w, h);
    }
    function text(value, x, y, size, color, weight = 400, max = W - 32 - x) {
      font(size, weight);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, max);
    }
    const logo = pageLogo();
    function brand(x, y, factor) {
      ctx.save(); ctx.translate(x, y); ctx.scale(factor, factor);
      const ratio = logo ? logo.naturalWidth / logo.naturalHeight : 0;
      let drawn = false;
      if (ratio >= 2.5) {
        const w = ratio > 9 ? 230 : 98, h = Math.min(25, w / ratio);
        try {
          ctx.drawImage(logo, 0, -h / 2, w, h); drawn = true;
        } catch { /* 字标后备 */ }
      }
      if (!drawn) {
        ctx.save(); ctx.transform(1.6, 0, -0.25, 1, 0, 0);
        ctx.font = '900 20px Arial, sans-serif';
        ctx.fillStyle = blue; ctx.fillText('MAXs', 0, 7); ctx.restore();
      }
      if (!drawn || ratio <= 9) text('麦壳思游戏教育', 123, 6, 15, blue, 500);
      ctx.restore();
    }
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(0, 0, W, H, 12); ctx.clip(); }
    // 先在透明画布上绘制两处标识，按原图的透明度着蓝色，避免白色字标融入浅底。
    ctx.save();
    brand(32, 35, 1);
    brand(32, foot + 26, 0.8);
    ctx.globalCompositeOperation = 'source-in';
    box(0, 0, W, H, blue);
    ctx.globalCompositeOperation = 'destination-over';
    box(0, 0, W, head, '#f5f8ff');
    box(0, head, W, foot - head, '#ffffff');
    box(0, foot, W, 53, '#edf3ff');
    ctx.restore();
    text('L E S S O N   F E E D B A C K   ·   课 堂 反 馈', 32, 85, 14, accent, 500);
    label.lines.forEach((line, i) => text(line, 32, 135 + 36 * i, label.size, ink, 700));
    box(32, head - 69, 50, 5, '#f7b74e');
    text(date, 32, head - 31, 17, muted);
    info.forEach((f, i) => {
      const x = i ? 294 : 32;
      box(i ? 262 : 0, head, i ? 263 : 262, meta, i ? '#edf3ff' : '#e6efff');
      text(i ? '课程' : '授课老师', x, head + 33, 14, muted);
      f.lines.forEach((line, j) => text(line, x, head + 61 + j * 25, f.size, blue, 700, 200));
    });
    text('作品集进度', 32, body + 40, 15, accent, 700);
    box(32, body + 54, 391, 12, '#e2eafa', 6);
    if (progress) box(32, body + 54, 391 * progress / 100, 12, '#3063df', 6);
    text(progress === null ? 'N/A' : progress + '%', 435, body + 68, 20, blue, 500);
    for (const s of sections) {
      box(32, s.y, 3, s.h, accent);
      text(s.title, 50, s.y + 17, 15, accent, 700);
      s.lines.forEach((line, index) => text(line, 50, s.y + 47 + 27 * index, 17, ink));
    }
    text('和做游戏的人学游戏', 356, foot + 32, 15, blue, 500);
    return new Promise((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(Error('无法生成 PNG，请缩短文字或更换浏览器')), 'image/png');
    });
  }

  // 应由点击回调直接调用，允许传入尚在生成的 PNG Promise。
  async function copy(blob) {
    if (!navigator.clipboard?.write || typeof ClipboardItem !== 'function')
      throw Error('浏览器不支持直接复制图片，请打开打卡图预览，右键复制图片');
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
      return '打卡图已复制，可直接粘贴';
    } catch {
      throw Error('未能复制图片，请在当前标签页允许剪贴板访问，或右键复制预览图');
    }
  }

  // 目录句柄按站点持久保存。忘记目录不会触碰目录中的文件。
  function directoryRecord(action, value) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('maxs-lesson-card-directory-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('settings');
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error('请关闭其他正在设置目录的教务标签页'));
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('settings', action === 'get' ? 'readonly' : 'readwrite');
          const store = tx.objectStore('settings');
          const op = action === 'put' ? store.put(value, 'folder') : store[action]('folder');
          tx.oncomplete = () => resolve(op.result);
          tx.onabort = () => reject(tx.error || Error('目录配置保存失败'));
        } catch (e) { reject(e); }
        finally { db.close(); }
      };
    });
  }
  let temporary;
  async function handle() {
    if (temporary) return temporary;
    if (!window.indexedDB) return null;
    try { return await directoryRecord('get'); }
    catch { throw Error('无法读取保存目录，请重新选择文件夹或检查站点存储权限'); }
  }
  async function folder() { return (await handle())?.name || ''; }
  async function choose() {
    if (typeof window.showDirectoryPicker !== 'function') throw Error('当前浏览器不支持选择目录，可使用浏览器下载，或在桌面版 Chrome、Edge 中打开');
    let dir;
    try { dir = await window.showDirectoryPicker({id: 'maxs-cards', mode: 'readwrite'}); }
    catch (e) {
      if (e.name === 'AbortError') throw Error('未选择目录，原设置未改变');
      throw Error('未获得目录授权，请从教务页直接点击选择文件夹');
    }
    try {
      await directoryRecord('put', dir);
      temporary = null;
      return dir.name;
    } catch {
      temporary = dir;
      return dir.name + '（浏览器未能记住目录，仅当前页面有效）';
    }
  }
  async function forget() {
    temporary = null;
    try { if (window.indexedDB) await directoryRecord('delete'); }
    catch { throw Error('无法清除目录记录，请检查站点存储权限'); }
  }
  async function destination() {
    const dir = await handle();
    if (!dir) return null;
    const opts = {mode: 'readwrite'};
    try {
      if (await dir.queryPermission(opts) === 'granted' || await dir.requestPermission(opts) === 'granted') return dir;
    } catch { /* 统一提示 */ }
    throw Error('目录写入权限已失效，请重新选择打卡文件夹并允许写入');
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try {
      a.download = name; a.href = url; a.hidden = true;
      document.body.appendChild(a); a.click();
    } finally {
      a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    return '已请求浏览器下载 ' + name;
  }
  async function writeNew(dir, blob, name) {
    // 不遍历用户目录。逐个检查目标文件名，已存在时追加序号。
    for (let n = 1; n <= 500; n++) {
      const candidate = n === 1 ? name : name.slice(0, -4) + ' (' + n + ').png';
      try { await dir.getFileHandle(candidate); continue; }
      catch (e) {
        if (e.name === 'TypeMismatchError') continue;
        if (e.name !== 'NotFoundError') throw e;
      }
      const file = await dir.getFileHandle(candidate, {create: true});
      const stream = await file.createWritable({mode: 'exclusive'});
      try {
        if ((await file.getFile()).size > 0) { await stream.abort(); continue; }
        await stream.write(blob);
        await stream.close();
        return '已保存到 ' + dir.name + ' / ' + candidate;
      } catch (e) {
        try { await stream.abort(); } catch { /* 文件流已关闭 */ }
        throw e;
      }
    }
    throw Error('同名文件过多，请改用其他保存目录');
  }
  let queue = Promise.resolve();
  async function save(source, name) {
    const [dir, blob] = await Promise.all([destination(), source]);
    if (!blob?.size || blob.type !== 'image/png') throw Error('尚未生成有效的 PNG 图片');
    const target = safeName(name);
    if (!dir) return download(blob, target);
    const write = () => writeNew(dir, blob, target);
    try {
      if (navigator.locks?.request) return await navigator.locks.request('maxs-card-save-v1', write);
      const job = queue.then(write);
      queue = job.catch(() => {});
      return await job;
    } catch (e) {
      if (e.name === 'Error') throw e;
      if (e.name === 'QuotaExceededError') throw Error('写入失败，请检查磁盘剩余空间');
      throw Error('写入失败，请重新选择有写入权限的文件夹，再保存图片');
    }
  }
  return {render, copy, save, choose, folder, forget, filename};
})();
