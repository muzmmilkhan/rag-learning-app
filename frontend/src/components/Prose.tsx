/** Lesson prose. The backend re-serialises it with an allow-list of tags and no attributes. */
export function Prose({ html, className = "" }: { html: string; className?: string }) {
  return <div className={`lesson-prose ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
