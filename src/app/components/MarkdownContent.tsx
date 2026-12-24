import { Fragment, type ReactNode } from "react";
import { MathText } from "@/app/components/MathText";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface MarkdownContentProps {
  markdown: string;
  className?: string;
}

function parseSafeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.origin !== "null"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderInlineFormatting(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let keyIdx = 0;

  while (cursor < text.length) {
    // 0. KaTeX math: $$...$$ or $...$ (must precede italic _ / * so subscripts like $U_n$ aren't mangled)
    if (text.startsWith("$$", cursor)) {
      const end = text.indexOf("$$", cursor + 2);
      if (end > cursor + 2) {
        nodes.push(
          <Fragment key={keyIdx++}>
            <MathText text={text.slice(cursor, end + 2)} />
          </Fragment>
        );
        cursor = end + 2;
        continue;
      }
    }

    if (text[cursor] === "$") {
      const end = text.indexOf("$", cursor + 1);
      if (end > cursor + 1 && !text.slice(cursor + 1, end).includes("\n")) {
        nodes.push(
          <Fragment key={keyIdx++}>
            <MathText text={text.slice(cursor, end + 1)} />
          </Fragment>
        );
        cursor = end + 1;
        continue;
      }
    }

    // 1. Inline code: `...`
    if (text[cursor] === "`") {
      const end = text.indexOf("`", cursor + 1);
      if (end !== -1) {
        nodes.push(
          <code
            key={keyIdx++}
            className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
          >
            {text.slice(cursor + 1, end)}
          </code>
        );
        cursor = end + 1;
        continue;
      }
    }

    // 2. Bold (**...**), allowing nested inline formatting such as *italic* inside bold
    if (text.startsWith("**", cursor)) {
      const end = text.indexOf("**", cursor + 2);
      if (end > cursor + 2) {
        nodes.push(
          <strong key={keyIdx++} className="font-semibold text-foreground">
            {renderInlineFormatting(text.slice(cursor + 2, end))}
          </strong>
        );
        cursor = end + 2;
        continue;
      }
    }

    // 3. Strikethrough (~~...~~)
    if (text.startsWith("~~", cursor)) {
      const end = text.indexOf("~~", cursor + 2);
      if (end > cursor + 2) {
        nodes.push(
          <del key={keyIdx++} className="text-muted-foreground line-through">
            {renderInlineFormatting(text.slice(cursor + 2, end))}
          </del>
        );
        cursor = end + 2;
        continue;
      }
    }

    // 4. Italic (*...* or boundary-delimited _..._)
    if (text[cursor] === "*") {
      const end = text.indexOf("*", cursor + 1);
      if (end > cursor + 1 && !text.startsWith("**", cursor)) {
        nodes.push(
          <em
            key={keyIdx++}
            className="pr-[0.06em] italic text-foreground/95"
          >
            {renderInlineFormatting(text.slice(cursor + 1, end))}
          </em>
        );
        cursor = end + 1;
        continue;
      }
    }

    const prevChar = cursor > 0 ? text[cursor - 1]! : "";
    if (text[cursor] === "_" && !/\w/.test(prevChar)) {
      let end = text.indexOf("_", cursor + 1);
      while (end !== -1 && end + 1 < text.length && /\w/.test(text[end + 1]!)) {
        end = text.indexOf("_", end + 1);
      }
      if (end > cursor + 1) {
        nodes.push(
          <em
            key={keyIdx++}
            className="pr-[0.06em] italic text-foreground/95"
          >
            {renderInlineFormatting(text.slice(cursor + 1, end))}
          </em>
        );
        cursor = end + 1;
        continue;
      }
    }

    // 5. External Markdown link: [label](https://...)
    if (text[cursor] === "[") {
      const labelEnd = text.indexOf("]", cursor + 1);
      if (labelEnd > cursor + 1 && text[labelEnd + 1] === "(") {
        const urlEnd = text.indexOf(")", labelEnd + 2);
        if (urlEnd > labelEnd + 2) {
          const safeUrl = parseSafeExternalUrl(
            text.slice(labelEnd + 2, urlEnd)
          );
          if (safeUrl) {
            nodes.push(
              <a
                key={keyIdx++}
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:text-primary/80 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs"
              >
                {renderInlineFormatting(text.slice(cursor + 1, labelEnd))}
              </a>
            );
            cursor = urlEnd + 1;
            continue;
          }
        }
      }
    }

    // Advance until next potential formatting marker
    let nextSpecial = cursor + 1;
    while (nextSpecial < text.length) {
      const ch = text[nextSpecial]!;
      if (
        ch === "$" ||
        ch === "`" ||
        ch === "*" ||
        ch === "~" ||
        ch === "_" ||
        ch === "["
      ) {
        break;
      }
      nextSpecial++;
    }

    nodes.push(
      <Fragment key={keyIdx++}>
        <MathText text={text.slice(cursor, nextSpecial)} />
      </Fragment>
    );
    cursor = nextSpecial;
  }

  return nodes;
}

