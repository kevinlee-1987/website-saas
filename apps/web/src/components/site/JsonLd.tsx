// Structured data (schema.org) injection. dangerouslySetInnerHTML is the ONLY
// correct way to emit a JSON-LD <script>, but the payload is JSON we control:
// JSON.stringify produces valid JSON, and we additionally escape "<" so a string
// value containing "</script>" can never break out of the script element (the
// classic JSON-in-HTML XSS). No user HTML is rendered here.
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
