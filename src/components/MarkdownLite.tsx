import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-inherit">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-violet-100/80 text-violet-800 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

export const MarkdownLite: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const lines = content.split('\n');
  return (
    <div className={`space-y-1.5 leading-relaxed ${className}`}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={i} className="h-1" />;
        if (line.startsWith('## ')) {
          return (
            <h4 key={i} className="text-sm font-bold text-[#111322] pt-2 pb-0.5">
              {renderInline(line.slice(3))}
            </h4>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h3 key={i} className="text-base font-bold text-[#111322] pt-2 pb-0.5">
              {renderInline(line.slice(2))}
            </h3>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <div
              key={i}
              className="pl-3 border-l-2 border-amber-400 bg-amber-50/70 py-1.5 pr-2 rounded-r text-xs text-amber-900"
            >
              {renderInline(line.slice(2))}
            </div>
          );
        }
        if (/^[-•*]\s+/.test(line.trimStart())) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-[#6d3df5] mt-[2px] shrink-0">•</span>
              <span>{renderInline(line.trimStart().replace(/^[-•*]\s+/, ''))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line.trimStart())) {
          const m = line.trimStart().match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="font-mono text-xs font-semibold text-[#6d3df5] mt-[2px] shrink-0">
                {m?.[1]}
              </span>
              <span>{renderInline(m?.[2] ?? '')}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
};