function splitTableRow(rowLine: string): string[] {
  return rowLine
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function renderCellContent(rawCell: string): ReactNode {
  const parts = rawCell.split(/<br\s*\/?>/gi);
  return parts.map((segment, idx) => (
    <Fragment key={idx}>
      {idx > 0 && <br />}
      {renderInlineFormatting(segment.trim())}
    </Fragment>
  ));
}

function isMarkdownTableBlock(lines: string[]): boolean {
  if (lines.length < 2) return false;
  const header = lines[0]?.trim() ?? "";
  const separator = lines[1]?.trim() ?? "";
  return (
    header.startsWith("|") &&
    header.endsWith("|") &&
    /^\|?[\s:|-]+\|[\s:|-]*$/.test(separator)
  );
}

export function MarkdownContent({ markdown, className }: MarkdownContentProps) {
  const blocks = markdown.trim().split(/\n\n+/);

  return (
    <div
      className={
        className ? `flex flex-col gap-3 ${className}` : "flex flex-col gap-3"
      }
    >
      {blocks.map((block, bIdx) => {
        const lines = block
          .split("\n")
          .map((l) => l.trimEnd())
          .filter((l) => l.length > 0);

        if (lines.length === 0) return null;

        // GFM Table support using shadcn Table
        if (isMarkdownTableBlock(lines)) {
          const headers = splitTableRow(lines[0]!);
          const bodyRows = lines.slice(2).map(splitTableRow);
          const stripCell = (raw: string) =>
            raw
              .replace(/\*\*|__|~~|`/g, "")
              .replace(/\\text\{([^}]*)\}/g, "$1")
              .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
              .replace(/[$\\]/g, "")
              .trim();

          const allRows = [headers, ...bodyRows];
          const colMaxLens = headers.map((_, cIdx) =>
            allRows.reduce((maxLen, row) => Math.max(maxLen, stripCell(row[cIdx] ?? "").length), 0),
          );
          const maxRowSum = allRows.reduce(
            (maxSum, row) =>
              Math.max(
                maxSum,
                headers.reduce((acc, _, cIdx) => acc + stripCell(row[cIdx] ?? "").length, 0),
              ),
            0,
          );
          const isCompactTable =
            headers.length <= 5 &&
            colMaxLens.every((len) => len <= 26) &&
            maxRowSum <= 80;
          const compactMinColClass =
            headers.length <= 2
              ? "min-w-[6.5rem]"
              : headers.length === 3
                ? "min-w-[5rem]"
                : "min-w-[4rem]";

          return (
            <div
              key={bIdx}
              tabIndex={0}
              role="region"
              aria-label="Tabel data"
              className={
                isCompactTable
                  ? "mx-auto my-1.5 w-fit max-w-full overflow-x-auto rounded-lg border border-border bg-card shadow-2xs"
                  : "mx-auto my-1.5 w-fit min-w-full max-w-full overflow-x-auto rounded-lg border border-border bg-card shadow-2xs"
              }
            >
              <Table className={isCompactTable ? "w-auto text-xs" : "w-full text-xs sm:text-[13px]"}>
                <TableHeader>
                  <TableRow className="border-b border-border bg-muted/60 hover:bg-muted/60">
                    {headers.map((h, hIdx) => {
                      const isCenteredCol = isCompactTable || (colMaxLens[hIdx] ?? 0) <= 16;
                      return (
                        <TableHead
                          key={hIdx}
                          scope="col"
                          className={`h-auto whitespace-normal border-r border-border px-3 py-1.5 align-middle text-xs font-semibold text-foreground last:border-r-0 ${
                            isCompactTable ? compactMinColClass : isCenteredCol ? "min-w-[4rem]" : "min-w-[8rem]"
                          } ${isCenteredCol ? "text-center" : "text-left"}`}
                        >
                          {renderCellContent(h)}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                </TableHeader>
                <TableBody className="[&_tr:last-child]:border-b-0">
                  {bodyRows.map((row, rIdx) => (
                    <TableRow key={rIdx} className="border-b border-border/80 transition-colors hover:bg-muted/30">
                      {headers.map((_, cIdx) => {
                        const isCenteredCol = isCompactTable || (colMaxLens[cIdx] ?? 0) <= 16;
                        return (
                          <TableCell
                            key={cIdx}
                            className={`whitespace-normal border-r border-border/80 px-3 py-1.5 text-xs text-foreground/90 last:border-r-0 ${
                              isCompactTable
                                ? `${compactMinColClass} text-center align-middle font-medium leading-snug tabular-nums`
                                : isCenteredCol
                                  ? "min-w-[4rem] text-center align-middle font-medium leading-snug tabular-nums"
                                  : "min-w-[8rem] text-left align-top leading-relaxed sm:text-[13px]"
                            }`}
                          >
                            {renderCellContent(row[cIdx] ?? "")}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          );
        }

        // Blockquote callout
        if (lines.every((l) => l.trimStart().startsWith("> "))) {
          return (
            <blockquote
              key={bIdx}
              className="rounded-r-xl border-l-4 border-primary bg-muted/40 px-4 py-2.5 text-sm leading-relaxed text-foreground/90"
            >
              {lines.map((line, lIdx) => (
                <p key={lIdx}>{renderInlineFormatting(line.trim().slice(2))}</p>
              ))}
            </blockquote>
          );
        }

        // Entire bullet list
        const isBulletList = lines.every((l) => /^[-*]\s+/.test(l.trim()));
        if (isBulletList) {
          return (
            <ul
              key={bIdx}
              className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-foreground/90"
            >
              {lines.map((line, lIdx) => (
                <li key={lIdx}>
                  {renderInlineFormatting(line.trim().replace(/^[-*]\s+/, ""))}
                </li>
              ))}
            </ul>
          );
        }

        // Entire numbered list
        const isOrderedList = lines.every((l) => /^\d+\.\s+/.test(l.trim()));
        if (isOrderedList) {
          return (
            <ol
              key={bIdx}
              className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed text-foreground/90"
            >
              {lines.map((line, lIdx) => (
                <li key={lIdx}>
                  {renderInlineFormatting(line.trim().replace(/^\d+\.\s+/, ""))}
                </li>
              ))}
            </ol>
          );
        }

        // Mixed lines / headings / paragraphs
        return (
          <div key={bIdx} className="flex flex-col gap-2">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trim();
              if (line.startsWith("#### ")) {
                return (
                  <h5
                    key={lIdx}
                    className="pt-1 font-heading text-xs font-bold uppercase tracking-wide text-primary"
                  >
                    {renderInlineFormatting(line.slice(5))}
                  </h5>
                );
              }
              if (line.startsWith("### ")) {
                return (
                  <h4
                    key={lIdx}
                    className="pt-1.5 font-heading text-sm font-bold text-foreground"
                  >
                    {renderInlineFormatting(line.slice(4))}
                  </h4>
                );
              }
              if (line.startsWith("## ") || line.startsWith("# ")) {
                return (
                  <h3
                    key={lIdx}
                    className="pt-2 font-heading text-base font-extrabold text-foreground"
                  >
                    {renderInlineFormatting(line.replace(/^#{1,2}\s+/, ""))}
                  </h3>
                );
              }
              if (/^[-*]\s+/.test(line)) {
                return (
                  <div
                    key={lIdx}
                    className="flex items-start gap-2 pl-1 text-sm leading-relaxed text-foreground/90"
                  >
                    <span
                      className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    <span>
                      {renderInlineFormatting(line.replace(/^[-*]\s+/, ""))}
                    </span>
                  </div>
                );
              }
              return (
                <p
                  key={lIdx}
                  className="text-sm leading-relaxed text-foreground/90"
                >
                  {renderInlineFormatting(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
