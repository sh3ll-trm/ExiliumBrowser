import createDOMPurify from "dompurify";
const ALLOWED_TAGS = [
    "a",
    "article",
    "blockquote",
    "br",
    "code",
    "div",
    "em",
    "figcaption",
    "figure",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "li",
    "ol",
    "p",
    "pre",
    "section",
    "span",
    "strong",
    "sub",
    "sup",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "ul"
];
const ALLOWED_ATTR = ["href", "title", "colspan", "rowspan"];
export function sanitizeReaderHtml(windowLike, html) {
    const purifier = createDOMPurify(windowLike);
    purifier.addHook("afterSanitizeAttributes", (element) => {
        if (element.tagName === "A") {
            element.setAttribute("rel", "noreferrer noopener");
        }
    });
    return purifier.sanitize(html.slice(0, 250000), {
        ALLOWED_TAGS,
        ALLOWED_ATTR,
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false,
        ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
        RETURN_TRUSTED_TYPE: false
    });
}
