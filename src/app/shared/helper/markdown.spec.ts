import {markdownToHtml} from "./markdown";

describe('markdownToHtml', () => {
  it('wraps plain text in a paragraph', () => {
    expect(markdownToHtml('The fediseer is a service for the fediverse.')).toBe(
      '<p>The fediseer is a service for the fediverse.</p>',
    );
  });

  it('joins hard wrapped lines of one paragraph with a space', () => {
    expect(markdownToHtml('One sentence\nthat was wrapped.\n\nSecond paragraph.')).toBe(
      '<p>One sentence that was wrapped.</p><p>Second paragraph.</p>',
    );
  });

  it('renders the inline markup the answers use', () => {
    expect(markdownToHtml('This is **bold** and `code`.')).toBe(
      '<p>This is <strong>bold</strong> and <code>code</code>.</p>',
    );
    expect(markdownToHtml('See [the devlog](https://dbzer0.com/blog/x).')).toBe(
      '<p>See <a href="https://dbzer0.com/blog/x" target="_blank" rel="noopener noreferrer">the devlog</a>.</p>',
    );
  });

  it('renders a bullet block as a list', () => {
    expect(markdownToHtml('* `OPEN`: anyone\n* `PRIVATE`: nobody')).toBe(
      '<ul><li><code>OPEN</code>: anyone</li><li><code>PRIVATE</code>: nobody</li></ul>',
    );
  });

  it('escapes html before adding its own tags', () => {
    expect(markdownToHtml('<script>alert(1)</script>')).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
    expect(markdownToHtml('5 < 6 & 7 > 2')).toBe('<p>5 &lt; 6 &amp; 7 &gt; 2</p>');
  });

  it('leaves links it cannot trust as text', () => {
    const html = markdownToHtml('[click](javascript:alert(1))');
    expect(html).toBe('<p>[click](javascript:alert(1))</p>');
    expect(html).not.toContain('<a');
  });

  it('ignores empty input', () => {
    expect(markdownToHtml('')).toBe('');
    expect(markdownToHtml('   \n\n  ')).toBe('');
  });
});
