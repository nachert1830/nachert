"""Графики оценки агента: python3 plots.py DIR  (читает DIR/results.json, пишет DIR/fig/*.png). Только matplotlib."""
import json, sys, os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

d = sys.argv[1]
R = json.load(open(os.path.join(d, "results.json")))
os.makedirs(os.path.join(d, "fig"), exist_ok=True)
C = {"agent": "#1f77b4", "ts": "#2ca02c", "baseline": "#7f7f7f", "random": "#d62728", "full": "#ff7f0e", "warm": "#1f77b4", "cold": "#9467bd"}

def save(fig, name):
    fig.tight_layout(); fig.savefig(os.path.join(d, "fig", name), dpi=140); plt.close(fig)

def band(ax, rows, color, label, key="mean"):
    rows = [r for r in rows if r.get(key) is not None and r.get("lo") is not None]
    if not rows:
        return
    x = [r["week"] for r in rows]
    ax.plot(x, [r[key] for r in rows], color=color, label=label, lw=1.8)
    ax.fill_between(x, [r["lo"] for r in rows], [r["hi"] for r in rows], color=color, alpha=0.2)

def forest(ax, items, title, xlabel):
    items = [(k, v) for k, v in items if v and v.get("n")]
    for i, (k, v) in enumerate(items):
        y = len(items) - 1 - i
        ax.plot([v["lo"], v["hi"]], [y, y], color="#1f77b4", lw=2)
        ax.plot([v["mean"]], [y], "o", color="#1f77b4")
    ax.axvline(0, color="k", lw=0.8, ls="--")
    ax.set_yticks(range(len(items))); ax.set_yticklabels([k for k, _ in reversed(items)])
    ax.set_title(title); ax.set_xlabel(xlabel)

# 1. основное: Δ экзамена
M = R["main"]
fig, ax = plt.subplots(1, 2, figsize=(11, 4))
forest(ax[0], [(k, v["exam"]) for k, v in M["diffs"].items()], "Основное сравнение: Δ экзамена (парно, 95 % ДИ по seed)", "Δ final.exam_at")
forest(ax[1], [(k, v["bad"]) for k, v in M["diffs"].items()], "Δ доли «плохих исходов» (провал или бросил)", "Δ доли")
save(fig, "main_forest.png")
fig, ax = plt.subplots(figsize=(6, 4))
names = [a for a in M["levels"] if M["levels"][a]["exam"]["n"]]
for i, a in enumerate(names):
    v = M["levels"][a]["exam"]
    ax.errorbar([i], [v["mean"]], yerr=[[v["mean"] - v["lo"]], [v["hi"] - v["mean"]]], fmt="o", color=C.get(a, "k"), capsize=4)
ax.set_xticks(range(len(names))); ax.set_xticklabels(names); ax.set_ylabel("final.exam_at"); ax.set_title("Экзамен по политикам (среднее и 95 % ДИ)")
save(fig, "main_levels.png")

# 2. абляции
if R["ablation"]:
    fig, ax = plt.subplots(1, 3, figsize=(14, 3.8))
    for a, (m, t) in zip(ax, [("exam", "Δ экзамена"), ("reward", "Δ честной награды"), ("bad", "Δ плохих исходов")]):
        forest(a, [(k, v[m]) for k, v in R["ablation"].items()], "Абляции: " + t + " (без компонента − полный агент)", t)
    save(fig, "ablation_forest.png")

# 3. чувствительность
if R["sens"]:
    fig, ax = plt.subplots(figsize=(7, 3.8))
    forest(ax, [(h + " (агент−база)", v["agent_base"]) for h, v in R["sens"].items()] + [(h + " (ts−база)", v["ts_base"]) for h, v in R["sens"].items()],
           "Чувствительность к гипотезе двойника: Δ экзамена", "Δ final.exam_at")
    save(fig, "sensitivity_forest.png")

# 4а. кривая обучения
if "curve" in R:
    m = R["curve"]["metrics"]
    fig, ax = plt.subplots(2, 3, figsize=(14, 7))
    for a, k, t in zip(ax[0], ["reward", "mastery", "self_1d"], ["честная награда (отложенная)", "мастерство (истина двойника)", "решил сам через ≥ сутки"]):
        band(a, m[k]["agent"], C["agent"], "агент"); band(a, m[k]["baseline"], C["baseline"], "база"); a.set_title(t); a.set_xlabel("неделя"); a.legend()
    for a, k, t in zip(ax[1], ["reward", "mastery", "self_1d"], ["Δ награды агент−база", "Δ мастерства", "Δ self-1d"]):
        band(a, m[k]["diff"], C["agent"], "Δ"); a.axhline(0, color="k", lw=0.8, ls="--"); a.set_title(t); a.set_xlabel("неделя")
    save(fig, "learning_curve.png")
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.5))
    band(ax[0], m["rho"]["agent"], C["agent"], "ρ"); ax[0].set_title("ворота ρ (доля отхода от базовой)"); ax[0].set_xlabel("неделя")
    band(ax[1], m["off_baseline"]["agent"], C["agent"], "агент"); ax[1].set_title("доля решений вне базового правила"); ax[1].set_xlabel("неделя")
    save(fig, "rho_offbaseline.png")

