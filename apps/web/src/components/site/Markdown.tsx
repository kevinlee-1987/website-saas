"use client";

import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";

// XSS-safe markdown rendering.
//
// react-markdown parses content to an AST and renders React elements — it does
// NOT use dangerouslySetInnerHTML, and any raw HTML embedded in the content is
// treated as plain text UNLESS you opt in with rehype-raw. We deliberately do
// NOT add rehype-raw, so `<script>`, `<img onerror>`, etc. in post content can
// never execute. Links are forced to safe rel/target.
const components: Components = {
  a: ({ children, href, ...rest }) => {
    const safe = typeof href === "string" && /^(https?:|mailto:|\/)/i.test(href) ? href : undefined;
    return (
      <a
        href={safe}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="text-brand underline underline-offset-2 hover:brightness-110"
        {...rest}
      >
        {children}
      </a>
    );
  },
  h1: ({ children }) => <h1 className="mt-8 text-2xl font-bold tracking-tight text-text">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-7 text-xl font-bold tracking-tight text-text">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-6 text-lg font-semibold text-text">{children}</h3>,
  p: ({ children }) => <p className="mt-4 leading-relaxed text-text-soft">{children}</p>,
  ul: ({ children }) => <ul className="mt-4 list-disc space-y-1 pl-6 text-text-soft">{children}</ul>,
  ol: ({ children }) => <ol className="mt-4 list-decimal space-y-1 pl-6 text-text-soft">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="mt-4 border-l-2 border-brand/50 pl-4 italic text-text-soft">{children}</blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-text">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface-2 p-4 text-sm text-text">
      {children}
    </pre>
  ),
  img: ({ src, alt }) => {
    const safe = typeof src === "string" && /^(https?:|\/)/i.test(src) ? src : undefined;
    if (!safe) return null;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={safe} alt={alt ?? ""} className="mt-4 rounded-xl border border-border" loading="lazy" />;
  },
  hr: () => <hr className="my-8 border-border" />,
};

export function Markdown({ content }: { content: string }) {
  return <ReactMarkdown components={components}>{content}</ReactMarkdown>;
}
