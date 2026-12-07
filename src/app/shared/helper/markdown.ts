const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const INLINE_CODE = /`([^`]+)`/g;
const BOLD = /\*\*([^*]+)\*\*/g;
const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, character => ESCAPES[character]);
}

function inline(text: string): string {
  // Escaping happens first, so everything added below is the only markup in the result.
  return escapeHtml(text)
    .replace(INLINE_CODE, '<code>$1</code>')
    .replace(BOLD, '<strong>$1</strong>')
    .replace(LINK, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

/**
 * The api serves the FAQ answers as markdown. Only the subset those answers use is handled:
 * paragraphs, "* " bullets, **bold**, `code` and [text](https://url) links. A block is a list
 * when every one of its lines starts with "* ", otherwise its lines are joined into one
 * paragraph, because the answers are hard wrapped.
 *
 * The caller binds the result with [innerHTML], which Angular sanitises.
 */
export function markdownToHtml(markdown: string): string {
  const blocks = markdown.trim().split(/\n{2,}/);
  const html: string[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    if (lines.length === 0) {
      continue;
    }

    if (lines.every(line => line.startsWith('* '))) {
      html.push(`<ul>${lines.map(line => `<li>${inline(line.slice(2))}</li>`).join('')}</ul>`);
      continue;
    }

    html.push(`<p>${inline(lines.join(' '))}</p>`);
  }

  return html.join('');
}
