// The agenda is the current read-only snapshot. A draft remains the teacher's editable copy.
const Sync = (() => {
  'use strict';
  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const nameKey = value => clean(value).normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const slot = row => {
    const name = nameKey(row.name);
    return name && Number.isFinite(row.start) ? name + '|' + Math.floor(row.start / 60000) : '';
  };
  const sameLesson = (event, other) => {
    if (event.key && event.key === other.eventKey) return true;
    const id = slot(event);
    return !!id && id === slot(other);
  };
  function make(state, event) {
    if (!event?.key || event.skipped || event.cancelled || event.missing ||
        !Number.isFinite(event.start) || !Number.isInteger(event.minutes) || event.minutes <= 0) return null;
    if (state.drafts.some(item => sameLesson(event, item)) ||
        state.history?.some(item => sameLesson(event, item))) return null;
    const draft = blankDraft({
      name: clean(event.name), start: event.start, minutes: event.minutes, eventKey: event.key
    });
    if(event.source==='manual'){
      const ref=state.history?.find(r=>nameKey(r.name)===nameKey(event.name)&&(!event.course||r.course===event.course)&&r.start<event.start);
      draft.student=event.student||'';
      draft.course=event.course||ref?.course||'';
      draft.progress=ref?.progress||'';
      if(typeof completeProjectType==='function')completeProjectType(draft)
    }
    state.drafts.push(draft);
    return draft;
  }
  function describe(before, after) {
    if (after.missing) return '日历未见该约课，待确认';
    if (after.cancelled) return '约课已取消，待确认';
    if (before.missing || before.cancelled) return '约课已恢复，待确认';
    if (nameKey(after.name) !== nameKey(before.name)) return '学生变更待确认';
    if (after.start !== before.start) return '改期待确认';
    if (after.minutes !== before.minutes) return '时长变更待确认';
    if (after.title !== before.title) return '约课标题变更待确认';
    return '';
  }
  function merge(state, events, {from, to, source, auto = false, now = Date.now()}) {
    if (!Array.isArray(events) || !['file','google'].includes(source) ||
        !Number.isFinite(from) || !Number.isFinite(to) || from >= to) throw new Error('日历来源或时间范围无效。');
    const stats = {added:0, changed:0, created:0, missing:0, conflicts:0};
    const prior = new Map(state.events.map(e => [e.key, e]));
    const oldSlots = new Set(state.events.map(slot).filter(Boolean));
    const incoming = new Map(), candidates = [];
    let incomplete = !!events.warnings?.length;
    for (const item of events) {
      if (!item || typeof item.key !== 'string' || !item.key.trim()) { incomplete = true; continue; }
      const key = source + ':' + item.key;
      const old = prior.get(key), cancelled = !!item.cancelled;
      const start = item.start ?? (cancelled ? old?.start : undefined);
      const minutes = item.minutes || (cancelled ? old?.minutes || 0 : 0);
      if (!Number.isFinite(start) || (!cancelled && (!Number.isInteger(minutes) || minutes <= 0))) {
        incomplete = true; continue;
      }
      if (start < from || start >= to) continue;
      const event = {
        key, source, start, minutes, cancelled,
        name: clean(item.name || (cancelled && old?.name) || ''),
        title: clean(item.title || (cancelled && old?.title) || '')
          .replace(/https?:\/\/\S+|\S+@\S+/gi,'').trim().slice(0, 200)
      };
      if (old?.skipped) event.skipped = true;
      incoming.set(key, event);
    }
    const notify = (before, after) => {
      const issue = describe(before, after);
      if (!issue) return;
      for (const draft of state.drafts) {
        if (draft.eventKey !== before.key || draft.status !== 'draft') continue;
        // Never overwrite a lesson date, name, teacher, assignment, or a submission lock.
        draft.issue = issue;
        draft.updated = now;
        stats.conflicts++;
      }
    };
    for (const [key, before] of prior) {
      if (before.source !== source || before.start < from || before.start >= to) continue;
      if (incomplete || incoming.has(key) || before.missing || before.cancelled) continue;
      const after = {...before, missing:true};
      prior.set(key, after);
      notify(before, after);
      stats.missing++;
    }
    for (const [key, event] of incoming) {
      const previous = prior.get(key);
      prior.set(key, event);
      if (previous) {
        if (previous.start !== event.start || event.minutes !== previous.minutes ||
            event.name !== previous.name || event.title !== previous.title ||
            !!previous.cancelled !== event.cancelled || previous.missing) {
          stats.changed++;
          notify(previous, event);
        }
        continue;
      }
      stats.added++;
      // Only a genuinely new, named appointment can trigger automatic draft creation.
      // Existing appointments without a draft may have been deliberately dismissed.
      if (auto && event.name && !event.cancelled && !oldSlots.has(slot(event))) candidates.push(event);
    }
    state.events = [...prior.values()].sort((a, b) => a.start - b.start || a.key.localeCompare(b.key));
    for (const event of candidates) if (make(state, event)) stats.created++;
    return stats;
  }
  return {merge, make, sameLesson};
})();
