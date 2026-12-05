// Turns a plain-text job description into simple blocks (headings, bullet
// lists and paragraphs) so the job page can show real structure. It only
// regroups the text that is already there: nothing is added or reworded,
// and anything it can't classify stays a paragraph.

export type DescriptionBlock =
  | { type: "heading"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "paragraph"; text: string };

const BULLET = /^(?:[-*•·▪●◦–]|(\d{1,2})[.)])\s+(.+)$/;
const MARKDOWN_HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const BOLD_LINE = /^\*\*(.+?)\*\*:?$/;

/** Drop markdown emphasis markers that would otherwise show as symbols. */
function clean(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").trim();
}

/**
 * A short label-like line: "Key Responsibilities", "Requirements:".
 * `strict` (used inside a running paragraph) only accepts lines ending in a colon.
 */
export function isHeadingLine(line: string, strict = false): boolean {
  const text = line.trim();
  if (text.length < 3 || text.length > 60) return false;
  if (/[.!?,;]$/.test(text)) return false;
  const body = text.endsWith(":") ? text.slice(0, -1) : text;
  if (body.includes(":")) return false; // "Location: Pune" is a fact, not a heading
  const words = body.split(/\s+/);
  if (words.length > 7) return false;
  if (!/^[A-Z0-9]/.test(body)) return false;
  if (text.endsWith(":")) return true;
  if (strict) return false;
  // Title Case or ALL CAPS: most words start with a capital letter.
  const capitalised = words.filter((word) => /^[A-Z0-9&(]/.test(word)).length;
  return capitalised >= Math.ceil(words.length * 0.6);
}

export function parseDescription(raw: string | null | undefined): DescriptionBlock[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: DescriptionBlock[] = [];
  let paragraph: string[] = [];
  let list: { type: "list"; ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ type: "paragraph", text: clean(paragraph.join("\n")) });
    paragraph = [];
  };
  const flushList = () => {
    if (list && list.items.length > 0) blocks.push(list);
    list = null;
  };
  const nextContentLine = (from: number): string | null => {
    for (let index = from; index < lines.length; index += 1) {
      if (lines[index].trim()) return lines[index].trim();
    }
    return null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      flushParagraph();
      const ordered = bullet[1] !== undefined;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { type: "list", ordered, items: [] };
      }
      list.items.push(clean(bullet[2]));
      return;
    }

    const markdown = MARKDOWN_HEADING.exec(line) ?? BOLD_LINE.exec(line);
    // A heading needs something after it; a lone last line stays text.
    const hasMore = nextContentLine(index + 1) !== null;
    if ((markdown && hasMore) || (hasMore && isHeadingLine(line, paragraph.length > 0))) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", text: clean((markdown ? markdown[1] : line).replace(/:$/, "")) });
      return;
    }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();
  return blocks;
}
