import type { ReactNode } from "react";

/**
 * Plain-text page body as typed in the admin: a blank line starts a new block,
 * "## " makes a subheading and lines starting "- " make a list. Text is never
 * parsed as HTML, so an admin cannot inject markup into the storefront.
 */
export function PageBody({ text }: { text: string }) {
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="page-body">
      {blocks.map((block, index) => {
        if (block.startsWith("## ")) return <h2 key={index}>{block.slice(3).trim()}</h2>;
        const lines = block.split("\n");
        if (lines.every((line) => line.trimStart().startsWith("- "))) {
          return <ul key={index}>{lines.map((line, at) => <li key={at}>{line.trimStart().slice(2)}</li>)}</ul>;
        }
        return <p key={index}>{lines.reduce<ReactNode[]>((all, line, at) => (at ? [...all, <br key={at} />, line] : [line]), [])}</p>;
      })}
    </div>
  );
}
