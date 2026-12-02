'use client';

import { useId, useState } from 'react';

export function parseChecklistItemName(name: string) {
  const trimmed = name.trim();
  const colon = trimmed.match(/^(.+?)\s*:\s*(.+)$/);
  if (colon) {
    return { label: colon[1].trim(), detail: colon[2].trim() };
  }

  const parentheses = trimmed.match(/^(.+?)\s+\(([^()]*)\)$/);
  if (parentheses && (parentheses[2].length >= 28 || parentheses[2].includes(','))) {
    return { label: parentheses[1].trim(), detail: parentheses[2].trim() };
  }

  const hyphen = trimmed.match(/^(.+?)\s+-\s+(.+)$/);
  if (hyphen && (hyphen[2].length >= 28 || hyphen[2].includes(','))) {
    return { label: hyphen[1].trim(), detail: hyphen[2].trim() };
  }

  return { label: trimmed, detail: '' };
}

export default function ChecklistItemLabel({ name }: { name: string }) {
  const [expanded, setExpanded] = useState(false);
  const tooltipId = useId();
  const { label, detail } = parseChecklistItemName(name);
  const tooltipText = detail || (label.length > 60 ? label : '');

  if (!tooltipText) {
    return (
      <span className="checklist-item-label-wrap" title={label}>
        <span className="checklist-item-label-text">{label}</span>
      </span>
    );
  }

  return (
    <span className="checklist-item-label-wrap">
      <button
        type="button"
        className="checklist-item-label"
        aria-label={detail ? `${label}. Keterangan: ${detail}` : label}
        aria-expanded={expanded}
        aria-controls={tooltipId}
        title={tooltipText}
        onClick={() => setExpanded((open) => !open)}
      >
        <span className="checklist-item-label-text">{label}</span>
      </button>
      <span
        id={tooltipId}
        className={`checklist-item-tooltip${expanded ? ' is-open' : ''}`}
        role="tooltip"
        aria-hidden={!expanded}
      >
        {tooltipText}
      </span>
    </span>
  );
}
