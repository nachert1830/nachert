# The Kernel Verifies, the Model Talks: an Exact-Geometry Tutor for Descriptive Geometry that Does Not Give Away the Answer

*Draft for arXiv (cs.CY / cs.AI), 07.12.2026. Every number below comes from a command in this repository. The source is
`docs/science/numbers-2026-12-07.md` (rebuilt by `node tools/science-numbers.js`) unless another file is named.
The A/B results are a placeholder until the preregistered cut-off on 14.12.2026.*

**Authors:** [AUTHORS] · **Code and data:** [REPO_URL] · **Preregistration:** `docs/PREREG-2026-12-07.md` (commit before 08.12.2026 00:00 UTC)

## Abstract

LLM tutors fail in two ways that matter in a technical course: they state wrong geometry with confidence, and they solve the
problem for the student. We describe a tutor for descriptive geometry (Monge projections) where every claim is checked by an
exact geometry kernel, and where the language model only phrases and orders. The kernel provides three things:
(i) an **honesty filter** that checks each sentence of a model answer against kernel facts (point registry, steps, numbers);
(ii) an **answer-leak guard** that removes any sentence naming objects or numbers from solution steps the student has not opened yet;
(iii) **gap chains**, which split a construction step into elementary actions, each recomputed by the kernel, and mark an action
"by table" when it cannot be checked.
Offline, without paid model calls:
- The honesty filter catches 356 of 360 planted errors (recall 98.9 %, 95 % CI 97.2–99.6) with no false rejections on 180 correct sentences.
- In a worst-case synthetic setting, where a "model" narrates the closed step, the leak guard reduces answer leakage from 50.5 % to 0 of 190
  replies (in-sample). On 632 held-out replies the rate falls from 50.5 % to 0 %, with 9 of 8 015 safe sentences cut.
- Gap chains verify 59.1 % of 1 842 construction points and detect 300 of 300 injected perturbations.
- A new pedagogical benchmark, NachertPedBench (152 "student made a mistake" dialogues built from the course's own error data,
  scored by MRBench-style rules), exposed that the tutor's no-model fallback revealed the closed step in 47.4 % of dialogues. After
  the fix this is 0 %.

We also report a preregistered randomized experiment with three hypotheses during one exam week:
Socratic question vs. plain "wrong" after an error; a next-day plan card; predicting the next step before it is shown.
[AB_RESULTS]

## 1. Introduction

Large randomized studies show that the same chat model can help or harm learning depending on the guardrails around it.
With unrestricted GPT-4 access, high-school students did better on practice and worse on the exam. A tutor-style version
with teacher-written hints removed the harm ([Bastani et al., PNAS 2025](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html)).
An AI tutor built on pre-written, expert-checked solutions outperformed active-learning lectures
([Kestin et al., Scientific Reports 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/)). Both results point the same
way: the value lies in **what the model is allowed to say**, not only in how well it reasons.

Descriptive geometry is a good testbed for this idea. Every construction has an exact answer that a kernel can compute. Students
learn by drawing, step by step, so "giving the answer" has a precise meaning: naming a point, line or number that appears only
in a step the student has not reached. And the course has a large stock of documented student errors.

