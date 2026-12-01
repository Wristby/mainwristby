import "./_group.css";
import { useState } from "react";
import { Check, Pencil, Plus, Receipt, Target, UserPlus, X } from "lucide-react";

const actions = [
  {
    label: "Add Watch",
    icon: Plus,
    iconClass: "text-emerald-600",
    detail: "A new watch entry is ready to start.",
  },
  {
    label: "Add Expense",
    icon: Receipt,
    iconClass: "text-red-600",
    detail: "A new expense entry is ready to start.",
  },
  {
    label: "Add Client",
    icon: UserPlus,
    iconClass: "text-blue-600",
    detail: "A new client entry is ready to start.",
  },
];

export function GoalAndQuickActions() {
  const [goal, setGoal] = useState(12000);
  const [goalDraft, setGoalDraft] = useState("12000");
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState("");

  const profit = 8450;
  const sold = 3;
  const progress = Math.min(100, (profit / goal) * 100);

  function saveGoal() {
    const nextGoal = Number(goalDraft.replace(/[^0-9]/g, ""));
    if (Number.isFinite(nextGoal) && nextGoal > 0) {
      setGoal(nextGoal);
      setGoalDraft(String(nextGoal));
      setEditing(false);
      setFeedback("Monthly goal updated");
    }
  }

  function cancelGoal() {
    setGoalDraft(String(goal));
    setEditing(false);
  }

  return (
    <main className="wristby-modern bg-slate-50 px-4 py-6 sm:px-7 sm:py-7">
      <section
        aria-label="Monthly goal and quick actions"
        className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-4 md:grid-cols-[0.88fr_1.12fr] md:gap-5"
      >
        <article className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="px-5 pb-2 pt-4 sm:px-5">
            <h2 className="text-lg font-semibold text-slate-900">Quick Actions</h2>
          </header>
          <div className="grid grid-cols-1 gap-2 px-5 pb-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
            {actions.map(({ label, icon: Icon, iconClass, detail }) => (
              <button
                key={label}
                type="button"
                onClick={() => setFeedback(detail)}
                className="group flex h-11 w-full items-center justify-start whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-left text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <Icon className={`mr-3 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                <span>{label}</span>
                <span className="ml-auto text-sm font-medium text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
              </button>
            ))}
            {feedback && <p aria-live="polite" className="col-span-full pt-0.5 text-xs text-slate-500">{feedback}</p>}
          </div>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-50">
                  <Target className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <h2 className="font-semibold text-slate-900">Monthly Goal</h2>
                  <span className="text-sm text-slate-500">
                    {new Intl.DateTimeFormat("en-IE", { month: "long", year: "numeric" }).format(new Date())}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {editing ? (
                  <>
                    <span className="text-sm text-slate-500">€</span>
                    <input
                      aria-label="Monthly profit goal in euros"
                      type="text"
                      inputMode="numeric"
                      value={goalDraft}
                      onChange={(event) => setGoalDraft(event.target.value.replace(/[^0-9]/g, ""))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveGoal();
                        if (event.key === "Escape") cancelGoal();
                      }}
                      className="h-8 w-24 rounded-md border border-slate-200 bg-white px-2 text-right text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                      autoFocus
                    />
                    <button type="button" aria-label="Save goal" onClick={saveGoal} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-emerald-50">
                      <Check className="h-4 w-4 text-emerald-600" />
                    </button>
                    <button type="button" aria-label="Cancel goal edit" onClick={cancelGoal} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100">
                      <X className="h-4 w-4 text-slate-400" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-right">
                      <p className="whitespace-nowrap text-lg font-bold tabular-nums text-slate-900">
                        €{profit.toLocaleString("en-IE")} / €{goal.toLocaleString("en-IE")}
                      </p>
                      <p className="text-xs font-medium text-slate-500">{sold} watches sold</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Edit monthly goal"
                      onClick={() => {
                        setGoalDraft(String(goal));
                        setEditing(true);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="relative pt-4">
              <div
                role="progressbar"
                aria-label="Monthly goal progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                className="relative h-4 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                  style={{
                    width: `${progress}%`,
                    backgroundImage: "linear-gradient(to right, #6ee7b7, #059669)",
                  }}
                />
              </div>
              <div
                className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${Math.max(5, Math.min(95, progress))}%` }}
              >
                <span className="mb-1 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  €{profit.toLocaleString("en-IE")}
                </span>
                <span className="h-4 w-0.5 bg-slate-900/20" />
              </div>
              <div className="mb-0 mt-[14px] flex justify-between gap-3 text-xs text-slate-400">
                <span>{progress.toFixed(0)}% of goal</span>
                <span>{Math.max(0, goal - profit).toLocaleString("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })} to go</span>
              </div>
            </div>
          </div>
        </article>
      </section>
    </main>
  );
}
