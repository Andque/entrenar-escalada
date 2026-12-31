import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarRange, ClipboardList, BarChart3, User, BookOpen } from 'lucide-react';
import type { PlannedSession } from '../server/types.js';
import { api, type AppStateResponse, type LibraryResponse } from './api.js';
import { AnnualPlanView } from './components/AnnualPlanView.js';
import { LibraryView } from './components/LibraryView.js';
import { LogView } from './components/LogView.js';
import { PlanView } from './components/PlanView.js';
import { ProfileView } from './components/ProfileView.js';
import { ProgressAreasView } from './components/ProgressAreasView.js';

type Tab = 'plan' | 'annual' | 'log' | 'progress' | 'profile' | 'library';

export function App() {
  const [tab, setTab] = useState<Tab>('plan');
  const [state, setState] = useState<AppStateResponse | null>(null);
  const [library, setLibrary] = useState<LibraryResponse | null>(null);
  const [prefill, setPrefill] = useState<{ session: PlannedSession; weekNumber: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [st, lib] = await Promise.all([api.getState(), api.getLibrary()]);
      setState(st);
      setLibrary(lib);
      setError(null);
    } catch (err) {
      setError(String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const navItems: Array<{ id: Tab; label: string; icon: typeof Calendar }> = [
    { id: 'plan', label: 'Mi Plan', icon: Calendar },
    { id: 'annual', label: 'Plan Anual (12m)', icon: CalendarRange },
    { id: 'log', label: 'Diario de Registro', icon: ClipboardList },
    { id: 'progress', label: 'Progreso y 6 Áreas', icon: BarChart3 },
    { id: 'profile', label: 'Mi Perfil', icon: User },
    { id: 'library', label: 'Biblioteca Científica', icon: BookOpen },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-900">
              Cuaderno Técnico de Entrenamiento
            </div>
            {state && (
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                {state.profile.name} · Vía {state.profile.currentRouteGrade} · Bloque {state.profile.currentBoulderGrade} · ACWR {state.analytics.acwr}
              </div>
            )}
          </div>

          <nav className="flex flex-wrap gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            Error conectando con el servidor local (<code>http://localhost:3001</code>): {error}
          </div>
        )}

        {!state || !library ? (
          <div className="py-12 text-center text-sm text-slate-500">Cargando estado de entrenamiento...</div>
        ) : (
          <>
            {tab === 'plan' && (
              <PlanView
                profile={state.profile}
                plan={state.plan}
                logs={state.logs}
                sources={library.fuentes}
                protocols={library.protocolos}
                progressionByProtocol={state.progressionByProtocol}
                pendingProposal={state.pendingProposal ?? null}
                onSelectSessionToLog={(session, weekNumber) => {
                  setPrefill({ session, weekNumber });
                  setTab('log');
                }}
                onSessionUpdated={async (updated) => {
                  await api.updateSession(updated.id, updated);
                  await refresh();
                }}
                onPlanUpdated={refresh}
              />
            )}
            {tab === 'annual' && state.annualPlan && (
              <AnnualPlanView
                annualPlan={state.annualPlan}
                benchmarks={state.benchmarks}
                onUpdated={refresh}
              />
            )}
            {tab === 'log' && (
              <LogView
                plan={state.plan}
                logs={state.logs}
                checkins={state.checkins ?? []}
                prefillSession={prefill}
                onUpdated={refresh}
              />
            )}
            {tab === 'progress' && (
              <ProgressAreasView
                profile={state.profile}
                analytics={state.analytics}
                benchmarks={state.benchmarks}
                sends={state.sends ?? []}
                sources={library.fuentes}
                pyramidDiagnostics={state.pyramidDiagnostics ?? state.analytics.pyramidDiagnostics}
                onUpdated={refresh}
              />
            )}
            {tab === 'profile' && (
              <ProfileView
                profile={state.profile}
                onUpdated={refresh}
                onPlanGenerated={() => setTab('plan')}
              />
            )}
            {tab === 'library' && <LibraryView library={library} />}
          </>
        )}
      </main>
    </div>
  );
}
export default App;
