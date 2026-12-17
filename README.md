# VGC Scout

[Analyze a replay](https://merogith.github.io/vgc-scout/#replays) · [Run battle tests](https://merogith.github.io/vgc-scout/#battles) · [Test a matchup](https://merogith.github.io/vgc-scout/#matchups) · [Build a team](https://merogith.github.io/vgc-scout/#builder) · [Explore meta trends](https://merogith.github.io/vgc-scout/#trends) · [Daily refresh history](https://github.com/merogith/vgc-scout/actions/workflows/scout.yml)

Compare Pokémon Champions VGC tournament rosters and build a six-Pokémon practice team. The page trains a small statistical model in your browser. It works offline after download, without a sign-in or API key. See [the original tool comparison and build plan](RESEARCH.md).

## Try it

1. Start with Heatran and Rillaboom or use **Clear team**. Paste up to six comma-separated names or Showdown sets separated by blank lines. Structured imports retain supplied items, abilities, natures, moves and one SP or EV spread. With no moves, missing fields use a compatible tournament example or a provisional set. Missing held items can remain empty. For names alone, use the builder to choose sets.
2. Select Balanced, Defensive, Tailwind or Trick Room and choose **Build with AI**. Compare the options, open **View set**, then select **Use this team**. You can also add common partners manually or copy a real roster.
3. Check shared weaknesses and which teammates can switch into each type. Open **All 18 defensive matchups** for individual multipliers. The analysis uses base types before Mega Evolution. Abilities, items, field effects and weather can change the result.
4. On a full team, select **Replace** for a single slot and compare how many shared or uncovered weaknesses remain. This keeps the other five sets when available. **Suggest sets for six** refreshes all six sets. Use **Undo** to go back, **View sets & export** for Showdown text, or **ChatGPT brief** to take the analysis to your own ChatGPT session.
5. In **Meta trends**, compare three Pokémon by day, inspect a point, open the daily table or select a rising or falling Pokémon to plot it. The tournament filter applies to both pages. Time windows apply to the charts and end on the last sampled day.

Team selections stay in the tab and disappear on reload. Check legality and assign Stat Points before playing.

## Battle tests against Limitless teams

1. Choose **Test against Limitless** in the builder or **Paste six** in [Battle tests](https://merogith.github.io/vgc-scout/#battles). Inspect the sets, especially if the model completed a partial team.
2. Select event winners or recurring Top 8 rosters, up to 5, 10 or 20 opponents, and 50, 100 or 250 trials each. All tournament filters apply. Only recorded placements with six distinct species, eligible items, compatible abilities and known legal moves qualify. Invalid sheets stay in descriptive registration statistics. The same six in a different order counts once. Winners rank by event size. Top 8 teams rank by number of appearances and best finish. Ties favor bigger, then newer events. Each group uses one original sheet.
3. Choose **Run battle tests**. Each opponent carries equal weight. Both sides independently rank the four and lead pair for each matchup. Each row opens the same plan in Matchups with seed 182 and the same trial count. The hardest rows have the fewest simulated wins. The hardest target is the opposing pick whose best available counter has the lowest attack pressure after a penalty for return damage.
4. Compare the AI suggestions. The browser checks all lead pairs for the hardest matchup. It screens up to two replacements and a different set per slot against your field in 16 trials each (seed 41791). Up to three finalists repeat the original experiment. A change must gain at least the largest of 2 wins, 1.5% of the trial count and the square root of half that count, rounded up. This heuristic suppresses small gains. Each finalist also needs a positive gain on up to five additional distinct rosters at seed 917, capped at 100 trials each. Without extra opponents the app labels the second test as a repeat against the same field. Ranked by the sum of the two win-share changes, each suggestion keeps the other five sets fixed.
5. **Apply and retest** changes the practice team. **Undo change** restores the previous six and runs the test again. **Send to builder** transfers the current team for export. Changing filters or the team clears old results.

Treat these experiments as practice ideas. Additional rosters are held out of the first comparison but may contribute to training. Both tests share a simplified model. Even unanimous simulations can favor the wrong team. The simulator and statistical recommender run locally without a hosted AI service.

## Test a matchup

1. Open **Matchups**. A full team with sets carries over from the builder. A partial selection gets suggested sets for the test. Inspect the origin line to see whether a fallback roster was needed. **Send to builder** applies the team.
2. Select a tournament opponent from up to 40 frequent rosters in the current sample or paste six on either side. Each opposing preset uses one submitted sheet. In Matchups, Showdown moves are used. Names without moves use frequent sets from the filtered sample. Unsupported pasted move names are rejected. Tournament sheet moves that cannot be modeled appear in a warning.
3. The first options recommend a four and two leads on each side. All 15 groups of four are ranked against the entire opposing six using expected attack pressure, incoming risk, backup options and support roles. Each four has six possible leads. Change either plan, then select an attack matrix cell for the best modeled move in each direction.
4. **Run simulation** tests the chosen plans in 50, 100, 250 or 500 trials and shows the first turn log. **Compare all six leads** runs 100 trials per pair against the same opposing plan. Select a row to rerun that opening. The seed is fixed for reproducibility. The win share describes these simulated trials. See the separate roster forecast for the historical model.

### Phase 6 replay analysis

Choose **Replays** to open an eight-turn public doubles example. Paste a public Pokémon Showdown replay URL, raw protocol text, or a JSON document with a log field. You can also open a .log, .txt or .json file up to 1 MB. Pick a side, move through the numbered turns and use **Reveal actions** to compare the forecast with what happened. **Full battle summary** includes the result, known members, move categories and recorded knockouts. Use [the source example](https://replay.pokemonshowdown.com/gen9championsvgc2026regmd-2730578804) to compare. The input format follows [the Showdown battle protocol](https://github.com/smogon/pokemon-showdown/blob/master/sim/SIM-PROTOCOL.md).

Pasted logs and files are processed in memory in this tab. URL imports request a public JSON record directly from replay.pokemonshowdown.com and require an internet connection. No sign-in or private replay key is needed. The parser drops chat and player names. It requires doubles, and focused VGC logs work best. Illusion, unusual forced switches, simultaneous effects and moves called by other moves can make some inferred actions or displayed species ambiguous. The HP bars use the fractions reported in the log.

**Opponent predictions.** The model predicts attack, personal protection, support or a direct switch for each active member. It conditions on species, opening turn, previous observed category, whether the member has at most half its HP, and whether the side might have a reserve. Unknown species use the available context. Pivots count as moves. Forced replacements, unobserved choices and unrecognized moves are excluded from training. Estimates do not depend on the names of the players. In **Matchups**, the selected opposing leads get opening estimates. The simulator also samples early protection for members with a modeled guard and an attack. It avoids known priority blocks, and runs each even-sized batch with half the trials in either seat using matched seeds. The displayed trace follows the original orientation.

The December 17 sample comes from the newest 50 public uploads in each of two Showdown formats, gen9championsvgc2026regmd and gen9championsvgc2026regmdbo3. Of these, 99 had a result and at least two usable turns. The first 79 by upload time supplied 1,757 actions. The final 20 supplied 451 test actions. Adjacent games of the same series may overlap the split. The sample is small and spans only a short window. It does not represent every opponent. The included snapshot stores anonymous decision rows as species key, opening flag, low HP flag, previous category, reserve flag, and observed category, grouped by game. Categories are numbered 0 to 3 in the order above. A previous value of -1 indicates no observation. The example stores only battle facts with slot identifiers.

**Training.** The scheduled Databricks notebook trains the action model and an additional regularized logistic model from the frequency of submitted sets, species, partners and other team features. Each UTC day is scored from earlier data only. With a matching checkpoint and at least 500 results, the roster forecast gives 25% weight to familiarity and 75% to the Phase 5.5 blend. The existing limited-history fallback still applies. Simulation results do not feed this probability. Results are stored and checked in vgc_scout.context_models_v1. The static release carries exported coefficients, with no browser connection to Databricks. GitHub calculates new or revised tournament days with the same trainer. The public replay sample is fixed for this release. The daily job does not collect new replays or learn from logs entered on the site.

**Evaluation.** Run `node evaluate6.cjs ../Phase55 additional-events.json results.json` with the December 17 Phase 5.5 checkout, release models and a disjoint sample of sanitized events in the same schema as snapshot/events.json. The script compares the same pairings with 50 trials each and checks seat reversal on a deterministic subset. The additional sample is separate from the main 16-player tournament pool.

### Phase 5.5 changes

**Battle decisions.** Both sides score all 15 groups of four and six possible lead pairs per group. A second pass tests each opening against three distinct opposing lead pairs, with a projected Mega on each side, entry fields, spread risk, speed control and reserve safety. The labels describe the opening pressure. They do not predict which four the opponent will bring.

Voluntary switches resolve before Mega selection. A switch looks at the reserve’s possible reply and its exposure to both rivals. Entry effects and first-action eligibility are tracked separately. U-turn, Volt Switch and Flip Turn pivot on a successful hit with a live reserve. Pivot moves and Parting Shot remain active when tactical switches are disabled. Attacks tagged for all adjacent targets can hit the ally. Tailwind considers the partner and speed changes can reorder remaining actions. The practice model includes selected recovery, setup, burn, recoil and stat changes. Guard variants share a simplified protection model.

**Stat Points.** When no opposing spread is supplied, the optimizer compares an even spread with a fast spread, a defensive spread and an offensive spread. It weighs their mean score at 70% and their worst score at 30%. The speed goal prioritizes moving first across all selected scenarios when possible. The Trick Room option reverses speed comparisons at equal priority. Supplied spreads take precedence. These scenarios are assumptions for the selected attacks. The simulation still uses an even spread where points are missing. The calculator settings only change the team after you apply the proposed spread.

**Databricks and browser forecasts.** The daily VGC_Scout notebook trains a second model in model55.py and verifies versioned coefficients in `vgc_scout.forecast_models_v1`. Its nine signals cover species, items, natures, moves, individual sets, partner pairs, rosters, complete teams and opposing species matchups. For every UTC day, compute signals from earlier days only, score the day, then update the model. The notebook returns aggregate data and coefficient checkpoints, with no player identifiers. Evaluation columns on the Delta table measure this component alone.

The site uses the matching [published checkpoints](snapshot/models55.json) for the corresponding history. Each release export is compared with a local rebuild. When new results arrive or an event is revised, the GitHub build runs the same trainer for missing or changed checkpoints. The Databricks job independently recomputes them on schedule. There is no live Databricks endpoint or secret in the browser. The forecast identifies the source. Filtered samples without a matching checkpoint and histories below 500 pairs use the local roster model, with the forecast suppressed below 100 pairs.

The combined forecast averages the two models equally. Below 55% for the favored team the page marks the result too close to call. Starting at 60% it labels the favorite. These are exploratory labels. Neither model observes the chosen leads, player skill or SP allocations. Opponent dates exclude the whole event day from training. Pasted rivals use the available selected history.

**Repeat the comparisons.** Run `node evaluate55.cjs` with the release snapshot and its model file for fixed and rolling predictions. To evaluate another snapshot, supply its event and model file paths in that order. Run `node benchmark55.cjs PATH_TO_PHASE_5 results.json 2` with a separate Phase 5 checkout at 0176d8e. It uses that checkout’s events, repeats seed 182 with the previous plans, switches off and sides reversed, and evaluates five seeds for the new automatic choices. These longer diagnostics are independent of daily CI.

### Phase 5 tools

- **Roster forecast** uses selected Limitless results from before the opponent’s UTC event day. Pasted rivals use all eligible selected history. Conflicting regulations are excluded. Fewer than 100 pairings produces a limited-history notice. The browser fits a regularized paired logistic model with species, pairs, complete rosters, moves, abilities and items. It does not use participant identities, placements, actual leads or SPs. The forecast stays the same when you only change a spread or lead.
- **Damage & Stat Points** compares attacks from full HP using the [Smogon Champions calculator](https://github.com/smogon/damage-calc/blob/master/calc/src/mechanics/champions.ts). The self-contained [browser bundle](calc-vendor.js) includes the MIT notice and both production scripts from [@smogon/calc 0.12.0](https://www.npmjs.com/package/@smogon/calc/v/0.12.0). Calculation uses Champions rules, M-D form stats and power overrides, and extra species and move metadata from the library’s generation 9 data. Check the rolls for each hit. KO chances assume the move lands and exclude survival items. Variable hit counts use calculator defaults. Set entry weather, terrain and attack stages manually. Field controls only affect this panel.
- **Find spread** scores legal allocations across HP, Speed and the attack and defense relevant to the selected moves. The score weighs KO rolls, damage relative to HP, survival and the Speed threshold. Choose a priority, inspect the tradeoff, then apply or undo. Speed mode requires strictly outrunning the opponent at equal priority when feasible. The optimizer keeps the existing nature, moves, item and ability. It is specific to the two attacks. Moves with coupled Speed, Attack or HP dependencies can make optimization unavailable. **Send to builder** carries the spread into the export.
- **Allow tactical switches** compares incoming damage, reserve HP, turn order, trapping and a possible immediate KO. Both sides can pivot up to four times with a turn between tactical switches. The first trial records the predicted incoming hit and change in damage. Disable the option to compare a plan without these switches. All supported pivot moves can still switch. Battle tests always enable tactical switching.

### Checking predictions

Run `node prediction.cjs` to fit on events before December 12, 2026 UTC and evaluate later pairings in the current snapshot. The script runs 50 trials per pairing with a deterministic side assignment. Pass a directory containing an older checkout to score that simulator on the same snapshot. Set the environment variable `FORECAST_ONLY=1` for the fast forecast-only check. Ties count as half a correct prediction in `tieAdjusted`. Lower Brier scores mean lower average squared probability error.

With [the frozen snapshot](https://github.com/merogith/vgc-scout/tree/794a72db776351e19632ce22c2863ef3120b9d49), 30 earlier events supplied 4,204 training pairs and 14 later events supplied 1,866 test pairs. Phase 4.5 simulated shares matched 52.3% of results (Brier 0.357). Phase 5 simulated shares matched 51.6% (0.351). The separate Phase 5 roster forecast matched 53.9% (0.246). Always predicting 50% gives a Brier score of 0.250. Rosters can repeat across periods. This short retrospective comparison cannot establish a lasting improvement. Daily checks log a moving time split, check symmetry and time isolation, and exercise each eligible attacking learnset against a reference defender.

### Simulation assumptions

The model estimates level 50 statistics from base stats, natures and supplied spreads. Imports accept SPs (up to 32 per stat, 66 total) and EVs (up to 252 per stat, 510 total) using floor((EV + 4) / 8) for each converted value. Missing spreads assume 11 points per stat. The planning matrix uses base forms and selected abilities. Each side uses at most one Mega form in trials, choosing the first eligible stone holder staying in after switches. Pressure depends on attack, defense, type, accuracy, spread and priority. Reserve order follows coverage with stable form ordering. In Matchups, swap reserves to test a different plan. Unfinished runs count as draws after 12 turns.

The trial model uses the same damage library with discrete rolls and accounts for selected effects such as Intimidate, weather, screens, Wide Guard, Encore, Substitute and Parting Shot. It still simplifies strategy, timing, item consumption, multi-hit targeting, variable moves and secondary effects. Unsupported moves and some abilities are omitted. Some damage and position changes are approximate. No actual four, leads or turn records are available in these registrations.

### Phase 4.5 data and eligibility

The pinned [M-D regulation](https://news.pokemon-home.com/en/page/878.html) supplies the [eligible forms](https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/pokemon.html) and [held items](https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/item.html). The [Champions learnsets and move data](https://github.com/smogon/pokemon-showdown/tree/71f3f3178ae50583272f9686a29c6c3a877f3e6f/data/mods/champions) and [species data](https://github.com/smogon/pokemon-showdown/blob/71f3f3178ae50583272f9686a29c6c3a877f3e6f/data/pokedex.ts) are used under the repository’s MIT license. Run `python build_rules.py` to rebuild regulation.json. The reference is bundled offline. It needs review before another regulation. Checks cover species and item uniqueness, move compatibility, natures, abilities and recognized spreads. This does not certify every in-game interaction or event-specific restriction. See [SP allocation](https://www.pikalytics.com/guides/stat-points) for the point budget.

The static reference.json contains numerical species attributes and move metadata extracted with build_reference.py from [Pokémon Showdown species](https://github.com/smogon/pokemon-showdown/blob/master/data/pokedex.ts) and [moves](https://github.com/smogon/pokemon-showdown/blob/master/data/moves.ts). Its [MIT license](SHOWDOWN-LICENSE.txt) is embedded in the offline page. These are general reference values and can differ from Champions.

## Regulation filters and event coverage

The default sample accepts M-D API tags and provisional title matches from events with custom or unspecified formats. A title claiming M-D alongside a different regulation is a conflict. The regulation control can include those events, isolate them or show only API-confirmed M-D events. The last choice can legitimately return zero tournaments. Entrant cutoffs of 16, 24 and 64 combine with tournament and best-of-three filters. The earlier sample used 24+ with conflicts included. The source dialog lists all archived events, their API tags and missing sheets.

## What the AI learns

The browser fits a naïve Bayes ranker to the selected sheets, smoothing pair counts with 12 pseudo-observations at the field rate. Neighboring rosters add evidence. Matching at least two kept species adds a vote for each of the other members. Each additional match multiplies the weight by six. The logarithm of the accumulated vote reduces the impact of repeat rosters. A beam search scores partial teams for defensive coverage, support roles, speed control and observed sets. Defensive mode increases the weight of type matchups. Tailwind and Trick Room require the named move. The search avoids duplicate species numbers and held items. Observed sets can come from different registrations. A locked species lacking examples receives a labeled provisional set using its learnset and base stats. Check these moves and choose an item before playing.

For a swap, the search ranks legal candidates under the implemented species and item constraints. It prioritizes avoiding more uncovered types and then avoiding new gaps. The options include the candidate with the fewest uncovered types, when distinct. The preview lists newly exposed types, resolved gaps and changes to tracked support roles. Some replacements still increase risk when no alternative meets all the constraints.

To check the ranker, run \`node evaluate.js 2026-12-12\`. To score the three actual Balanced options on later teams with one member hidden at a time, run \`node benchmark.cjs\`. Its separate unseen group excludes any six-species roster in the training data. The ranking experiment uses species names only and measures reconstruction of registered teams. Team strength, moves and actual wins need separate evaluation.

Base species, types and the type chart in `types.json` come from [Pokémon Showdown](https://github.com/smogon/pokemon-showdown/tree/master/data) under its [MIT license](SHOWDOWN-LICENSE.txt). Unrecognized forms remain in the usage totals and are flagged in the builder.

## Refresh locally

The build requires Python 3.9 or later. Use Node.js 22 or later for the tests and ranker evaluation. No package installation is required.

```sh
python -m unittest -v
python scout.py
python scout.py --refresh
```

The first command runs local tests. The second rebuilds the page offline. The last reads the [public tournament API](https://docs.limitlesstcg.com/developer/tournaments.html), updates `snapshot/events.json` after a successful check and regenerates `site/index.html`. Keep the script and template in the same folder. The report itself is portable.

## GitHub and Databricks

1. Put the **contents** of this folder in a GitHub repository. Include `.github/workflows/scout.yml` and the snapshot. The generated `site/` folder is intentionally ignored by Git because the workflow rebuilds it. Start with a private repository if you want to limit access.
2. In [GitHub Actions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow), choose **Build VGC Scout** and **Run workflow** from the default branch. Download the **vgc-report** artifact to check its HTML and snapshot. No personal token or OpenAI key is required.
3. For automatic updates, set repository **Actions variables** using the table below. Each feature is off unless its value is exactly `true`. For a private prototype using Databricks, enable only the first two.
4. In Databricks, set up a [Lakeflow Job with a remote Git source](https://docs.databricks.com/aws/en/jobs/git). Link GitHub if the repository is private. Select the repository and default branch, then the root notebook `VGC_Scout` (source file `VGC_Scout.py`). Use serverless compute or a recent compatible runtime. [Runtime 14 and later use the notebook directory](https://docs.databricks.com/aws/en/files/cwd-dbr-14) for relative files. Keep `lakehouse_rows.py` and the snapshot directory beside the notebook.
5. The notebook defaults to `save_delta=yes` and creates the dedicated `vgc_scout` schema in the current catalog. Set `save_delta=no` for a read-only preview. Creating and updating tables and views requires write access. It [merges by event ID](https://docs.databricks.com/aws/en/delta/merge) into `vgc_scout.events_v1` and updates an event only if the input snapshot is newer. Earlier events remain available in the table. Query `vgc_scout.team_usage` for per-event usage and Top 8 counts. The on-screen queries intentionally use the incoming snapshot. Schedule after the GitHub job, for example 06:30 UTC, and check the latest tournament date. Scheduled workflows may run late.

| Repository variable | When enabled |
| --- | --- |
| `SCOUT_DAILY` | Attempts collection once daily at 05:23 UTC. Manual runs remain available. |
| `SCOUT_SYNC` | Commits each successful check with the latest snapshot to the default branch for Databricks. Requires Actions write permission and compatible branch rules. Never force-pushes. |
| `SCOUT_PAGES` | Publishes the regenerated static HTML from the default branch. First set the [Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) to **GitHub Actions** on an eligible repository. Review the data before publishing. |

The browser report and notebook read the same snapshot independently. Pages does not query Databricks. The saved notebook run verifies the number of registered slots and the daily history grid. To explore the daily view in Databricks, run

```sql
SELECT event_day, species, events, teams, appearances, top8_sheets, usage_pct
FROM vgc_scout.daily_usage
WHERE species IN ('Heatran', 'Rillaboom', 'Sneasler')
ORDER BY event_day, species
```

Only the optional save job requests repository write permission. If the branch is protected, use a reviewed snapshot update instead. No passwords, ChatGPT cookies or deployment keys belong in the repository.

## Data definitions and limits

- **Scope.** The daily collector checks the latest 250 VGC listings for public online events with published sheets and at least 16 entrants since 2 December 2026. It reads three additional pages per run when needed and saves a cursor. Up to 36 event requests cover two recent rechecks, up to four rotating historical reviews, new arrivals and an ordered retry queue. It moves rejected listings behind untried ones and retains older tournaments by ID. An M-D API tag qualifies directly. Title matches including M-D, M/D, MD and M D are provisional, and titles with “no restrictions” are excluded. The original API format is preserved. Change the regulation in both the collector and template when the season changes. Rechecks can remove events that disappear, change eligibility or lose published sheets. Network failures stop publication. The active_events view in Databricks reflects current event IDs while the historical Delta table retains older rows. Only the reviewed events can be corrected in each run.
- **Time series.** Registrations are pooled by tournament start date in UTC. Zero denotes a sampled day without the selected species. Gaps indicate dates without sampled events. Movers compare equal-length calendar windows at the beginning and end of the range, skipping the middle day for odd lengths. Each window is weighted by team entries. Changes are in percentage points.
- **Freshness.** The page displays the last successful API check. The Sources dialog reports when the underlying sample changed. The GitHub run shows the last attempted refresh. The scheduled job samples recent events and can miss events between runs. Listings may be delayed or corrected after collection. Review the saved pending IDs and the latest check time. A [Limitless webhook](https://docs.limitlesstcg.com/developer/webhooks) requires approval and reports tournament completion.
- **Privacy.** Raw player names and IDs are discarded. Sheets retain their moves, held items, abilities, natures, placing and event link. Public source data can allow reidentification. Keep private practice teams and replays separate from this report.
- **Denominators.** A sheet contributes once per event if it has six distinct named picks. Usage divides by valid sheets. Partner percentages divide by valid sheets containing every selected pick. Top 8 counts recorded finishes of 1–8. Missing placements remain unknown. Larger events receive more weight.
- **Results.** A set must map to two distinct valid sheets and have a unique winner. Draws, double losses, byes and unmatched rows are omitted. Each stored pair is [winning sheet index, losing sheet index] within an event. A core's record only counts sets where exactly one roster contains the core. Administrative wins may be included. A team registration cannot establish which four were brought. Each sheet stores [species, item, ability, nature, moves] for each member.
- **Validation.** The workflow runs tests before and after each refresh. If collection fails the last published dashboard remains available. Check the Actions history and Lakeflow runs for recent failures.

## Daily quality gates and monitoring

The Actions workflow discovers test_quality.py both before and after the API refresh. A failing check prevents publication. The suite includes an offline collector backlog fixture, one generation attempt per event and strategy, replacement checks and browser smoke tests at small and wide widths. Chrome or Edge is required for browser QA. In GitHub Actions its absence is a failure. Each build also tests the 36-cell matchup matrix, all bring-four and lead combinations, sample tournament simulations, mirrored teams, repeatability and the six-lead comparison. The slower recommendation benchmark is separate from the daily checks. Phase 4.5 adds test_release.py and test_release.cjs, including withdrawal fixtures, all eligible forms, spread preservation, fixed-seed permutation checks, common battle effects and validation on extra opponents.

The Databricks notebook records one row per successfully checked snapshot in vgc_scout.refresh_log. Query vgc_scout.monitoring for the latest row, pending count and freshness. A snapshot ages into stale status at 36 hours. The elapsed time covers notebook processing up to monitoring. Jobs run history also includes startup and can show failed attempts. The optional billing query is scoped to this project job and workspace in monitor.py. Change both IDs when forking. The seven-day number is a rolling sum of available DBU entries through the reported date and may lag. Never total these overlapping windows. Null means missing or unavailable billing data. No credentials or billing records are sent to the public site.

~~~sql
SELECT * FROM vgc_scout.monitoring
~~~
