import React, { useMemo } from 'react';
import { parseHighlightedText, ClimbingStyleTag } from '../utils/climbingStyleUtils';

interface HighlightedNotesProps {
  text: string;
  activeStyles?: (ClimbingStyleTag | string)[];
  className?: string;
}

export const HighlightedNotes: React.FC<HighlightedNotesProps> = ({
  text,
  activeStyles,
  className = ''
}) => {
  const segments = useMemo(() => {
    return parseHighlightedText(text, activeStyles);
  }, [text, activeStyles]);

  if (!text) return null;

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.isUrl) {
          return (
            <a
              key={idx}
              href={seg.text}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-black underline hover:text-primary-dark break-all"
              onClick={(e) => e.stopPropagation()}
            >
              {seg.text}
            </a>
          );
        }

        if (seg.isStyle && seg.styleDef) {
          return (
            <mark
              key={idx}
              title={seg.styleDef.label}
              className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md font-bold text-[0.92em] border transition-all ${seg.styleDef.bgClass} ${seg.styleDef.textClass} ${seg.styleDef.borderClass}`}
              style={{ textDecoration: 'none' }}
            >
              {seg.text}
            </mark>
          );
        }

        return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
      })}
    </span>
  );
};


