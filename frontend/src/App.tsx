import { useEffect, useState } from "react";
import { Activity, CheckCircle2, AlertCircle } from "lucide-react";
import { fetchHealth } from "./api";
import type { HealthResponse } from "./types";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Unknown error");
      });
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-slate-900 font-semibold text-lg">
          <Activity className="w-5 h-5 text-indigo-600" />
          <h1>Mini-CRM металлических портретов</h1>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Фаза 1 (Фундамент): шаблон интерфейса готов к разработке экранов в Фазе 2.
        </p>

        <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm">
          {error ? (
            <div className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Ошибка подключения к API: {error}</span>
            </div>
          ) : health ? (
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                API: <strong>{health.status}</strong> · БД: <strong>{health.db}</strong>
              </span>
            </div>
          ) : (
            <span className="text-slate-500">Проверка /api/health...</span>
          )}
        </div>
      </div>
    </main>
  );
}
