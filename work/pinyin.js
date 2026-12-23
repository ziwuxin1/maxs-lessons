// Pure local, no runtime dependencies. Readings are search suggestions, never identity confirmation.
const Pinyin = (() => {
  'use strict';
  const fold = input => String(input ?? '').normalize('NFKC').toLowerCase().normalize('NFD')
    .replace(/u(?:\u0308|:)/g, 'v').replace(/\p{Mark}/gu,'').normalize('NFC');
  const query = input => fold(input).replace(/([a-z])[1-5](?=$|[\sa-z'’-])/g,'$1')
    .replace(/[\s'’.·_-]+/gu,'');
  const dict = new Map(), cache = new Map(), tones = new Set(), prefixes = new Set();
  const family = PinyinData.family;
  const surnames = new Map();
  // Resolve homophones by common spelling first, without storing student names.
  const common = '王李张刘陈杨黄赵吴周徐孙马胡朱郭何林高罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛阎段雷侯龙史陶黎贺顾毛郝龚邵万钱严赖覃洪武莫孔汤向常温康施文牛樊葛邢安齐易庄梅丁单仇区乐';
  function build() {
    if (dict.size) return;
    for (const [py, chars] of Object.entries(PinyinData.groups)) {
      const readings = py.split(' ');
      for (const c of chars) dict.set(c,readings);
      for (const p of readings) tones.add(p);
    }
    for (const sur of [...common, ...Object.keys(family)]) {
      const p = family[sur] || dict.get(sur)?.[0];
      if (!p) continue;
      const id = p.replaceAll(' ','');
      if (!surnames.has(id)) surnames.set(id,sur);
      for (const part of p.split(' ')) tones.add(part);
    }
    for (const p of tones) for (let i=1; i<p.length; i++) prefixes.add(p.slice(0,i));
  }
  function parts(name) {
    build();
    const source = fold(name).trim();
    if (cache.has(source)) return cache.get(source);
    const tokens = source.match(/\p{Script=Han}|[a-z]+|\d+|[\p{Letter}]/gu) || [];
    const sur = (family[tokens[0]+tokens[1]] || family[tokens[0]] || '').split(' ');
    const groups = tokens.map((token,i) => {
      const sounds = new Set([sur[i], ...(dict.get(token)||[]), token].filter(Boolean));
      for (const p of sounds) if (p.includes('v')) sounds.add(p.replaceAll('v','u'));
      return [...sounds];
    });
    if (cache.size>=512) cache.clear();
    cache.set(source,groups);
    return groups;
  }
  function initials(name) {return parts(name).map(row=>Array.from(row[0])[0]).join('');}
  function match(name, q) { return matches(name,query(q),false); }
  function matches(name, needle, allowGaps) {
    if (!needle || query(name).includes(needle)) return true;
    // Each step consumes one character (or a Latin token) and a nonempty prefix
    // of any of its readings. Restarting at 0 also matches given names alone.
    let cursor = new Set([0]);
    for (const readings of parts(name)) {
      // The board can omit whole characters. Keep the portal's consecutive
      // matching separate so its candidate list never widens as a side effect.
      const next = allowGaps ? new Set(cursor) : new Set([0]);
      for (const position of cursor) for (const sound of readings) {
        for (let i=0; i<sound.length && sound[i]===needle[position+i]; i++) {
          if (position+i+1===needle.length) return true;
          next.add(position+i+1);
        }
      }
      cursor = next;
    }
    return false;
  }
  // Small spelling slips in full pinyin, including an adjacent transposition.
  function oneTypo(a,b) {
    if (a.length>b.length) return oneTypo(b,a);
    if (b.length-a.length>1) return false;
    let i=0;
    while (i<a.length && a[i]===b[i]) i++;
    if (a.length!==b.length) return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function searchNames(names, raw) {
    const needle=query(raw), hits=new Set(), near=new Set();
    const latin=/^[a-z]{3,}$/.test(needle);
    for (const name of names) {
      if (matches(name,needle,true)) {hits.add(name);continue}
      if (!latin || !/\p{Script=Han}/u.test(name)) continue;
      const spelling=parts(name).map(row=>row[0]).join('');
      if (spelling.includes(needle)) hits.add(name);
      else if (!hits.size && needle.length>=6 && oneTypo(needle,spelling)) near.add(name);
    }
    if (!hits.size && near.size) return {hits:near,approximate:true};
    return {hits,approximate:false};
  }
  // Prefer a short sequence of complete syllables. Also support abbreviated
  // syllables and a partial last syllable while the teacher is still typing.
  function split(word) {
    const dp = Array(word.length+1);
    dp[word.length]={cost:0,letters:''};
    for (let i=word.length-1;i>=0;i--) {
      for (let j=Math.min(word.length,i+6); j>i; j--) {
        const token=word.slice(i,j);
        const weight=tones.has(token)?10 : j===word.length && prefixes.has(token)?14 :
          token.length===1?16:Infinity;
        const cost=weight+dp[j].cost;
        if (cost<(dp[i]?.cost??Infinity)) dp[i]={cost,letters:word[i]+dp[j].letters};
      }
    }
    return dp[0].letters;
  }
  function hints(q) {
    build();
    const s = query(q);
    if (!s || s.length>60 || !/^[a-z]+$/.test(s)) return {initials:'',surname:''};
    // A single initial does not identify a surname. Do not turn 'lxs' into 李.
    for (let i=Math.min(12,s.length);i>=2;i--) {
      const py=s.slice(0,i), surname=surnames.get(py);
      if (!surname) continue;
      return {initials:initials(surname)+split(s.slice(i)),surname};
    }
    return {initials:split(s),surname:''};
  }
  return {match,initials,hints,searchNames};
})();
