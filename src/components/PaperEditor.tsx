import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { PAPER_CATEGORIES, paperCategory } from "@/lib/paper-categories.mjs";

type Draft = {
  sourceUrl: string; title: string; authors: string; topic: string; category: typeof PAPER_CATEGORIES[number]; venue: string;
  publishedAt: string; paperUrl: string; codeUrl: string;
};
const EMPTY: Draft = { sourceUrl: "", title: "", authors: "", topic: "", category: "Other", venue: "", publishedAt: "", paperUrl: "", codeUrl: "" };
const fieldClass = "w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/50";
const actionClass = "min-h-11 shrink-0 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-80 disabled:opacity-50";
const fields: { key: keyof Omit<Draft, "sourceUrl" | "category">; label: string; placeholder?: string; required?: boolean; max: number }[] = [
  { key: "title", label: "논문 제목", required: true, max: 600 },
  { key: "authors", label: "저자", required: true, max: 4000 },
  { key: "topic", label: "연구 주제", required: true, max: 120, placeholder: "예: Attention Kernels" },
  { key: "venue", label: "학회 / 저널 (선택)", max: 250, placeholder: "예: ICML 2026" },
  { key: "publishedAt", label: "공개일 (선택)", max: 10, placeholder: "YYYY-MM-DD" },
  { key: "paperUrl", label: "논문 링크 (선택)", max: 1500, placeholder: "기본값: 원본 링크" },
  { key: "codeUrl", label: "코드 링크 (선택)", max: 1500, placeholder: "https://github.com/..." },
];

