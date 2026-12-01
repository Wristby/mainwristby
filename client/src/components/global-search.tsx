import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Search } from "lucide-react";
import { DashboardReferenceSearch } from "@/components/dashboard-reference-search";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useInventory } from "@/hooks/use-inventory";
import { usePersonalCollection } from "@/hooks/use-personal-collection";
import { searchApp } from "@/lib/global-search";

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [location] = useLocation();
  const { data: inventory = [], isError: inventoryError } = useInventory(undefined, true);
  const { data: personalWatches = [] } = usePersonalCollection();

  const otherResults = useMemo(
    () => searchApp(query, [], [], personalWatches),
    [query, personalWatches],
  );

  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [location]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const closeSearch = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) setQuery("");
  };

  return (
    <>
      <div className="wm-global-search">
        <button
          type="button"
          className="wm-global-search-trigger"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Search aria-hidden="true" className="wm-global-search-icon" />
          <span>Search watches, clients, or ask AI</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
      </div>
      <Dialog open={open} onOpenChange={closeSearch}>
        <DialogContent className="wm-global-search-dialog max-h-[90dvh] w-[calc(100vw-24px)] max-w-3xl overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle>Search across WRISTBY</DialogTitle>
            <DialogDescription>
              Find watches and clients, search your personal collection, or ask AI to filter inventory.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <>
              <DashboardReferenceSearch
                watches={inventory}
                unavailable={inventoryError && inventory.length === 0}
                onQueryChange={setQuery}
              />
              {query.trim() && otherResults.length > 0 && (
                <section className="rounded-lg border border-slate-200 bg-white p-4" aria-labelledby="global-search-other-results">
                  <h2 id="global-search-other-results" className="text-sm font-semibold text-slate-800">
                    Personal collection and app pages
                  </h2>
                  <ul className="mt-2 divide-y divide-slate-100">
                    {otherResults.map((result) => (
                      <li key={result.id}>
                        <Link
                          href={result.href}
                          onClick={() => closeSearch(false)}
                          className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm text-slate-800 hover:text-emerald-800"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{result.title}</span>
                            <span className="block truncate text-xs text-slate-500">{result.detail}</span>
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">{result.category}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
