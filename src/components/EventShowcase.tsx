import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  MapPin,
  Maximize2,
  X,
} from 'lucide-react';
import {
  COMPETITIONS,
  EVENT_META,
  HERO_IMAGE,
  IMPORTANT_INSTRUCTIONS,
  REGISTRATION_GUIDELINES,
  type CompetitionInfo,
  type CompetitionName,
} from '../constants/eventData';
import type { EventConfig } from '../types/registration';
import { EditorialImage } from './EditorialImage';

interface EventShowcaseProps {
  eventConfig: EventConfig;
  selectedCompetitions: CompetitionName[];
  onQuickSelectCompetition: (name: CompetitionName) => void;
  onSelectAndRegister: (name: CompetitionName) => void;
  onOpenRegistration: () => void;
  onOpenGuidelines: () => void;
  hasSubmitted: boolean;
}

interface CountdownParts {
  closed: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeCountdown(deadlineIso: string): CountdownParts {
  const target = new Date(deadlineIso).getTime();
  const now = Date.now();
  if (Number.isNaN(target) || target <= now) {
    return { closed: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diff = Math.floor((target - now) / 1000);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  return { closed: false, days, hours, minutes, seconds };
}

export function EventShowcase({
  eventConfig,
  selectedCompetitions,
  onQuickSelectCompetition,
  onSelectAndRegister,
  onOpenRegistration,
  onOpenGuidelines,
  hasSubmitted,
}: EventShowcaseProps) {
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    computeCountdown(eventConfig.deadlineIso)
  );
  const [activeCompetition, setActiveCompetition] = useState<CompetitionInfo | null>(null);
  const [posterExpanded, setPosterExpanded] = useState(false);

  useEffect(() => {
    setCountdown(computeCountdown(eventConfig.deadlineIso));
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(eventConfig.deadlineIso));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [eventConfig.deadlineIso]);

  useEffect(() => {
    if (!activeCompetition && !posterExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveCompetition(null);
        setPosterExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCompetition, posterExpanded]);

  const isRegistrationClosed = !eventConfig.isRegistrationOpen || countdown.closed;

  return (
    <div className="no-print">
      {/* Light Archival Ivory + ICFAI Royal Navy + Crimson Compact Overview */}
      <section className="relative bg-[#FAF7F2] text-[#0B1F52] overflow-hidden">
        {/* Subtle fine royal-navy coordinate grid texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #0B1F52 1px, transparent 1px), linear-gradient(to bottom, #0B1F52 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative max-w-6xl mx-auto px-6 py-7 lg:py-9">
          {/* Top Hero Split: Content (Left 7 cols) + Official Portrait Poster (Right 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-semibold tracking-wide text-[#B91C1C]">
                <span>{EVENT_META.university}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#0B1F52]">{EVENT_META.department}</span>
              </p>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-[#0B1F52] leading-[1.1]">
                National Mathematics Day 2026
              </h1>

              <p className="font-serif italic text-base sm:text-lg text-[#B91C1C]">
                Celebrating the Legacy of Srinivasa Ramanujan — “Let the Maths Spirit Lead!”
              </p>

              <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-xl">
                Open to all students of {EVENT_META.university}. Click any competition card below
                for timings and details, or register for one, two, or all three events in a single
                step-by-step form.
              </p>

              {/* Compact Operational Strip in Navy & Crimson */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-white border border-[#DCE2EE] text-xs">
                <div>
                  <dt className="text-slate-500 font-medium">Venue &amp; Main Programme</dt>
                  <dd className="mt-1 font-semibold text-[#0B1F52] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                    <span>{EVENT_META.venueShort}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-medium">Last Date to Register</dt>
                  <dd className="mt-1 font-mono font-semibold text-[#B91C1C] tabular-nums">
                    {isRegistrationClosed ? (
                      <span>Closed — No Late Entries</span>
                    ) : (
                      <span>
                        {EVENT_META.deadlineShort} · {countdown.days}d{' '}
                        {String(countdown.hours).padStart(2, '0')}h{' '}
                        {String(countdown.minutes).padStart(2, '0')}m{' '}
                        {String(countdown.seconds).padStart(2, '0')}s
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              <p className="text-xs font-medium text-[#0B1F52] bg-[#B91C1C]/[0.07] border-l-4 border-[#B91C1C] px-3.5 py-2.5 rounded-r-lg">
                <strong className="font-bold text-[#B91C1C]">Important:</strong> You can fill and
                submit the registration form <strong>only once</strong> — please select all
                competitions you want to participate in within a single response.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenRegistration}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>
                    {hasSubmitted
                      ? 'View My Confirmation'
                      : isRegistrationClosed
                        ? 'Registration Status'
                        : 'Register Now'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenGuidelines}
                  className="px-4 py-2.5 text-sm font-semibold text-[#0B1F52] bg-white border border-[#0B1F52]/25 rounded-lg hover:bg-[#0B1F52]/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Full Schedule &amp; Rules
                </button>
              </div>
            </div>

            {/* Official Event Poster (Portrait frame matching #FAF7F2 seamlessly) */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <button
                type="button"
                onClick={() => setPosterExpanded(true)}
                aria-label="View full-size event poster"
                className="group relative overflow-hidden rounded-xl border border-[#DCE2EE] bg-white shadow-lg shadow-[#0B1F52]/10 max-w-[360px] w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F52]"
              >
                <EditorialImage
                  src={HERO_IMAGE}
                  alt="ICFAI University Jharkhand National Mathematics Day 2026 official poster featuring Srinivasa Ramanujan, schedule, and coordinators"
                  title="National Mathematics Day 2026 Poster"
                  className="w-full h-auto max-h-[430px] object-contain mx-auto"
                />
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0B1F52]/85 text-white text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3 h-3" />
                  <span>Expand Poster</span>
                </span>
              </button>
            </div>
          </div>

          {/* Interactive Competition Cards Deck — Click any card to inspect full event details */}
          <div className="mt-7 pt-6 border-t border-[#DCE2EE]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
              <h2 className="font-serif text-lg font-bold text-[#0B1F52]">
                Competitions — Click a card for event details
              </h2>
              <p className="text-xs text-slate-600">
                Select one, two, or all three · {EVENT_META.eligibility}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {COMPETITIONS.map((comp) => {
                const isSelected = selectedCompetitions.includes(comp.name);
                return (
                  <div
                    key={comp.id}
                    className={`group rounded-xl border transition-all duration-150 overflow-hidden flex flex-col justify-between bg-white ${
                      isSelected
                        ? 'border-[#B91C1C] ring-1 ring-[#B91C1C]/20'
                        : 'border-[#DCE2EE] hover:border-[#0B1F52]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveCompetition(comp)}
                      className="text-left p-4 flex items-start gap-3.5 w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0B1F52]"
                    >
                      <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#DCE2EE] bg-slate-100 shrink-0">
                        <EditorialImage
                          src={comp.image}
                          alt={comp.imageAlt}
                          title={comp.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#B91C1C] tabular-nums">
                            {comp.index} · {comp.formatNote}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B1F52] group-hover:translate-x-0.5 transition-all shrink-0" />
                        </div>

                        <h3 className="font-serif text-lg font-bold text-[#0B1F52] mt-0.5 truncate">
                          {comp.name}
                        </h3>

                        <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                          {comp.scheduleShort}
                        </p>
                      </div>
                    </button>

                    <div className="px-4 py-2.5 border-t border-[#E6EAF2] flex items-center justify-between gap-3 bg-[#FAF7F2]/70">
                      <button
                        type="button"
                        onClick={() => setActiveCompetition(comp)}
                        className="text-xs font-semibold text-[#0B1F52] hover:text-[#B91C1C] transition-colors cursor-pointer"
                      >
                        View Details
                      </button>

                      {!hasSubmitted && !isRegistrationClosed && (
                        <button
                          type="button"
                          onClick={() => onQuickSelectCompetition(comp.name)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                              : 'bg-[#0B1F52]/10 text-[#0B1F52] hover:bg-[#0B1F52]/15'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                          <span>{isSelected ? 'Selected' : 'Select'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Full-Size Poster Lightbox Modal */}
      {posterExpanded && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1F52]/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Official National Mathematics Day 2026 Poster"
          onClick={() => setPosterExpanded(false)}
        >
          <div
            className="relative max-w-2xl w-full max-h-[92vh] bg-white rounded-xl overflow-hidden shadow-2xl border border-[#DCE2EE] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPosterExpanded(false)}
              aria-label="Close poster preview"
              className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-[#0B1F52] text-white hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="overflow-y-auto p-2 bg-[#FAF7F2]">
              <EditorialImage
                src={HERO_IMAGE}
                alt="ICFAI University Jharkhand National Mathematics Day 2026 official poster"
                title="National Mathematics Day 2026"
                className="w-full h-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Competition Detail Modal Card */}
      {activeCompetition && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1F52]/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="comp-modal-title"
          onClick={() => setActiveCompetition(null)}
        >
          <div
            className="bg-white border border-[#DCE2EE] rounded-xl max-w-xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-44 bg-[#0B1F52] overflow-hidden">
              <EditorialImage
                src={activeCompetition.image}
                alt={activeCompetition.imageAlt}
                title={activeCompetition.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F52]/90 via-[#0B1F52]/40 to-transparent" />
              <button
                type="button"
                onClick={() => setActiveCompetition(null)}
                aria-label="Close event details"
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/50 text-white hover:bg-black/75 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-4 left-6 right-6">
                <p className="font-mono text-xs text-red-200 font-medium">
                  {activeCompetition.index} · {activeCompetition.formatNote}
                </p>
                <h3
                  id="comp-modal-title"
                  className="font-serif text-2xl font-bold text-white mt-0.5"
                >
                  {activeCompetition.name}
                </h3>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#FAF7F2] border border-[#DCE2EE] text-xs">
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-slate-500">Conducting Date</dt>
                    <dd className="font-mono font-semibold text-[#0B1F52] mt-0.5">
                      {activeCompetition.dateLabel}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-slate-500">Timing</dt>
                    <dd className="font-mono font-semibold text-[#0B1F52] mt-0.5">
                      {activeCompetition.timeLabel}
                    </dd>
                  </div>
                </div>
              </dl>

              <p className="text-sm text-slate-700 leading-relaxed">{activeCompetition.summary}</p>

              <ul className="space-y-2 border-t border-slate-100 pt-4">
                {activeCompetition.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[#B91C1C] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setActiveCompetition(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>

                {!hasSubmitted && !isRegistrationClosed ? (
                  <button
                    type="button"
                    onClick={() => {
                      const compName = activeCompetition.name;
                      setActiveCompetition(null);
                      onSelectAndRegister(compName);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer"
                  >
                    <span>Select &amp; Register for {activeCompetition.name}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCompetition(null);
                      onOpenRegistration();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0B1F52] rounded-lg hover:bg-[#08173E] transition-colors cursor-pointer"
                  >
                    <span>{hasSubmitted ? 'View Confirmation' : 'Registration Status'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface GuidelinesViewProps {
  eventConfig: EventConfig;
  onOpenRegistration: () => void;
  hasSubmitted: boolean;
}

export function GuidelinesView({
  eventConfig,
  onOpenRegistration,
  hasSubmitted,
}: GuidelinesViewProps) {
  return (
    <section className="bg-[#FAF7F2] py-9 min-h-[calc(100vh-8rem)]">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#DCE2EE] mb-7">
          <div>
            <p className="text-xs font-semibold text-[#B91C1C]">
              {EVENT_META.university} · <span className="text-[#0B1F52]">{EVENT_META.department}</span>
            </p>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0B1F52] mt-1">
              Event Schedule &amp; Registration Guidelines
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenRegistration}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{hasSubmitted ? 'View My Confirmation' : 'Register Now'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left 7 cols: Official Schedule Card + 8 Guidelines */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-[#DCE2EE] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#0B1F52] text-white flex items-center justify-between gap-4">
                <h2 className="font-serif text-base font-semibold">Official Event Schedule</h2>
                <span className="font-mono text-xs text-red-200">21 – 22 December 2026</span>
              </div>
              <dl className="divide-y divide-[#E6EAF2] text-sm">
                <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <dt className="font-semibold text-[#0B1F52]">Mathematics Olympiad (50 Questions)</dt>
                  <dd className="font-mono text-xs text-slate-700 font-medium tabular-nums">
                    21 Dec 2026 · 11:00 AM – 12:30 PM
                  </dd>
                </div>
                <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <dt className="font-semibold text-[#0B1F52]">
                    Treasure Hunt 2.0 (Team · Min 3, Max 4)
                  </dt>
                  <dd className="font-mono text-xs text-slate-700 font-medium tabular-nums">
                    22 Dec 2026 · 11:30 AM onwards
                  </dd>
                </div>
                <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <dt className="font-semibold text-[#0B1F52]">Poster Presentation</dt>
                  <dd className="font-mono text-xs text-slate-700 font-medium tabular-nums">
                    22 Dec 2026 · 2:30 PM – 4:00 PM
                  </dd>
                </div>
                <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#0B1F52]/[0.04]">
                  <dt className="font-semibold text-[#0B1F52]">Venue</dt>
                  <dd className="font-mono text-xs text-[#B91C1C] font-semibold tabular-nums">
                    Auditorium 1 · From 4:00 PM onwards
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-white border border-[#DCE2EE] rounded-xl p-6">
              <h2 className="font-serif text-xl font-bold text-[#0B1F52] mb-4">
                Important Registration Guidelines
              </h2>
              <ol className="divide-y divide-slate-100 text-sm">
                {REGISTRATION_GUIDELINES.map((guideline, index) => (
                  <li key={guideline} className="py-2.5 flex items-baseline gap-3">
                    <span className="font-mono text-xs font-semibold text-[#B91C1C] tabular-nums shrink-0 w-5">
                      {String(index + 1).padStart(2, '0')}.
                    </span>
                    <span className="text-slate-700 leading-relaxed">{guideline}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Right 5 cols: Submission Instructions & Student Coordinators */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-[#DCE2EE] rounded-xl p-6 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0B1F52]">
                  Submission Instructions
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  The 3-step registration form takes 2 to 3 minutes to complete.
                </p>
              </div>

              <ul className="space-y-2.5 text-sm text-slate-700">
                {IMPORTANT_INSTRUCTIONS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[#B91C1C] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <dl className="pt-4 border-t border-[#E6EAF2] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Response Limit</dt>
                  <dd className="font-medium text-[#0B1F52]">1 response per student account</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Treasure Hunt 2.0 Team Size</dt>
                  <dd className="font-medium text-[#0B1F52]">Min 3, Max 4 players (Team only)</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Last Date to Register</dt>
                  <dd className="font-mono font-semibold text-[#B91C1C] tabular-nums">
                    {eventConfig.deadlineLabel}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-white border border-[#DCE2EE] rounded-xl p-5">
              <h3 className="font-serif text-base font-bold text-[#0B1F52]">
                Student Coordinators
              </h3>
              <dl className="mt-3 space-y-2 text-sm">
                {EVENT_META.coordinators.map((coord) => (
                  <div key={coord.phone} className="flex items-center justify-between gap-4">
                    <dt className="text-slate-700 font-medium">{coord.name}</dt>
                    <dd className="font-mono text-xs font-semibold text-[#0B1F52] tabular-nums">
                      {coord.phone}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