export default function PaperEditor({ remote = false }: { remote?: boolean }) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [lookupInput, setLookupInput] = useState("");
  const [showDraft, setShowDraft] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [venueEvidence, setVenueEvidence] = useState("");
  const [busy, setBusy] = useState<"lookup" | "save" | null>(null);
  const [saved, setSaved] = useState(false);
  const [lookupCooldown, setLookupCooldown] = useState(false);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (cooldownTimer.current) clearTimeout(cooldownTimer.current); }, []);

  function update(key: keyof Draft, value: string) {
    setDraft(current => ({ ...current, [key]: key === "category" ? paperCategory(value) : value }));
    if (key === "venue") setVenueEvidence("");
    setSaveMessage("");
  }

  async function lookup(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || lookupCooldown) return;
    setBusy("lookup");
    setLookupCooldown(true);
    setLookupMessage("");
    setSaveMessage("");
    setSaved(false);
    try {
      const response = await fetch("/api/papers/lookup", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl: lookupInput }) });
      const result = await response.json() as Draft & { error?: string; venueEvidence?: string };
      if (!response.ok) throw new Error(result.error || "조회에 실패했습니다.");
      setDraft(Object.fromEntries(Object.keys(EMPTY).map(key => [key, result[key as keyof Draft] || (key === "category" ? "Other" : "")])) as Draft);
      setVenueEvidence(result.venueEvidence || "");
      setShowDraft(true);
      setLookupMessage("조회 완료. 확인 후 등록하면 돼요.");
    } catch (error) {
      setLookupMessage(error instanceof Error ? error.message : "조회에 실패했습니다.");
      // Preserve a draft the user has already edited when a subsequent lookup fails.
      if (!showDraft) {
        setDraft({ ...EMPTY, sourceUrl: lookupInput });
        setShowDraft(true);
      }
    } finally {
      setBusy(null);
      cooldownTimer.current = setTimeout(() => setLookupCooldown(false), 3000);
    }
  }

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setSaveMessage("");
    try {
      const response = await fetch(remote ? "/api/papers/write" : "/__local/papers/write", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      const result = await response.json() as { key?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "저장하지 못했습니다.");
      setSaved(true);
      setSaveMessage(remote ? "GitHub 저장 완료. 배포 후 Papers에 공개됩니다." : "로컬 파일 저장 완료.");
    } catch (error) { setSaveMessage(error instanceof Error ? error.message : "저장하지 못했습니다."); }
    finally { setBusy(null); }
  }

  return (
    <main className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <a className="text-sm text-muted-foreground hover:text-foreground" href="/papers">← Papers</a>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight">Add paper</h1>
          <p className="mt-2 text-sm text-muted-foreground">논문 링크에서 정보를 불러오고 읽기 목록에 추가하세요.</p>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{remote ? "작성자 전용" : "로컬 전용"}</span>
      </header>
      <form onSubmit={lookup} className="space-y-3">
        <label className="block text-sm font-medium" htmlFor="paper-link">arXiv 또는 DOI 링크</label>
        <div className="flex flex-wrap gap-3 sm:flex-nowrap">
          <input id="paper-link" className={fieldClass} value={lookupInput} onChange={e => setLookupInput(e.target.value)}
            placeholder="https://arxiv.org/abs/2602.06036" maxLength={1000} required disabled={busy !== null} />
          <button className={actionClass} type="submit" disabled={busy !== null || lookupCooldown}>{busy === "lookup" ? "조회 중…" : "정보 불러오기"}</button>
          {!showDraft && <button className="min-h-11 rounded-lg border border-border px-3 text-sm" type="button" disabled={busy !== null}
            onClick={() => { setDraft({ ...EMPTY, sourceUrl: lookupInput }); setShowDraft(true); }}>직접 입력</button>}
        </div>
        <p role="status" className="text-sm text-muted-foreground">{lookupMessage}</p>
      </form>
      {showDraft && <form onSubmit={save} className="grid gap-8 lg:grid-cols-2">
        <fieldset disabled={busy !== null || saved} className="min-w-0 space-y-4">
          <h2 className="text-lg font-semibold">논문 정보</h2>
          <label className="block">
            <span className="mb-2 block text-sm font-medium">원본 식별 링크</span>
            <input className={fieldClass} value={draft.sourceUrl} onChange={e => update("sourceUrl", e.target.value)}
              placeholder="arXiv 또는 DOI 링크" required maxLength={1000} />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium">카테고리</span>
            <select className={fieldClass} value={draft.category} onChange={e => update("category", e.target.value)}>
              {PAPER_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          {fields.map(({ key, label, placeholder, required, max }) => <label key={key} className="block">
            <span className="mb-2 block text-sm font-medium">{label}</span>
            <input className={fieldClass} value={draft[key]} onChange={e => update(key, e.target.value)} placeholder={placeholder} required={required} maxLength={max} />
            {key === "venue" && venueEvidence && <span className="mt-1 block text-xs text-muted-foreground">출처: {venueEvidence}</span>}
            {key === "codeUrl" && draft.codeUrl && <span className="mt-1 block text-xs text-muted-foreground">논문에 명시된 코드 후보인지 확인해 주세요.</span>}
          </label>)}
        </fieldset>
        <div className="order-first min-w-0 space-y-4 lg:order-none">
          <h2 className="text-lg font-semibold">미리보기</h2>
          <article className="border-y border-border py-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 break-words text-xs text-muted-foreground"><span>{draft.category} · {draft.topic || "주제"}</span><span>{draft.venue || draft.publishedAt}</span></div>
            <h3 className="text-xl font-semibold leading-snug [overflow-wrap:anywhere]">{draft.title || "논문 제목"}</h3>
            <p className="mt-3 break-words text-sm text-muted-foreground">{draft.authors || "저자"}</p>
            <div className="mt-4 flex gap-6 text-sm underline underline-offset-4"><span>Paper ↗</span>{draft.codeUrl && <span>Code ↗</span>}</div>
          </article>
          <p className="text-sm text-muted-foreground">학회와 코드 링크를 확인한 뒤 등록하세요. 아래 또는 옆 입력란에서 수정할 수 있어요.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button className={actionClass} disabled={busy !== null || saved} type="submit">{busy === "save" ? "저장 중…" : remote ? "논문 등록" : "파일 저장"}</button>
            {saved && <a href="/papers" className="text-sm underline underline-offset-4">Papers 보기</a>}
          </div>
          <p role="status" className="text-sm text-muted-foreground">{saveMessage}</p>
        </div>
      </form>}
    </main>
  );
}
