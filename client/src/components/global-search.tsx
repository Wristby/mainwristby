import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Search, X } from "lucide-react";
import { useInventory } from "@/hooks/use-inventory";
import { useClients } from "@/hooks/use-clients";
import { usePersonalCollection } from "@/hooks/use-personal-collection";
import { searchApp } from "@/lib/global-search";

export function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [, setLocation] = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: inventory = [], isLoading: inventoryLoading, isError: inventoryError } = useInventory(undefined, true);
  const { data: clients = [], isLoading: clientsLoading, isError: clientsError } = useClients();
  const { data: personalWatches = [], isLoading: personalLoading, isError: personalError } = usePersonalCollection();

  const results = useMemo(
    () => searchApp(query, inventory, clients, personalWatches),
    [query, inventory, clients, personalWatches],
  );
  const panelOpen = focused && query.trim().length > 0;
  const isLoading = inventoryLoading || clientsLoading || personalLoading;
  const hasError = inventoryError || clientsError || personalError;
  const clearSearch = () => {
    setQuery("");
    setActiveIndex(0);
    setFocused(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      clearSearch();
      return;
    }
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && panelOpen && results[activeIndex]) {
      event.preventDefault();
      setLocation(results[activeIndex].href);
      clearSearch();
    }
  };

  return (
    <div className="wm-global-search">
      <Search aria-hidden="true" className="wm-global-search-icon" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search across the app"
        aria-autocomplete="list"
        aria-expanded={panelOpen}
        aria-controls="wm-global-search-results"
        aria-activedescendant={panelOpen && results[activeIndex] ? `wm-search-${results[activeIndex].id}` : undefined}
        placeholder="Search watches, clients, and pages"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 120)}
        onKeyDown={handleKeyDown}
      />
      {query && (
        <button
          type="button"
          className="wm-global-search-clear"
          aria-label="Clear search"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setQuery("");
            setActiveIndex(0);
            inputRef.current?.focus();
          }}
        >
          <X aria-hidden="true" />
        </button>
      )}
      {panelOpen && (
        <div id="wm-global-search-results" role="listbox" aria-label="Search results" className="wm-global-search-results">
          {results.length > 0 ? results.map((result, index) => (
            <a
              key={result.id}
              id={`wm-search-${result.id}`}
              role="option"
              aria-selected={index === activeIndex}
              href={result.href}
              className="wm-global-search-result"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={(event) => {
                event.preventDefault();
                setLocation(result.href);
                clearSearch();
              }}
            >
              <span className="wm-global-search-result-copy">
                <strong>{result.title}</strong>
                <small>{result.detail}</small>
              </span>
              <span className="wm-global-search-category">{result.category}</span>
            </a>
          )) : (
            <p className="wm-global-search-empty">
              {isLoading ? "Searching your records…" : hasError ? "Some records could not be loaded." : "No matching watches, clients, or pages."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
