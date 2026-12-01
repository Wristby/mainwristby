import "./_group.css";
import { useState } from "react";
import { Check, ChevronDown, Pencil, Plus, Receipt, Target, UserPlus, X } from "lucide-react";

const actions = [
  {
    label: "Add Watch",
    icon: Plus,
    iconClass: "text-emerald-700",
    detail: "A new watch entry is ready to start.",
  },
  {
    label: "Add Expense",
    icon: Receipt,
    iconClass: "text-rose-700",
    detail: "A new expense entry is ready to start.",
  },
  {
    label: "Add Client",
    icon: UserPlus,
    iconClass: "text-sky-700",
    detail: "A new client entry is ready to start.",
  },
];

export function GoalActionsLauncherVariant() {
  const [goal, setGoal] = useState(12000);
  const [goalDraft, setGoalDraft] = useState("12000");
  const [editing, setEditing] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  const profit = 8450;
  const sold = 3;
  const progress = Math.min(100, (profit / goal) * 100);
  const month = new Intl.DateTimeFormat("en-IE", { month: "long", year: "numeric" }).format(new Date());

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

  function chooseAction(detail: string) {
    setFeedback(detail);
    setLauncherOpen(false);
  }

  return (
    <main className="wristby-modern min-h-[260px] bg-[#f3f5f2] px-4 py-6 sm:px-7 sm:py-7">
      <section
        aria-label="Monthly goal and quick actions"
        className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-4 md:grid-cols-[1.35fr_0.65fr] md:gap-5"
      >
        <article className="overflow-hidden rounded-2xl border border-[#dce4dd] bg-[#fffefa] shadow-[0_8px_24px_rgba(39,60,47,0.06)]">
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e9f1e9]">
                  <Target className="h-4 w-4 text-[#3e7456]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-semibold tracking-[-0.02em] text-[#263b2f]">Monthly Goal</h2>
                  <p className="text-sm text-[#7b887d]">{month}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {editing ? (
                  <>
                    <span className="text-sm text-[#78847b]">€</span>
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
                      className="h-9 w-24 rounded-lg border border-[#c9d6ca] bg-white px-2 text-right text-sm text-[#263b2f] outline-none focus:border-[#4e805f] focus:ring-2 focus:ring-[#4e805f]/15"
                      autoFocus
                    />
                    <button type="button" aria-label="Save goal" onClick={saveGoal} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#edf4ed]">
                      <Check className="h-4 w-4 text-[#3e7456]" />
                    </button>
                    <button type="button" aria-label="Cancel goal edit" onClick={cancelGoal} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#f1f2ed]">
                      <X className="h-4 w-4 text-[#89948b]" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-right">
                      <p className="whitespace-nowrap text-lg font-bold tabular-nums tracking-[-0.03em] text-[#263b2f]">
                        €{profit.toLocaleString("en-IE")} <span className="font-normal text-[#a5afa5]">/</span> €{goal.toLocaleString("en-IE")}
                      </p>
                      <p className="text-xs font-medium text-[#7b887d]">{sold} watches sold</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Edit monthly goal"
                      onClick={() => {
                        setGoalDraft(String(goal));
                        setEditing(true);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#f1f4ef]"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#89948b]" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="relative pt-5">
              <div
                role="progressbar"
                aria-label="Monthly goal progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#e9eee8]"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                  style={{
                    width: `${progress}%`,
                    backgroundImage: "linear-gradient(to right, #a8c6a5, #507d5d)",
                  }}
                />
              </div>
              <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${Math.max(5, Math.min(95, progress))}%` }}>
                <span className="mb-1 whitespace-nowrap rounded-md bg-[#304a39] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#fffefa] shadow-sm">
                  €{profit.toLocaleString("en-IE")}
                </span>
                <span className="h-5 w-px bg-[#304a39]/35" />
              </div>
              <div className="mt-3 flex justify-between gap-3 text-xs font-medium text-[#829087]">
                <span>{progress.toFixed(0)}% of goal</span>
                <span>{Math.max(0, goal - profit).toLocaleString("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })} to go</span>
              </div>
            </div>
          </div>
        </article>

        <article className="relative rounded-2xl border border-[#dce4dd] bg-[#e9f0e8] p-4 shadow-[0_8px_24px_rgba(39,60,47,0.04)] sm:p-5">
          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#718675]">At a glance</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em] text-[#263b2f]">Make a move</h2>
          </div>
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={launcherOpen}
              onClick={() => setLauncherOpen((open) => !open)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setLauncherOpen(false);
              }}
              className="flex h-12 w-full items-center justify-between rounded-xl bg-[#304a39] px-4 text-left text-sm font-semibold text-[#fffefa] shadow-sm transition-colors hover:bg-[#263d2f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#507d5d]"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10"><Plus className="h-4 w-4" /></span>
                Quick Actions
              </span>
              <ChevronDown className={`h-4 w-4 text-[#d0ddd0] transition-transform ${launcherOpen ? "rotate-180" : ""}`} />
            </button>
            {launcherOpen && (
              <div role="menu" aria-label="Quick actions" className="absolute left-0 right-0 top-[calc(100%+8px)] z-10 rounded-xl border border-[#dce4dd] bg-[#fffefa] p-1.5 shadow-[0_12px_28px_rgba(39,60,47,0.14)]">
                {actions.map(({ label, icon: Icon, iconClass, detail }) => (
                  <button
                    key={label}
                    type="button"
                    role="menuitem"
                    onClick={() => chooseAction(detail)}
                    className="group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold text-[#344638] transition-colors hover:bg-[#f1f5ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#507d5d]"
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                    <span>{label}</span>
                    <span className="ml-auto text-[#a0ada1] transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <p aria-live="polite" className="mt-3 min-h-8 text-xs leading-5 text-[#718075]">
            {feedback || "Choose a shortcut to start a new entry."}
          </p>
        </article>
      </section>
    </main>
  );
}