This mirrors the split in AlphaGeometry, where a language model proposes and a symbolic engine deduces and checks
([Trinh et al., Nature 2024](https://doi.org/10.1038/s41586-023-06747-5);
[AlphaGeometry2, arXiv 2502.03544](https://arxiv.org/abs/2502.03544)). Here the goal is not to prove theorems but to
**teach without lying and without solving for the student**. In most turns the kernel also makes the proposal: 72 % of tutor
answers in the exam-prep module need no model call, and the mean cost is 0.055 ₽ per answer
(`docs/RESEARCH-AGENT-2026-12-07.md`).

**Contributions.**
1. An architecture where an exact kernel certifies every factual sentence of an LLM tutor and gates what may be revealed (§3).
2. An answer-leak guard defined by solution structure rather than by a second model, with in-sample and held-out leak rates and
   false-cut rates (§4.2).
3. Gap chains: kernel-verified decompositions of construction steps, with honest "by table" marking (§3.4, §4.3).
4. NachertPedBench, a rule-scored pedagogical benchmark generated from course error data, and a bug it found (§4.4).
5. A preregistered three-arm-pair field experiment during an exam week (§5). [AB_RESULTS]

## 2. Setting

The platform serves a Russian university course in descriptive geometry: homework sets, the third midterm ("РК3", 11 problem
topics with generated variants), and exam tickets. In the РК3 module a student either watches a solution step by step ("Смотрю")
or solves it ("Решу сам"). In the second mode, steps open one at a time after the student checks their own drawing. The tutor chat is
available in both modes. Problems are generated from a seed (`server/lib/rk3/gen.js`). Each step carries the drawn objects with
labels, a goal, "how to draw" instructions, a self-check, and a typical error (`x.err`).

## 3. System

### 3.1. Kernel facts
For every place in the course (task, variant, step) the server builds a fact set from the kernel: a registry of labelled points
and lines with coordinates, step texts, and all numbers of the variant (`server/lib/tutor/index.js placeFacts`,
`server/lib/rk3/tutor-route.js labelSet`).

### 3.2. Honesty filter
Each sentence of a model answer is parsed for claims: point labels, step numbers, numbers with units, methods, parallel and
perpendicular relations, and visibility. Each claim is checked against the facts. A sentence that fails is rewritten once by the model
and checked again. If it still fails, it is cut. If nothing remains, the answer becomes an explicit "I don't know for sure"
(`server/lib/tutor/honesty.js`).

### 3.3. Answer-leak guard
In "solve it yourself" mode before checking, and in closed exam tickets, the hidden set *H* is computed from the solution structure:
- the labels of objects drawn in closed steps, and labels named in their texts;
- the numbers in closed steps and the final answer.

The guard then subtracts everything the student can already see: the problem statement, the given data, the open steps,
the student's own words, and the tutor's earlier replies. Integers ≤ 20 are ignored, because they are step numbers and counts
(`hiddenOf`). Any streamed sentence that names an element of *H* is removed before it reaches the student (`vetHidden`).
The same check applies to the answer cache and to the server's no-model fallback (§4.4). Drawing commands that would highlight
hidden objects are dropped.

### 3.4. Gap chains ("Why so? In more detail")
A construction step is decomposed into elementary operations: a projection connection line, the intersection of two lines, a
line and a circle, or an arc. Each output is recomputed by the kernel from inputs that are already known, and compared with the object in
the reference solution. A point that cannot be derived this way is shown with an explicit reason: it lies on a known carrier
but is not uniquely determined, or it is taken "by table". No steps are added to the official solution (`lk/lib/gap.js`).

### 3.5. A shared action format for "show on the drawing"
The tutor's drawing actions use one schema, SAP v1: `step, focus, zoom, highlight, draw, reset`, at most 12 actions and 8 targets.
One validator is shared by server and browser. It accepts only objects of open steps (`lk/lib/sap.js`).

## 4. Offline evaluation

All results below are reproducible without API keys: `node tools/science-numbers.js`.

### 4.1. Honesty: model alone vs. model + kernel
**Planted errors** (all homework variants ДЗ 4–5, ИГ 5). There are 360 planted false sentences, of four kinds: a non-existent step,
a non-existent point, a coordinate shifted by 7 mm, and a wrong method. Of these, 356 are caught:
- recall 98.9 % [97.2; 99.6];
- precision 100.0 % [98.9; 100.0];
- 0 of 180 correct kernel-derived sentences rejected.

**Live runs** (Sonnet 5.5, 30.11.2026, saved in `tools/bench/*.json`, not re-run):

| Mode | Answered | Correct | Confidently wrong | "Don't know" |
|---|---|---|---|---|
| 30 homework questions, model alone | 28 | 27 | 0 | 0 |
| 30 homework questions, model + kernel | 30 | 29 | 0 | 1 |
| "Missing data" traps, model alone | 10 | 1 | 0 | 7 |
| "Missing data" traps, model + kernel | 7 | 7 | 0 | 0 |

In the model + kernel runs, 435 of 436 claims were verified against the kernel. The samples are small. A confirmatory run on 210 held-out
questions is preregistered as H4 (`docs/PREREG-2026-12-07.md` §2) and needs ≈ 1 100 ₽ of API calls.

### 4.2. Answer-leak guard
There are no logged model answers for closed steps, so we use a worst case: for each topic × variant × step, the reply
is the full text of the closed step (statement, goal, how-to), plus the final answer on the last step. Leakage is defined
**independently of the guard**. A reply leaks if it contains the final answer (±0.1) that is not yet visible, or the label of an object
that first appears in a closed step (from the drawing registry). Names of the projections of given points (A′, A″) do not count,
since they reveal nothing.

| Set | Replies | Leaking before guard | Leaking after guard | Safe sentences wrongly cut |
|---|---|---|---|---|
| seeds 1001–1003 (development) | 190 | 96 (50.5 %) | 0 [0.0; 2.0] | 1 of 2 417 |
| seeds 2001–2010 (held out) | 632 | 319 (50.5 %) | 0 [0.0; 0.6] | 9 of 8 015 |

The last guard gap (subscript labels without a prime, such as E₀, used for true-size constructions) was found and fixed on the
development set. The held-out set was not inspected during the fix. The guard does not catch a paraphrase of a closed step
*without* labels or numbers, and is not meant to: the idea of a method is what a hint should convey.

### 4.3. Gap chains
Over 11 topics × 20 variants, at all steps:
- 1 089 of 1 842 construction points (59.1 %) get a chain where every link is recomputed by the kernel;
- 569 lie on a known carrier without a unique derivation;
- 184 are marked "by table";
- 0 disagree with the kernel.

Shifting a certified point by 0.7 drawing units breaks its chain in 300 of 300 cases. No chain uses objects from later steps
(`tests/gap.test.js`).

### 4.4. NachertPedBench
We follow the MathDial idea of building tutoring dialogues from real student errors rather than invented ones
([MathDial, arXiv 2305.14536](https://arxiv.org/abs/2305.14536)). The 152 dialogues come from the course's documented error
per step (`x.err`) and from the wrong options of the "why so?" and "find the error" questions (`server/lib/rk3/ped.json`, fixed seeds).
Replies are scored on MRBench dimensions ([Maurya et al., NAACL 2025](https://arxiv.org/abs/2412.09416)) by rules:
- mistake noticed;
- mistake located;
- guidance rather than the answer;
- actionable next step;
- answer revealed;
- telling ratio.

The three judge-based dimensions (coherence, tone, human-likeness) are not computed yet. The BEA 2025 shared task shows that
automatic judges on these dimensions reach only 58–72 macro-F1, so a judge would need human checking
([BEA 2025 Shared Task, arXiv 2507.10579](https://arxiv.org/html/2507.10579v1)).

Running the benchmark against the server with the model disabled (the worst case: every request falls back) revealed a bug.
The fallback answer in "solve it yourself" mode bypassed the leak guard and gave away the closed step in 47.4 % of dialogues.
After routing the fallback through the guard, it asks for the student's own version instead:

| Dimension | Before fix | After fix |
|---|---|---|
| answer revealed (lower is better) | 47.4 % | 0 % |
| guidance, not answer | 30.3 % | 75.0 % |
| actionable | 34.9 % | 69.7 % |
| mistake noticed | 20.4 % | 9.2 % |
| mistake located | 16.4 % | 6.6 % |
| telling ratio | 0.99 | 0.84 |

Without a model, the tutor rarely diagnoses the specific error; diagnosis is the model's job. The model-backed run is a single
command (`PROXYAPI_KEY=… node tools/rk3-ped-eval.js --max-rub=20`) and is not reported here.

## 5. Preregistered field experiment (exam week, 08–13.12.2026)

Design (`docs/PREREG-2026-12-07.md`, hashes frozen in `server/lib/lab/prereg.lock.json`):
- **Randomization:** per anonymous browser id, computed on the server (`fmix(FNV-1a(lid|id)) mod 2`). Preparation revealed that plain
  FNV-1a parity makes any two two-arm experiments perfectly confounded, which was fixed before launch.
- **Analysis:** intention-to-treat; Wilson intervals for each arm; Newcombe interval for the difference; Holm correction across hypotheses.
- **Timing:** fixed cut-off at 2026-12-14T00:00Z, with no optional stopping.

The three hypotheses and their primary metrics:
- **H1 (`e2-socratic`).** After a wrong first check: a plain "wrong" message vs. a Socratic question drawn from the step's kernel self-check or
  typical error, with the answer number filtered out. Both arms offer "try again" and "show solution". Primary metric `fix`: a correct retry
  of the same variant within 30 min and before revealing.
- **H2 (`e3-plan`).** After the first check of the day: no card vs. a "plan for tomorrow" card (time slot, .ics). Primary metric `d1`: any
  activity on the next calendar day (Moscow time).
- **H3 (`e4-predict`).** In watch mode, before steps 2, 4 and 6: show the step vs. ask "what comes next?" with three options. Primary metric `solo48`:
  an unaided correct solution of a new variant of the same topic within 48 h.

Participation is anonymous, with no personal data. Opting out (a privacy-page switch or declining the cookie notice) assigns
the control arm and sends nothing. A deviation from the protocol (no separate consent card) was recorded before launch
(PREREG §8). Power is limited: with 50–100 students per arm only effects ≥ 20 pp are detectable (PREREG §3). The week is therefore
reported as a pilot RCT with intervals whatever the significance, and an identical replication is pre-specified for the
spring term.

[AB_RESULTS]

*To fill after 14.12: for H1–H3, n per arm, primary metric k/n with Wilson CI, difference with Newcombe CI, p and Holm-adjusted p,
SRM check, and fidelity (`fb`, `src`). Generate with
`node tools/analyze-ab.js lab.json --asof=2026-12-14T00:00:00Z` on the export `GET /api/admin/lab/export`.*

## 6. Related work

- **Tutor evaluation.** MRBench defines 8 dimensions of tutor responses over 192 dialogues ([arXiv 2412.09416](https://arxiv.org/abs/2412.09416)).
  TutorEval contains 834 expert questions graded by GPT-4 ([Chevalier et al., ICML 2024](https://arxiv.org/abs/2402.11111)).
  MathDial grounds dialogues in student errors ([arXiv 2305.14536](https://arxiv.org/abs/2305.14536)).
- **Pedagogical models.** LearnLM ([arXiv 2412.16429](https://arxiv.org/abs/2412.16429v3)).
  Tutor CoPilot, a field RCT of AI-assisted human tutors: +4 pp mastery overall, +9 pp with weaker tutors
  ([arXiv 2410.03017](https://arxiv.org/abs/2410.03017)).
- **Harms and benefits of unrestricted access.** [Bastani et al., PNAS 2025](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html);
  [Kestin et al., Scientific Reports 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/).
- **Neuro-symbolic geometry.** [AlphaGeometry](https://doi.org/10.1038/s41586-023-06747-5), [AlphaGeometry2](https://arxiv.org/abs/2502.03544).

## 7. Limitations

- **Synthetic tests.** The planted errors and the worst-case leak replies are synthetic. Live-model leak rates and pedagogical scores are
  not yet measured (each is one command plus an API key).
- **Rule-based scoring.** The NachertPedBench rules are coarse. "Mistake noticed" is keyword-based, and the three judge dimensions are
  missing.
- **Leak definition.** It covers labels and numbers, not semantic paraphrase.
- **Gap chains.** They certify 59 % of points. The rest are honestly marked, not proven.
- **Field experiment.** It runs one week in one course, with anonymous ids (a student on two devices counts twice) and limited power.

## 8. Reproducibility

| Result | Command | Source file |
|---|---|---|
| §4.1–4.4 all offline numbers | `node tools/science-numbers.js` | `docs/science/numbers-2026-12-07.md` |
| honesty filter test | `cd server && node --test test/honesty.test.js` | `server/test/honesty.test.js` |
| NachertPedBench | `node tools/rk3-ped-eval.js --offline` | `server/lib/rk3/ped.json` |
| gap chains | `node --test tests/gap.test.js` | `lk/lib/gap.js` |
| A/B analysis | `node tools/analyze-ab.js lab.json --asof=2026-12-14T00:00:00Z` | `lk/lib/ab.js` |
