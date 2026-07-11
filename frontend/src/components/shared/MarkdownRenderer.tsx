import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        table: ({ children }) => (
          <div className="overflow-x-auto my-4 rounded-xl border border-border/60 shadow-sm">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              {children}
            </table>
          </div>
        ),
        thead: ({ children }) => (
          <thead className="bg-muted text-muted-foreground font-semibold border-b border-border">
            {children}
          </thead>
        ),
        tbody: ({ children }) => (
          <tbody className="divide-y divide-border/60 bg-card">
            {children}
          </tbody>
        ),
        tr: ({ children }) => (
          <tr className="hover:bg-muted/30 transition-colors">
            {children}
          </tr>
        ),
        th: ({ children }) => (
          <th className="p-3 font-semibold text-xs uppercase tracking-wider text-[#1e293b]">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="p-3 text-foreground font-normal leading-relaxed">
            {children}
          </td>
        ),
        p: ({ children }) => (
          <p className="mb-2 last:mb-0 leading-relaxed">
            {children}
          </p>
        ),
        ul: ({ children }) => (
          <ul className="list-disc list-inside mb-3 space-y-1 pl-2">
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal list-inside mb-3 space-y-1 pl-2">
            {children}
          </ol>
        ),
        li: ({ children }) => (
          <li className="text-foreground">
            {children}
          </li>
        ),
        h1: ({ children }) => <h1 className="text-2xl font-bold my-4 text-foreground font-display">{children}</h1>,
        h2: ({ children }) => <h2 className="text-xl font-bold my-3 text-foreground font-display">{children}</h2>,
        h3: ({ children }) => <h3 className="text-lg font-bold my-2 text-[#1e293b] font-display">{children}</h3>,
        h4: ({ children }) => <h4 className="text-base font-semibold my-1 text-[#1e293b]">{children}</h4>,
        code: ({ children }) => (
          <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono text-primary border border-border">
            {children}
          </code>
        ),
        pre: ({ children }) => (
          <pre className="bg-muted p-4 rounded-xl overflow-x-auto text-xs font-mono text-foreground border border-border my-4 leading-relaxed whitespace-pre-wrap">
            {children}
          </pre>
        ),
        hr: () => (
          <hr className="my-6 border-t border-border/80" />
        ),
        strong: ({ children }) => (
          <strong className="font-bold text-[#1e293b]">
            {children}
          </strong>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
