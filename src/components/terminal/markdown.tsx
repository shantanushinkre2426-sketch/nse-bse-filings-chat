'use client';

import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Minimal Markdown renderer for AI output.
 *
 * A full Markdown pipeline is ~40kB for content we control the shape of: the
 * model is instructed to emit headings, bullets, bold and paragraphs, so this
 * handles exactly that and escapes everything else. Nothing here can inject
 * HTML — text is rendered as React children, never as `dangerouslySetInnerHTML`.
 */

type Inline = { text: string; bold?: boolean; italic?: boolean; code?: boolean };

/** Split a line into bold / italic / code runs. */
function parseInline(line: string): Inline[] {
  const tokens: Inline[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let cursor = 0;

  for (const match of line.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ text: line.slice(cursor, index) });

    const token = match[0];
    if (token.startsWith('**')) tokens.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith('`')) tokens.push({ text: token.slice(1, -1), code: true });
    else tokens.push({ text: token.slice(1, -1), italic: true });

    cursor = index + token.length;
  }

  if (cursor < line.length) tokens.push({ text: line.slice(cursor) });
  return tokens;
}

function InlineRun({ tokens }: { tokens: Inline[] }) {
  return (
    <>
      {tokens.map((token, i) => {
        if (token.code) {
          return (
            <code key={i} className="rounded-sm bg-muted px-1 font-mono text-[11px]">
              {token.text}
            </code>
          );
        }
        if (token.bold) {
          return (
            <strong key={i} className="font-semibold text-foreground">
              {token.text}
            </strong>
          );
        }
        if (token.italic) {
          return (
            <em key={i} className="text-muted-foreground">
              {token.text}
            </em>
          );
        }
        return <React.Fragment key={i}>{token.text}</React.Fragment>;
      })}
    </>
  );
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const blocks = React.useMemo(() => {
    const lines = content.split('\n');
    const out: React.ReactNode[] = [];
    let bullets: string[] = [];

    const flushBullets = (key: string) => {
      if (bullets.length === 0) return;
      out.push(
        <ul key={key} className="my-1.5 space-y-1 pl-3.5">
          {bullets.map((item, i) => (
            <li key={i} className="relative text-xs leading-relaxed text-foreground/85">
              <span className="absolute -left-3 text-muted-foreground">·</span>
              <InlineRun tokens={parseInline(item)} />
            </li>
          ))}
        </ul>,
      );
      bullets = [];
    };

    lines.forEach((raw, index) => {
      const line = raw.trimEnd();

      if (/^\s*[-*]\s+/.test(line)) {
        bullets.push(line.replace(/^\s*[-*]\s+/, ''));
        return;
      }
      flushBullets(`ul-${index}`);

      if (line.trim() === '') return;

      if (line.startsWith('---')) {
        out.push(<hr key={index} className="my-2.5 border-border" />);
        return;
      }

      const heading = /^(#{1,4})\s+(.*)$/.exec(line);
      if (heading) {
        const level = heading[1].length;
        out.push(
          <p
            key={index}
            className={cn(
              'mb-1 mt-3 first:mt-0',
              level <= 2
                ? 'label-eyebrow'
                : 'text-xs font-semibold tracking-tight text-foreground',
            )}
          >
            <InlineRun tokens={parseInline(heading[2])} />
          </p>,
        );
        return;
      }

      out.push(
        <p key={index} className="my-1.5 text-xs leading-relaxed text-foreground/85">
          <InlineRun tokens={parseInline(line)} />
        </p>,
      );
    });

    flushBullets('ul-final');
    return out;
  }, [content]);

  return <div className={cn('space-y-0', className)}>{blocks}</div>;
}
