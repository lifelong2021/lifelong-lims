import React, { useRef } from 'react';

export function subtractMinutesFromTs(ts, mins = 15) {
  const raw = String(ts || '').trim();
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})$/);
  if (!m) return raw;
  const d = new Date(`${m[1]}T${m[2]}:${m[3]}:00`);
  if (Number.isNaN(d.getTime())) return raw;
  d.setMinutes(d.getMinutes() - mins);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function splitTimestamp(value, fallbackDate = '') {
  const raw = String(value || '').trim();
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?$/);
  if (m) {
    return { datePart: m[1], timePart: m[2] || '00:00' };
  }
  const timeOnly = raw.match(/(\d{2}:\d{2})/);
  return {
    datePart: fallbackDate || new Date().toISOString().slice(0, 10),
    timePart: timeOnly ? timeOnly[1] : ''
  };
}

export function MaskedTimeInput({
  value = '00:00',
  onChange,
  placeholder = 'HH:MM',
  testId,
  className = '',
  navAttr = false
}) {
  const inputRef = useRef(null);
  const displayVal = /^\d{2}:\d{2}$/.test(value) ? value : (value ? String(value).slice(0, 5) : '');

  const applyTime = (nextStr, nextCursor) => {
    onChange(nextStr);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el && typeof nextCursor === 'number') {
        try { el.setSelectionRange(nextCursor, nextCursor); } catch {}
      }
    });
  };

  const handleKeyDown = (e) => {
    const el = inputRef.current;
    if (!el) return;
    const base = /^\d{2}:\d{2}$/.test(displayVal) ? displayVal : '00:00';
    const chars = base.split('');
    let pos = el.selectionStart ?? 0;

    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      if (pos === 2) pos = 3;
      if (pos > 4) pos = 0;
      chars[pos] = e.key;
      let hh = Number(chars[0] + chars[1]);
      let mm = Number(chars[3] + chars[4]);
      if (hh > 23) {
        if (pos === 0) { chars[1] = '3'; hh = 23; }
        else { chars[0] = '2'; chars[1] = '3'; }
      }
      if (mm > 59) {
        chars[3] = '5';
        if (pos === 3) chars[4] = '9';
      }
      let nextPos = pos + 1;
      if (nextPos === 2) nextPos = 3;
      if (nextPos > 5) nextPos = 5;
      applyTime(chars.join(''), nextPos);
      return;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      let target = pos - 1;
      if (target === 2) target = 1;
      if (target < 0) target = 0;
      chars[target] = '0';
      applyTime(chars.join(''), target);
      return;
    }

    if (e.key === 'Delete') {
      e.preventDefault();
      let target = pos === 2 ? 3 : pos;
      if (target > 4) target = 4;
      chars[target] = '0';
      applyTime(chars.join(''), target);
      return;
    }

    if (e.key === 'ArrowLeft' && pos === 3) {
      e.preventDefault();
      requestAnimationFrame(() => {
        try { el.setSelectionRange(1, 1); } catch {}
      });
    } else if (e.key === 'ArrowRight' && pos === 1) {
      e.preventDefault();
      requestAnimationFrame(() => {
        try { el.setSelectionRange(3, 3); } catch {}
      });
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      maxLength={5}
      data-reg-nav={navAttr ? 'true' : undefined}
      data-testid={testId}
      value={displayVal}
      placeholder={placeholder}
      onKeyDown={handleKeyDown}
      onChange={() => {}}
      onClick={e => {
        if (e.target.selectionStart === 2) {
          try { e.target.setSelectionRange(3, 3); } catch {}
        }
      }}
      className={className}
      title="Type 4 digits (HH:MM) — colon stays fixed"
    />
  );
}

export default function TimestampMaskedInput({
  value = '',
  onChange,
  defaultDate = '',
  dateTestId,
  timeTestId,
  compact = false,
  navAttr = false,
  placeholderTime = 'HH:MM'
}) {
  const { datePart, timePart } = splitTimestamp(value, defaultDate);

  const updateParts = (nextDate, nextTime) => {
    const d = nextDate || defaultDate || new Date().toISOString().slice(0, 10);
    const t = nextTime || '00:00';
    onChange(`${d} ${t}`.trim());
  };

  return (
    <div className="flex items-center gap-1">
      <input
        type="date"
        data-reg-nav={navAttr ? 'true' : undefined}
        data-testid={dateTestId}
        value={datePart}
        onChange={e => updateParts(e.target.value, timePart || '00:00')}
        className={
          compact
            ? 'bg-white border border-slate-200 rounded px-1 py-0.5 text-[11px] font-mono text-slate-800 focus:outline-none focus:border-sky-500'
            : 'flex-1 min-w-0 border border-slate-300 rounded px-1.5 py-1.5 text-xs font-mono bg-white focus:outline-none focus:border-sky-500'
        }
      />
      <MaskedTimeInput
        value={timePart}
        onChange={nextT => updateParts(datePart, nextT)}
        placeholder={placeholderTime}
        testId={timeTestId}
        navAttr={navAttr}
        className={
          compact
            ? 'w-14 text-center bg-white border border-slate-200 rounded px-1 py-0.5 text-[11px] font-mono font-bold text-slate-900 focus:outline-none focus:border-sky-500'
            : 'w-16 text-center border border-slate-300 rounded px-1.5 py-1.5 text-xs font-mono font-bold bg-white focus:outline-none focus:border-sky-500'
        }
      />
    </div>
  );
}
