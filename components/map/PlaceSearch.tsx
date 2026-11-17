"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MIN_QUERY, type GeocodeResult } from "@/lib/geocode-core";

type Status = "idle" | "loading" | "results" | "empty" | "error";

const UNAVAILABLE = "Search is unavailable right now. Place the pin by hand.";

/**
 * "Search for a place": at the top of pick mode. It searches only when the button or Enter is pressed
 * (never while typing), through /api/geocode. Choosing a result hands it to the parent, which recentres
 * the map on it; the person can still pan to adjust before using the spot.
 */
export function PlaceSearch({ onChoose, initialQuery }: { onChoose: (r: GeocodeResult) => void; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery ?? "");
  const [status, setStatus] = useState<Status>("idle");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);

  function search(e: React.FormEvent) {
    e.preventDefault();
    void run(query);
  }

  async function run(text: string) {
    const q = text.replace(/\s+/g, " ").trim();
    if (q.length < MIN_QUERY) {
      setStatus("error");
      setMessage(`Type at least ${MIN_QUERY} characters to search.`);
      return;
    }
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStatus("loading");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      const body = (await res.json().catch(() => null)) as { results?: GeocodeResult[]; message?: string } | null;
      if (!res.ok || !body?.results) {
        setMessage(body?.message ?? UNAVAILABLE);
        setStatus("error");
        return;
      }
      setResults(body.results);
      setStatus(body.results.length > 0 ? "results" : "empty");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage(UNAVAILABLE);
      setStatus("error");
    }
  }

  // With an initial query (the "Add to map" flow), the search has already run when the map opens: once.
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || !initialQuery || initialQuery.trim().length < MIN_QUERY) return;
    ran.current = true;
    void run(initialQuery);
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choose(r: GeocodeResult) {
    setStatus("idle");
    setResults([]);
    onChoose(r);
  }

  return (
    <div className="card-surface space-y-2 p-2.5">
      <form role="search" onSubmit={search} className="flex gap-2">
        <label htmlFor="place-search" className="sr-only">
          Search for a place
        </label>
        <Input
          id="place-search"
          type="search"
          value={query}
          placeholder="Search for a place"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={100}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={status === "loading"} className="shrink-0">
          {status === "loading" ? <Loader2 className="animate-spin" /> : <Search />} Search
        </Button>
      </form>

      <div aria-live="polite">
        {status === "empty" && (
          <p className="px-1 py-1 text-sm text-muted-foreground">No matches. Try a different name, or place the pin by hand.</p>
        )}
        {status === "error" && <p className="px-1 py-1 text-sm text-danger">{message}</p>}
        {status === "results" && (
          <>
            <ul className="max-h-60 divide-y divide-line overflow-y-auto">
              {results.map((r) => (
                <li key={`${r.name}-${r.lat}-${r.lng}`}>
                  <button
                    type="button"
                    onClick={() => choose(r)}
                    className="flex min-h-11 w-full flex-col justify-center rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-sand"
                  >
                    <span className="font-semibold leading-snug">{r.name}</span>
                    {r.detail && <span className="line-clamp-2 text-sm leading-snug text-muted-foreground">{r.detail}</span>}
                  </button>
                </li>
              ))}
            </ul>
            <p className="px-1 pt-1 text-xs text-muted-foreground">
              Search results ©{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                OpenStreetMap contributors
              </a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
