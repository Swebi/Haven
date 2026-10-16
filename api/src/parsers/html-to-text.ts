import { convert } from 'html-to-text';

// Zero-width space, non-joiner and joiner (U+200B..U+200D).
const ZERO_WIDTH = new RegExp(
  `[${String.fromCharCode(0x200b)}-${String.fromCharCode(0x200d)}]`,
  'g',
);

/** Collapse every run of whitespace (including non-breaking spaces) into one space. */
export function collapseWhitespace(text: string): string {
  // \s already covers NBSP and BOM; zero-width spaces/joiners are stripped separately.
  return text.replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
}

/** HTML email body -> plain, whitespace-collapsed text. Links and images are dropped. */
export function htmlToText(html: string): string {
  const text = convert(html, {
    wordwrap: false,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' },
      { selector: 'style', format: 'skip' },
      { selector: 'script', format: 'skip' },
      { selector: 'head', format: 'skip' },
    ],
  });
  return collapseWhitespace(text);
}
