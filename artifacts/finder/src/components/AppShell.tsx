import { Link, useLocation } from "wouter";
import { useEffect } from "react";
import { Search, Terminal, History, Activity } from "lucide-react";
import { useUI } from "@/lib/ui-store";
import { t } from "@/lib/i18n";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { lang, setLang } = useUI();
  const [loc] = useLocation();

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const nav = [
    { to: "/", label: t("search_", lang), icon: Search },
    { to: "/installs", label: t("installs", lang), icon: Terminal },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-md bg-primary/10 border border-primary/30 flex items-center justify-center font-mono text-primary group-hover:glow-primary transition-shadow">
              <Activity className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">{t("appName", lang)}</div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground font-mono">discover · install · run</div>
            </div>
          </Link>
          <nav className="flex items-center gap-1 ms-auto">
            {nav.map((n) => {
              const active = (n.to === "/" && loc === "/") || (n.to !== "/" && loc.startsWith(n.to));
              const Icon = n.icon;
              return (
                <Link
                  key={n.to}
                  href={n.to}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    active ? "bg-primary/10 text-primary border border-primary/30" : "text-muted-foreground hover:text-foreground hover-elevate"
                  }`}
                  data-testid={`nav-${n.to.replace("/", "") || "search"}`}
                >
                  <Icon className="w-4 h-4" />
                  {n.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              className="ms-2 px-3 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider border border-border hover-elevate"
              data-testid="button-lang-toggle"
            >
              {lang === "ar" ? "EN" : "AR"}
            </button>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border py-4">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-muted-foreground font-mono">
          <span>{t("appName", lang)} · v0.1</span>
          <span className="flex items-center gap-2">
            <History className="w-3 h-3" /> all installs run on this machine
          </span>
        </div>
      </footer>
    </div>
  );
}
