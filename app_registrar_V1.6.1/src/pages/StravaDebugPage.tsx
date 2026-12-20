import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { StravaDebugContent } from '../components/debug/StravaDebugModal';

export default function StravaDebugPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();

  const getAuthHeader = async (): Promise<Record<string, string>> => {
    if (!user) return {};
    try {
      const token = await user.getIdToken();
      return { Authorization: `Bearer ${token}` };
    } catch {
      return {};
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface py-6 px-3 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="alpine-toolbar flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/settings', { replace: true })}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-on-surface-variant hover:text-primary transition-colors cursor-pointer bg-surface-container px-3 py-1.5 rounded-xl border border-outline-variant/10"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            <span>{language === 'es' ? 'Volver a Ajustes' : 'Back to Settings'}</span>
          </button>
        </div>

        <h1 className="screen-title text-on-surface">{language === 'es' ? 'Diagnóstico de Strava' : language === 'fr' ? 'Diagnostic Strava' : 'Strava diagnostics'}</h1>
        <div className="alpine-panel overflow-hidden">
          <StravaDebugContent
            language={language}
            authHeaderGetter={getAuthHeader}
            isStandalonePage={true}
          />
        </div>
      </div>
    </div>
  );
}
