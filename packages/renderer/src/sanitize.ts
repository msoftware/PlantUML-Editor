import DOMPurify from 'dompurify';

let hooked = false;

/** NF-11: SVG vor dem Einfügen ins DOM bereinigen (keine Skripte, Event-Handler, javascript:-Links). */
export function sanitizeSvg(svg: string): string {
  if (!hooked) {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName?.toLowerCase() === 'a') {
        node.setAttribute('rel', 'noopener noreferrer');
        node.setAttribute('target', '_blank');
        const href = node.getAttribute('href') ?? node.getAttribute('xlink:href') ?? '';
        if (!/^(https?:|mailto:|#)/i.test(href.trim())) {
          node.removeAttribute('href');
          node.removeAttribute('xlink:href');
        }
      }
    });
    hooked = true;
  }
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    ADD_ATTR: ['target'],
    ALLOW_DATA_ATTR: true,
  });
}
