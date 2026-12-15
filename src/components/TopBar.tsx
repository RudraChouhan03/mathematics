export type PortalView = 'overview' | 'guidelines' | 'register' | 'organisers';

interface TopBarProps {
  activeView: PortalView;
  onNavigateView: (view: PortalView) => void;
}

export function TopBar({ activeView, onNavigateView }: TopBarProps) {
  const go = (view: PortalView) => {
    onNavigateView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DCE2EE] no-print">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => go('overview')}
          className="font-serif text-lg font-bold tracking-tight text-[#0B1F52] hover:text-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F52]"
        >
          National Mathematics Day 2026
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {(
            [
              { id: 'overview', label: 'Events' },
              { id: 'guidelines', label: 'Schedule & Rules' },
              { id: 'register', label: 'Registration' },
              { id: 'organisers', label: 'Organisers' },
            ] as const
          ).map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-8 ${
                  active
                    ? 'text-[#0B1F52] font-semibold underline decoration-[#B91C1C] decoration-2'
                    : 'hover:text-[#0B1F52] decoration-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-between px-6 py-2 border-t border-[#E6EAF2] text-xs font-medium text-slate-600 overflow-x-auto gap-4 bg-[#FAF7F2]"
      >
        {(
          [
            { id: 'overview', label: 'Events' },
            { id: 'guidelines', label: 'Schedule & Rules' },
            { id: 'register', label: 'Register' },
            { id: 'organisers', label: 'Organisers' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => go(item.id)}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeView === item.id ? 'text-[#B91C1C] font-semibold' : 'hover:text-[#0B1F52]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