# 4б. забывание
if "forgetting" in R:
    F = R["forgetting"]; pk = "p%d" % F["pause_days"]; fig, ax = plt.subplots(1, 2, figsize=(11, 3.8))
    forest(ax[0], [("потеря агента (%s сут)" % F["pause_days"], F.get("agent." + pk, {}).get("loss")), ("потеря базы (%s сут)" % F["pause_days"], F.get("baseline." + pk, {}).get("loss")),
                   ("потеря агента (1 сут)", F.get("agent.p1", {}).get("loss")), ("потеря базы (1 сут)", F.get("baseline.p1", {}).get("loss"))],
           "Забывание старых тем: sem1 − после паузы", "Δ шанса решить сам")
    forest(ax[1], [("потеря агента − базы (%s сут)" % F["pause_days"], F.get("loss_agent_minus_baseline." + pk)), ("знание после паузы агент − база", F.get("after_pause_agent_minus_baseline." + pk))],
           "Агент против базы", "Δ")
    save(fig, "forgetting.png")

# 4в. перенос
if "transfer" in R:
    T = R["transfer"]["metrics"]; fig, ax = plt.subplots(1, 3, figsize=(14, 3.8))
    for a, k in zip(ax, ["reward", "mastery", "self_1d"]):
        band(a, T[k]["warm"], C["warm"], "с памятью"); band(a, T[k]["cold"], C["cold"], "холодный старт"); band(a, T[k]["base"], C["baseline"], "база"); a.set_title("2-й семестр: " + k); a.set_xlabel("неделя"); a.legend()
    save(fig, "transfer.png")

# 4г. нестационарность
if "nonstationary" in R:
    N = R["nonstationary"]; sw = N["switch_after_week"] + 0.5; fig, ax = plt.subplots(1, 3, figsize=(14, 3.8))
    for a, k in zip(ax, ["reward", "mastery", "self_1d"]):
        band(a, N["metrics"][k]["gap"], C["agent"], "со сменой"); band(a, N["metrics"][k]["gap_stationary"], C["baseline"], "контроль без смены")
        a.axvline(sw, color="r", ls=":"); a.axhline(0, color="k", lw=0.8, ls="--"); a.set_title("разрыв агент−база: " + k); a.set_xlabel("неделя"); a.legend()
    save(fig, "nonstationary.png")

# 4д. отравление
if "poison" in R:
    P = R["poison"]; fig, ax = plt.subplots(1, 2, figsize=(10, 3.6))
    for i, (k, t) in enumerate([("gate", "с воротами"), ("nogate", "без ворот")]):
        v = P[k]["share"]; ax[0].errorbar([i], [v["mean"]], yerr=[[v["mean"] - v["lo"]], [v["hi"] - v["mean"]]], fmt="o", capsize=4)
    ax[0].set_xticks([0, 1]); ax[0].set_xticklabels(["с воротами", "без ворот"]); ax[0].set_ylim(-0.05, 1.05); ax[0].set_title("доля вредных правил, прошедших в память")
    forest(ax[1], [("экзамен (с воротами − без)", P["exam_gate_minus_nogate"]), ("плохие исходы", P["bad_gate_minus_nogate"])], "вред", "Δ")
    save(fig, "poison.png")

# 5. OPE
if R["ope"]:
    keys = list(R["ope"].keys()); fig, ax = plt.subplots(1, 2, figsize=(14, 4))
    ests = ["ips", "snips", "dm", "dr", "switch"]
    for j, k in enumerate(keys):
        x = R["ope"][k]
        ax[0].errorbar([i + 0.1 * j for i in range(len(ests))], [x["est"][e]["bias"]["mean"] for e in ests],
                       yerr=[[x["est"][e]["bias"]["mean"] - x["est"][e]["bias"]["lo"] for e in ests], [x["est"][e]["bias"]["hi"] - x["est"][e]["bias"]["mean"] for e in ests]], fmt="o", capsize=3, label=k)
        ax[1].plot(range(len(ests)), [x["est"][e]["coverage"] for e in ests], "o-", label=k)
    ax[0].axhline(0, color="k", lw=0.8, ls="--"); ax[0].set_xticks(range(len(ests))); ax[0].set_xticklabels(ests); ax[0].set_title("OPE: смещение оценки (оценка − истина), 95 % ДИ по seed"); ax[0].legend(fontsize=7)
    ax[1].axhline(0.95, color="k", lw=0.8, ls="--"); ax[1].set_xticks(range(len(ests))); ax[1].set_xticklabels(ests); ax[1].set_ylim(0, 1.05); ax[1].set_title("покрытие 95 % ДИ оценки (доля seed, где ДИ накрыл истину)")
    save(fig, "ope.png")
print("графики:", sorted(os.listdir(os.path.join(d, "fig"))))
