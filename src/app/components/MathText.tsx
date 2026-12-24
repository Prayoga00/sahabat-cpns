import katex from "katex";
import { Fragment, useMemo } from "react";

interface MathTextProps {
  text: string;
  className?: string;
}

type Segment =
  | { type: "text"; value: string }
  | { type: "math"; value: string; displayMode: boolean };

function tokenizeMath(input: string): Segment[] {
  const segments: Segment[] = [];
  const pattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        value: input.slice(lastIndex, match.index),
      });
    }

    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({
        type: "math",
        value: token.slice(2, -2).trim(),
        displayMode: true,
      });
    } else {
      segments.push({
        type: "math",
        value: token.slice(1, -1).trim(),
        displayMode: false,
      });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: "text",
      value: input.slice(lastIndex),
    });
  }

  return segments;
}

export function MathText({ text, className }: MathTextProps) {
  const rendered = useMemo(() => {
    return tokenizeMath(text).map((segment, index) => {
      if (segment.type === "text") {
        return { key: index, text: segment.value, html: null };
      }

      const html = katex.renderToString(segment.value, {
        displayMode: segment.displayMode,
        throwOnError: false,
        strict: false,
      });

      return { key: index, text: null, html };
    });
  }, [text]);

  return (
    <span className={className}>
      {rendered.map((part) =>
        part.html !== null ? (
          <span
            key={part.key}
            className="inline-block align-middle [&_.katex]:text-[1em]"
            dangerouslySetInnerHTML={{ __html: part.html }}
          />
        ) : (
          <Fragment key={part.key}>{part.text}</Fragment>
        )
      )}
    </span>
  );
}
