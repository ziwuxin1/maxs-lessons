// Google iCal reader. Only the fields used for teacher appointments are retained.
const Calendar = (() => {
  'use strict';
  const DAY = 86400000, LIMIT = 24 * 1024 * 1024;
  const invalid = '请粘贴 Google 日历「集成日历」中的 iCal 地址。';
  function checkURL(value) {
    try {
      const raw = String(value).trim();
      const u = new URL(raw);
      if (/[\s\\?#]/.test(raw) || u.origin !== 'https://calendar.google.com' || u.username || u.password ||
          !/^\/calendar\/ical\/[A-Za-z0-9_~.!$&'()*+%=@-]+\/(?:public|private-[a-zA-Z0-9_-]+)\/basic\.ics$/.test(u.pathname) ||
          /%(?:00|0a|0d|2f|5c)/i.test(u.pathname)) throw 0;
      return u.href;
    } catch { throw new Error(invalid); }
  }
  async function fetchICS(value) {
    const url = checkURL(value);
    if (typeof GM_xmlhttpRequest !== 'function') throw new Error('请用最新版 Tampermonkey 安装脚本并允许访问 calendar.google.com。');
    // Tampermonkey fetch mode on Chromium may ignore details.timeout.
    return new Promise((resolve, reject) => {
      let request;
      const fail = msg => { clearTimeout(timer); reject(new Error(msg)); };
      const timeout = () => {
        fail('读取日历超时，请稍后重试。');
        try { request?.abort(); } catch { /* already closed */ }
      };
      const network = () => fail('无法读取 Google 日历，请检查连接、订阅地址及脚本的日历访问权限。');
      const timer = setTimeout(timeout, 30000);
      try {
        request = GM_xmlhttpRequest({
          url, method: 'GET', anonymous: true, redirect: 'error', nocache: true, timeout: 30000,
          ontimeout: timeout, onabort: network, onerror: network,
          onload(res) {
            clearTimeout(timer);
            try {
              if (res.status !== 200 || (res.finalUrl && checkURL(res.finalUrl) !== url)) return network();
              const text = res.responseText;
              if (typeof text !== 'string' || !/^\s*BEGIN:VCALENDAR\b/i.test(text)) return fail(invalid);
              if (text.length > LIMIT) return fail('日历文件过大，请换用单独的约课日历。');
              resolve(text);
            } catch { network(); }
          }
        });
      } catch { network(); }
    });
  }

  const tidy = s => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const lower = s => tidy(s).toLowerCase();
  const words = s => (Array.isArray(s) ? s : String(s ?? '').split(/[,，;；\n]/)).map(lower).filter(Boolean);
  function student(title, aliases = {}) {
    const clean = tidy(title);
    const pair = clean.match(/(?:^|\s)(?:w\s*\/\s*|with\s+)(.+)$/i) ||
                 clean.match(/(?:学生|学员)\s*[:：]\s*(.+)$/) ||
                 clean.match(/(?:一对一|项目反馈|约课)\s*[:：|｜-]\s*(.+)$/);
    const raw = tidy(pair?.[1] || clean).replace(/\s*[\[(](?:已取消|取消|改期|补课|线上|线下)[\])]\s*$/i, '').trim();
    const cn = raw.replace(/^([\u3400-\u9fff]{2,3})\s+([\u3400-\u9fff])$/, '$2$1');
    for (const [key, value] of Object.entries(aliases || {})) {
      if (lower(key) && [lower(raw), lower(cn), lower(clean)].includes(lower(key)) && tidy(value)) return tidy(value);
    }
    // Unknown title formats intentionally leave the student blank for manual matching.
    return pair && cn.length <= 60 && !/https?:|[<>@]/i.test(cn) ? cn : '';
  }

  // Do not expose an email-shaped UID as a local record key. Not a security hash.
  function eventKey(uid) {
    let a = 2166136261, b = 5381;
    for (let i = 0; i < uid.length; i++) {
      const c = uid.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619);
      b = Math.imul(b, 33) ^ c;
    }
    return 'g-' + (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
  }
  const unescapeText = s => s.replace(/\\([nN,;\\])/g, (_, c) => /[nN]/.test(c) ? '\n' : c);
  function readFeed(raw) {
    if (typeof raw !== 'string' || raw.length > LIMIT || !/^\s*BEGIN:VCALENDAR[\r\n]/i.test(raw) ||
        !/[\r\n]END:VCALENDAR\s*$/i.test(raw)) throw new Error('日历文件不完整或格式错误，请重新同步。');
    const feed = { events: [], zone: '', cancel: false };
    let event, nested = 0;
    for (const line of raw.trim().replace(/\r\n?|\n/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
      if (/^BEGIN:VEVENT$/i.test(line)) { if (event) throw new Error('日历活动格式错误。'); event = Object.create(null); continue; }
      if (/^END:VEVENT$/i.test(line)) {
        if (!event || nested) throw new Error('日历活动未正常结束。');
        feed.events.push(event); event = null; continue;
      }
      if (!event) {
        if (/^X-WR-TIMEZONE:/i.test(line)) feed.zone = line.slice(line.indexOf(':') + 1).trim();
        if (/^METHOD:CANCEL$/i.test(line)) feed.cancel = true;
        continue;
      }
      if (/^BEGIN:/i.test(line)) { nested++; continue; }
      if (/^END:/i.test(line)) { nested--; continue; }
      if (nested) continue; // ignore VALARM, DESCRIPTION, ATTENDEE, URLs and other private metadata
      const m = /^(UID|SUMMARY|DTSTART|DTEND|DURATION|EXDATE|RDATE|RRULE|RECURRENCE-ID|SEQUENCE|DTSTAMP|STATUS)(;[^:]*)?:(.*)$/i.exec(line);
      if (!m) continue;
      const prop = m[1].toUpperCase(), params = m[2] || '';
      const tz = /;TZID="?([^";]+)"?/i.exec(params)?.[1];
      const entry = { v: m[3], tz, params };
      if (/^(?:RDATE|EXDATE|RRULE)$/.test(prop)) (event[prop] ||= []).push(entry);
      else event[prop] = entry;
    }
    if (event) throw new Error('日历活动不完整，请重新同步。');
    return feed;
  }
  function clock() {
    const formatters = new Map();
    // Local calendar fields as a UTC scalar. The scalar is never itself a user-facing timestamp.
    const wall = (instant, zone) => {
      if (zone === 'UTC') return instant;
      if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric'
      }));
      const bits = {};
      for (const { type, value } of formatters.get(zone).formatToParts(instant)) bits[type] = Number(value);
      return Date.UTC(bits.year, bits.month - 1, bits.day, bits.hour % 24, bits.minute, bits.second);
    };
    const real = (local, zone) => {
      if (zone === 'UTC') return local;
      let result = local;
      for (let i = 0; i < 4; i++) {
        const delta = local - wall(result, zone);
        if (!delta) return result;
        result += delta;
      }
      throw new Error('无效的夏令时时间');
    };
    const read = (field, fallback) => {
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/i.exec(field?.v || '');
      if (!m) throw new Error('无效日期');
      const local = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      if (+m[1] < 100 || new Date(local).getUTCDate() !== +m[3] || +m[2] > 12 || +m[2] < 1 ||
          +m[4] >= 24 || +m[5] >= 60 || +m[6] >= 60) throw new Error('无效日期');
      const zone = m[7] ? 'UTC' : field.tz || fallback;
      return { local, zone, time: real(local, zone) };
    };
    return { read, real };
  }
  function lengthOf(event, start, read, previous) {
    if (event.DTEND) return (read(event.DTEND, start.zone).time - start.time) / 60000;
    if (!event.DURATION) return previous;
    const d = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(event.DURATION.v);
    return d && (+d[1] * 1440 || 0) + (+d[2] * 60 || 0) + (+d[3] || 0) + (+d[4] / 60 || 0);
  }

  // Expand by local civil day, then convert to the event zone so DST does not shift lesson hours.
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  function expand(master, base, from, to, time, budget) {
    const list = new Set([base.time]);
    const rules = master.RRULE || [];
    if (rules.length > 1) throw new Error('多条重复规则');
    if (rules.length) {
      const rule = Object.fromEntries(rules[0].v.toUpperCase().split(';').map(part => part.split('=')));
      const { FREQ, BYDAY, BYMONTHDAY, BYMONTH, WKST = 'MO' } = rule;
      const count = Number(rule.COUNT ?? Infinity), step = Number(rule.INTERVAL ?? 1);
      if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(FREQ) ||
          Object.keys(rule).some(k => !/^(?:FREQ|INTERVAL|COUNT|UNTIL|BYDAY|BYMONTHDAY|BYMONTH|WKST)$/.test(k)) ||
          !DAYS.includes(WKST) || !Number.isInteger(step) || step < 1 ||
          (rule.COUNT && (!Number.isInteger(count) || count < 1))) throw new Error('重复规则暂不支持');
      const until = rule.UNTIL ? time.read({v: rule.UNTIL}, base.zone).time + (rule.UNTIL.length === 8 ? DAY - 1 : 0) : Infinity;
      const seed = new Date(base.local), startMonth = seed.getUTCMonth(), startDay = seed.getUTCDay();
      const weekOffset = (startDay - DAYS.indexOf(WKST) + 7) % 7;
      const weekdays = BYDAY?.split(',').map(s => {
        const match = /^([+-]?[1-5])?(SU|MO|TU|WE|TH|FR|SA)$/.exec(s);
        if (!match || (match[1] && FREQ !== 'MONTHLY' && !(FREQ === 'YEARLY' && BYMONTH))) throw new Error('特殊星期规则');
        return { n: Number(match[1] || 0), weekday: DAYS.indexOf(match[2]) };
      });
      const monthdays = BYMONTHDAY?.split(',').map(Number), months = BYMONTH?.split(',').map(Number);
      let used = 1;
      const first = count === Infinity ? Math.max(1, Math.floor((from - base.local) / DAY) - 2) : 1;
      const last = Math.ceil((Math.min(to, until) - base.local) / DAY) + 2;
      for (let i = first; i <= last && used < count; i++) {
        if (--budget.remaining < 0) throw new Error('重复日程过多');
        const tick = base.local + i * DAY, d = new Date(tick);
        const y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate(), weekday = d.getUTCDay();
        const years = y - seed.getUTCFullYear();
        const distance = FREQ === 'DAILY' ? i : FREQ === 'WEEKLY' ? Math.floor((weekOffset + i) / 7) :
                         FREQ === 'MONTHLY' ? years * 12 + m - startMonth : years;
        if (distance % step || (months && !months.includes(m + 1))) continue;
        if (FREQ === 'WEEKLY' && !weekdays && weekday !== startDay) continue;
        if (FREQ === 'YEARLY' && !months && !weekdays && !monthdays && m !== startMonth) continue;
        if (['MONTHLY', 'YEARLY'].includes(FREQ) && !monthdays && !weekdays && day !== seed.getUTCDate()) continue;
        const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
        if (monthdays && !monthdays.includes(day) && !monthdays.includes(day - days - 1)) continue;
        if (weekdays && !weekdays.some(w => w.weekday === weekday && (!w.n ||
            w.n === Math.ceil(day / 7) || w.n === -Math.ceil((days - day + 1) / 7)))) continue;
        const instant = time.real(tick, base.zone);
        if (instant > until || instant >= to) break;
        used++;
        if (instant >= from) list.add(instant);
      }
    }
    for (const prop of ['RDATE','EXDATE']) {
      for (const field of master[prop] || []) {
        for (const v of field.v.split(',')) {
          const instant = time.read({v, tz: field.tz}, base.zone).time;
          if (prop === 'RDATE') list.add(instant);
          else list.delete(instant);
        }
      }
    }
    return list;
  }

  const isCancelled = event => /^CANCELLED$/i.test(event?.STATUS?.v) || /^(?:已取消|取消|cancell?ed)\s*[:：]/i.test(event?.SUMMARY?.v || '');
  const summary = event => tidy(unescapeText(event?.SUMMARY?.v || ''));
  function newer(next, prev) {
    if (!prev) return true;
    const diff = Number(next.SEQUENCE?.v || 0) - Number(prev.SEQUENCE?.v || 0);
    return diff > 0 || (!diff && (next.DTSTAMP?.v || '') >= (prev.DTSTAMP?.v || ''));
  }
  function parse(ics, opts = {}) {
    const now = Date.now(), from = opts.from ?? now - 60 * DAY, to = opts.to ?? now + 90 * DAY;
    if (![from, to].every(Number.isFinite) || from >= to) throw new Error('请选择有效的同步时间范围。');
    const feed = readFeed(ics), zone = feed.zone || opts.zone || 'Asia/Shanghai';
    const include = words(opts.match ?? '一对一'), exclude = words(opts.exclude ?? '80lv');
    const wanted = s => (!include.length || include.some(w => lower(s).includes(w))) && !exclude.some(w => lower(s).includes(w));
    const groups = new Map(), output = new Map(), warnings = new Set(), time = clock();
    const note = '部分约课缺少有效时间、标识或使用了不支持的重复规则，请对照原日历。';
    const budget = {remaining: 400000};
    for (const e of feed.events) {
      const uid = e.UID?.v;
      if (!uid) { if (wanted(summary(e))) warnings.add(note); continue; }
      if (!groups.has(uid)) groups.set(uid, {master:null, overrides:[]});
      const group = groups.get(uid);
      if (e['RECURRENCE-ID']) group.overrides.push(e);
      else if (newer(e, group.master)) group.master = e;
    }
    for (const [uid, {master, overrides}] of groups) {
      const title = summary(master);
      const match = title ? wanted(title) : feed.cancel || isCancelled(master);
      if (!match && !overrides.some(e => summary(e) ? wanted(summary(e)) : isCancelled(e))) continue;
      if (master && /^\d{8}$/.test(master.DTSTART?.v)) continue; // all-day events are not lessons
      const key = eventKey(uid), series = !!(master?.RRULE || master?.RDATE || overrides.length);
      const put = (id, name, start, minutes, cancelled) => {
        if (start < from || start >= to) return;
        if (!cancelled && (!Number.isFinite(minutes) || minutes <= 0 || minutes > 1440 || !Number.isInteger(minutes))) {
          warnings.add(note); return;
        }
        output.set(id, { key:id, title:name, name:student(name, opts.aliases), start, minutes:minutes || 0, cancelled:!!cancelled });
      };
      try {
        const base = master?.DTSTART && time.read(master.DTSTART, zone);
        const minutes = base && lengthOf(master, base, time.read);
        const exceptions = new Map();
        for (const e of overrides) {
          const rid = e['RECURRENCE-ID'];
          if (/;RANGE=/i.test(rid.params)) throw new Error('范围覆盖');
          const original = time.read(rid, base?.zone || zone).time;
          if (newer(e, exceptions.get(original))) exceptions.set(original, e);
        }
        if (match && base) {
          const starts = series ? expand(master, base, from, to, time, budget) : [base.time];
          for (const start of starts) {
            if (!exceptions.has(start)) put(series ? key + '-' + start : key, title, start, minutes, feed.cancel || isCancelled(master));
          }
        } else if (match && master && !isCancelled(master)) warnings.add(note);
        for (const [original, event] of exceptions) {
          const label = summary(event) || title;
          const cancelled = feed.cancel || isCancelled(event) || isCancelled(master);
          if (label ? !wanted(label) : !cancelled) continue;
          const start = event.DTSTART ? time.read(event.DTSTART, base?.zone || zone) : {time: original, zone:base?.zone || zone};
          put(key + '-' + original, label, start.time, lengthOf(event, start, time.read, minutes), cancelled);
        }
      } catch { warnings.add(note); }
    }
    const result = [...output.values()].sort((a, b) => a.start - b.start || a.key.localeCompare(b.key));
    Object.defineProperty(result, 'warnings', {value: [...warnings]});
    return result;
  }
  return { fetchICS, parse, student, checkURL };
})();
