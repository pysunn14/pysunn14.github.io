import { useSyncExternalStore, type MouseEvent } from "react";
import { PAPER_CATEGORIES, PAPER_FILTERS, paperFilter, paperFilterHref, filterPapers } from "@/lib/paper-categories.mjs";

type Category = typeof PAPER_CATEGORIES[number];
type Paper = {
  id: string;
  category: Category;
  topic: string;
  venue: string;
  title: string;
  authors: string;
  publishedAt: string;
  paperUrl: string;
  codeUrl: string;
};

function subscribeToLocation(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

const currentSearch = () => window.location.search;
const serverSearch = () => "";
function navigate(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  if (event.currentTarget.href === window.location.href) return;
  window.history.pushState(null, "", event.currentTarget.href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

const linkClass = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-sky-700 dark:hover:text-sky-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 dark:focus-visible:outline-sky-400 active:text-muted-foreground";

export default function PaperList({ papers }: { papers: Paper[] }) {
  const search = useSyncExternalStore(subscribeToLocation, currentSearch, serverSearch);
  const category = paperFilter(search);
  const items = filterPapers(papers, category) as Paper[];

  return (
    <section id="papers" className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Papers <span className="ml-1 rounded-md border border-border bg-card px-2 py-1 text-sm font-medium text-muted-foreground">논문 {items.length}개</span></h1>
        <p className="mt-3 text-sm text-muted-foreground">관심있게 읽는 논문 저장용입니다.</p>
      </header>
      <nav aria-label="논문 카테고리" className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border">
        {PAPER_FILTERS.map(filter => <a key={filter} href={paperFilterHref(filter)} onClick={navigate}
          aria-current={category === filter ? "page" : undefined}
          className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 text-sm font-medium transition-colors focus-visible:rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 dark:focus-visible:outline-sky-400 ${category === filter ? "border-sky-700 text-sky-700 dark:border-sky-400 dark:text-sky-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
          {filter}<span className="text-xs tabular-nums text-muted-foreground">{filterPapers(papers, filter).length}</span>
        </a>)}
      </nav>
      <div className="flex flex-col gap-6">
        {items.map(paper => (
          <article className="border-y border-border py-6" key={paper.id}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="break-words">{paper.category} · {paper.topic}</span><span>{paper.venue || paper.publishedAt}</span>
            </div>
            <h2 className="text-xl font-semibold leading-snug [overflow-wrap:anywhere]">
              <a href={paper.paperUrl} target="_blank" rel="noopener noreferrer"
                className="transition-colors hover:text-sky-700 dark:hover:text-sky-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 dark:focus-visible:outline-sky-400 active:text-muted-foreground">{paper.title}</a>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground">{paper.authors}</p>
            <div className="mt-4 flex items-center gap-6 text-sm">
              <a className={linkClass} href={paper.paperUrl} target="_blank" rel="noopener noreferrer">Paper ↗</a>
              {paper.codeUrl && <a className={linkClass} href={paper.codeUrl} target="_blank" rel="noopener noreferrer">Code ↗</a>}
            </div>
          </article>
        ))}
        {items.length === 0 && <p className="rounded-xl border border-border px-4 py-10 text-center text-sm text-muted-foreground" role="status">아직 {category === "All" ? "" : `${category} `}논문이 없습니다.</p>}
      </div>
    </section>
  );
}
