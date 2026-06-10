import { AlertTriangle, RefreshCw } from "lucide-react";
import type { BrowserTab } from "../types";

export function PageLoadError({ tab }: { tab: BrowserTab }) {
  const retry = () => {
    void window.exilium.browser.navigate(tab.id, tab.loadError?.url || tab.url);
  };
  return (
    <main className="page-load-error">
      <span><AlertTriangle size={28} /></span>
      <h1>Page unavailable</h1>
      <p>{tab.loadError?.description || "The page could not be loaded."}</p>
      <small>{tab.loadError?.url || tab.url}</small>
      <button className="primary-button" onClick={retry}>
        <RefreshCw size={15} />
        Try again
      </button>
    </main>
  );
}
