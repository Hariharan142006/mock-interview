/**
 * Normalizes comma-separated skill strings into a deduplicated, trimmed list.
 */
export function parseSkillsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    const key = trimmed.toLowerCase();
    if (trimmed.length > 0 && !seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

const TW_COLOR_RE =
  /^(?:transparent|current|black|white|inherit|\[(?:#|rgb|hsl)|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-|$))/;

function getTailwindConflictGroup(token: string): string | null {
  const lastColon = token.lastIndexOf(':');
  const variant = lastColon >= 0 ? token.slice(0, lastColon + 1) : '';
  const base = (lastColon >= 0 ? token.slice(lastColon + 1) : token).replace(/^!/, '');
  if (!base) return null;

  let group: string | null = null;
  if (/^max-w-/.test(base)) group = 'max-w';
  else if (/^min-w-/.test(base)) group = 'min-w';
  else if (/^w-(?:\d|px|full|screen|min|max|fit|auto|\[)/.test(base)) group = 'w';
  else if (/^max-h-/.test(base)) group = 'max-h';
  else if (/^min-h-/.test(base)) group = 'min-h';
  else if (/^h-(?:\d|px|full|screen|min|max|fit|auto|\[)/.test(base)) group = 'h';
  else if (/^p-(?:\d|px|\[)/.test(base)) group = 'p';
  else if (/^px-(?:\d|px|\[)/.test(base)) group = 'px';
  else if (/^py-(?:\d|px|\[)/.test(base)) group = 'py';
  else if (/^pt-(?:\d|px|\[)/.test(base)) group = 'pt';
  else if (/^pr-(?:\d|px|\[)/.test(base)) group = 'pr';
  else if (/^pb-(?:\d|px|\[)/.test(base)) group = 'pb';
  else if (/^pl-(?:\d|px|\[)/.test(base)) group = 'pl';
  else if (/^-?m-(?:\d|px|auto|\[)/.test(base)) group = 'm';
  else if (/^-?mx-(?:\d|px|auto|\[)/.test(base)) group = 'mx';
  else if (/^-?my-(?:\d|px|auto|\[)/.test(base)) group = 'my';
  else if (/^rounded(?:-(?:none|sm|md|lg|xl|2xl|3xl|full|\[.*\]))?$/.test(base)) group = 'rounded';
  else if (/^text-(?:xs|sm|base|lg|xl|[2-9]xl|\[[\d.]+(?:px|rem|em)\])$/.test(base)) group = 'font-size';
  else if (/^text-(?:left|center|right|justify|start|end)$/.test(base)) group = 'text-align';
  else if (base.startsWith('text-') && TW_COLOR_RE.test(base.slice(5))) group = 'text-color';
  else if (base.startsWith('bg-') && TW_COLOR_RE.test(base.slice(3))) group = 'bg-color';
  else if (base.startsWith('border-') && TW_COLOR_RE.test(base.slice(7))) group = 'border-color';
  else if (/^shadow(?:-(?:2xs|xs|sm|md|lg|xl|2xl|inner|none|\[.*\]))?$/.test(base)) group = 'shadow';

  return group ? `${variant}${group}` : null;
}

/**
 * Joins class names, filtering falsy values and resolving conflicting Tailwind utilities cleanly.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  const result: string[] = [];
  const groupIndex = new Map<string, number>();

  for (const input of classes) {
    if (!input) continue;
    for (const raw of input.trim().split(/\s+/)) {
      if (!raw) continue;
      const group = getTailwindConflictGroup(raw);
      if (group) {
        const prevIdx = groupIndex.get(group);
        if (prevIdx !== undefined) {
          result[prevIdx] = '';
        }
        groupIndex.set(group, result.length);
      }
      result.push(raw);
    }
  }

  return result.filter(Boolean).join(' ');
}
