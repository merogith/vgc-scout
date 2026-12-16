# VGC Scout

[Run battle tests](https://merogith.github.io/vgc-scout/#battles) · [Test a matchup](https://merogith.github.io/vgc-scout/#matchups) · [Build a team](https://merogith.github.io/vgc-scout/#builder) · [Explore meta trends](https://merogith.github.io/vgc-scout/#trends) · [Daily refresh history](https://github.com/merogith/vgc-scout/actions/workflows/scout.yml)

Compare Pokémon Champions VGC tournament rosters and build a six-Pokémon practice team. The page trains a small statistical model in your browser. It works offline after download, without a sign-in or API key. See [the original tool comparison and build plan](RESEARCH.md).

## Try it

1. Start with Heatran and Rillaboom or use **Clear team** to start from scratch. **Paste team** accepts comma-separated names or Showdown blocks separated by blank lines. A full six with moves retains the supplied moves, items, abilities and natures. A member missing all moves falls back to a sample set. A partial import keeps species from the snapshot only. Stat spreads are ignored.
2. Select Balanced, Defensive, Tailwind or Trick Room and choose **Build with AI**. Compare the options, open **View set**, then select **Use this team**. You can also add common partners manually or copy a real roster.
3. Check shared weaknesses and which teammates can switch into each type. Open **All 18 defensive matchups** for individual multipliers. The analysis uses base types before Mega Evolution. Abilities, items, field effects and weather can change the result.
4. On a full team, select **Replace** for a single slot and compare how many shared or uncovered weaknesses remain. This keeps the other five sets when available. **Suggest sets for six** refreshes all six sets. Use **Undo** to go back, **View sets & export** for Showdown text, or **ChatGPT brief** to take the analysis to your own ChatGPT session.
5. In **Meta trends**, compare three Pokémon by day, inspect a point, open the daily table or select a rising or falling Pokémon to plot it. The tournament filter applies to both pages. Time windows apply to the charts and end on the last sampled day.

Team selections stay in the tab and disappear on reload. Check legality and assign Stat Points before playing.

## Battle tests against Limitless teams

1. Choose **Test against Limitless** in the builder or **Paste six** in [Battle tests](https://merogith.github.io/vgc-scout/#battles). Inspect the sets, especially if the model completed a partial team.
2. Select event winners or recurring Top 8 rosters, up to 5, 10 or 20 opponents, and 50, 100 or 250 trials each. All tournament filters apply. Only recorded placements with six distinct species and moves are eligible. The same six in a different order counts once. Winners rank by event size. Top 8 teams rank by number of appearances and best finish. Ties favor bigger, then newer events. Each group uses one original sheet.
3. Choose **Run battle tests**. Each opponent carries equal weight. Both sides independently rank the four and lead pair for each matchup. Each row opens the same plan in Matchups with seed 182 and the same trial count. The hardest rows have the fewest simulated wins. The hardest target is the opposing pick whose best available counter has the lowest attack pressure after a penalty for return damage.
4. Compare the AI suggestions. The browser checks the other five lead pairs in the hardest matchup. For each of six slots it considers an observed alternate moveset and up to two replacements from the Balanced model, keeping the other five sets fixed. It screens each option in 16 trials per opponent with seed 41791. Up to three finalists repeat the original experiment with both sides free to select new plans. Only increases in total simulated wins are shown. Inspect lost coverage, lost roles and the change in wins by opponent.
5. **Apply and retest** changes the practice team. **Undo change** restores the previous six and runs the test again. **Send to builder** transfers the current team for export. Changing filters or the team clears old results.

Treat these experiments as practice ideas. The model tests against the same opponents it used to rank changes. Small differences can be noise and repeated changes can overfit this field. Try another event pool before choosing a change. The simulator and the statistical recommender run locally without a hosted AI service. See the assumptions below.

## Test a matchup

1. Open **Matchups**. A full team with sets carries over from the builder. A partial selection gets suggested sets for the test. Inspect the origin line to see whether a fallback roster was needed. **Send to builder** applies the team.
2. Select a tournament opponent from up to 40 frequent rosters in the current sample or paste six on either side. Each opposing preset uses one submitted sheet. In Matchups, Showdown moves are used. Names without moves use frequent sets from the filtered sample. Unsupported pasted move names are rejected. Tournament sheet moves that cannot be modeled appear in a warning.
3. The first options recommend a four and two leads on each side. All 15 groups of four are ranked against the entire opposing six using expected attack pressure, incoming risk, backup options and support roles. Each four has six possible leads. Change either plan, then select an attack matrix cell for the best modeled move in each direction.
4. **Run simulation** tests the chosen plans in 50, 100, 250 or 500 trials and shows the first turn log. **Compare all six leads** runs 100 trials per pair against the same opposing plan. Select a row to rerun that opening. The seed is fixed for reproducibility. These are exploratory simulations, with no measured correspondence to tournament win rates.

### Simulation assumptions

The original browser model uses a normalized durability score based on base HP and a pressure estimate from move power, offense, defense, type, same-type bonus, accuracy and spread. Each active member chooses a move and target using a noisy short-term score. Reserves replace defeated members at the next turn. Move priority, speed, Tailwind, Trick Room, Protect, Detect, Fake Out, redirection, Helping Hand and two speed-lowering attacks are approximated. Effects on speed update the next turn. The model counts unresolved trials at 12 turns as draws.

It omits switching decisions, friendly fire, most status and secondary effects, Mega Evolution, items, ability effects, weather, terrain, natures, Stat Points and exact game damage calculations. Damaging moves with no listed power receive a rough value of 65. Variable, multi-hit and conditional attacks can be inaccurate. Review the warnings and the actual sets. Neither the chosen four nor the leads are recorded in the source sheets.

The static reference.json contains numerical species attributes and move metadata extracted with build_reference.py from [Pokémon Showdown species](https://github.com/smogon/pokemon-showdown/blob/master/data/pokedex.ts) and [moves](https://github.com/smogon/pokemon-showdown/blob/master/data/moves.ts). Its [MIT license](SHOWDOWN-LICENSE.txt) is embedded in the offline page. These are general reference values and can differ from Champions.

## Regulation filters and event coverage

The default sample accepts M-D API tags and provisional title matches from events with custom or unspecified formats. A title claiming M-D alongside a different regulation is a conflict. The regulation control can include those events, isolate them or show only API-confirmed M-D events. The last choice can legitimately return zero tournaments. Entrant cutoffs of 16, 24 and 64 combine with tournament and best-of-three filters. The earlier sample used 24+ with conflicts included. The source dialog lists all archived events, their API tags and missing sheets.

## What the AI learns

The browser fits a naïve Bayes ranker to the selected sheets, smoothing pair counts with 12 pseudo-observations at the field rate. Neighboring rosters add evidence. Matching at least two kept species adds a vote for each of the other members. Each additional match multiplies the weight by six. The logarithm of the accumulated vote reduces the impact of repeat rosters. A beam search scores partial teams for defensive coverage, support roles, speed control and observed sets. Defensive mode increases the weight of type matchups. Tailwind and Trick Room require the named move. The search avoids duplicate species numbers and held items. Each suggested set comes from one registration, but sets can come from different teams.

For a swap, the search ranks legal candidates under the implemented species and item constraints. It prioritizes avoiding more uncovered types and then avoiding new gaps. The options include the candidate with the fewest uncovered types, when distinct. The preview lists newly exposed types, resolved gaps and changes to tracked support roles. Some replacements still increase risk when no alternative meets all the constraints.

To check the ranker, run \`node evaluate.js 2026-12-12\`. To score the three actual Balanced options on later teams with one member hidden at a time, run \`node benchmark.cjs\`. Its separate unseen group excludes any six-species roster in the training data. The ranking experiment uses species names only and measures reconstruction of registered teams. Team strength, moves and actual wins need separate evaluation.

Base species, types and the type chart in `types.json` come from [Pokémon Showdown](https://github.com/smogon/pokemon-showdown/tree/master/data) under its [MIT license](SHOWDOWN-LICENSE.txt). Unrecognized forms remain in the usage totals and are flagged in the builder.

## Refresh locally

The build requires Python 3.9 or later. The tests and ranker evaluation also use Node.js. No package installation is required.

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

- **Scope.** The daily collector checks the latest 250 VGC listings for public online events with published sheets and at least 16 entrants since 2 December 2026. It reads three additional pages per run when needed and saves a cursor. Up to 36 event requests cover two recent rechecks, new arrivals and an ordered retry queue. It moves rejected listings behind untried ones and retains older tournaments by ID. An M-D API tag qualifies directly. Title matches including M-D, M/D, MD and M D are provisional, and titles with “no restrictions” are excluded. The original API format is preserved. Change the regulation in both the collector and template when the season changes.
- **Time series.** Registrations are pooled by tournament start date in UTC. Zero denotes a sampled day without the selected species. Gaps indicate dates without sampled events. Movers compare equal-length calendar windows at the beginning and end of the range, skipping the middle day for odd lengths. Each window is weighted by team entries. Changes are in percentage points.
- **Freshness.** The page displays the last successful API check. The Sources dialog reports when the underlying sample changed. The GitHub run shows the last attempted refresh. The scheduled job samples recent events and can miss events between runs. Listings may be delayed or corrected after collection. Review the saved pending IDs and the latest check time. A [Limitless webhook](https://docs.limitlesstcg.com/developer/webhooks) requires approval and reports tournament completion.
- **Privacy.** Raw player names and IDs are discarded. Sheets retain their moves, held items, abilities, natures, placing and event link. Public source data can allow reidentification. Keep private practice teams and replays separate from this report.
- **Denominators.** A sheet contributes once per event if it has six distinct named picks. Usage divides by valid sheets. Partner percentages divide by valid sheets containing every selected pick. Top 8 counts recorded finishes of 1–8. Missing placements remain unknown. Larger events receive more weight.
- **Results.** A set must map to two distinct valid sheets and have a unique winner. Draws, double losses, byes and unmatched rows are omitted. Each stored pair is [winning sheet index, losing sheet index] within an event. A core's record only counts sets where exactly one roster contains the core. Administrative wins may be included. A team registration cannot establish which four were brought. Each sheet stores [species, item, ability, nature, moves] for each member.
- **Validation.** The workflow runs tests before and after each refresh. If collection fails the last published dashboard remains available. Check the Actions history and Lakeflow runs for recent failures.

## Daily quality gates and monitoring

The Actions workflow discovers test_quality.py both before and after the API refresh. A failing check prevents publication. The suite includes an offline collector backlog fixture, one generation attempt per event and strategy, replacement checks and browser smoke tests at small and wide widths. Chrome or Edge is required for browser QA. In GitHub Actions its absence is a failure. Each build also tests the 36-cell matchup matrix, all bring-four and lead combinations, sample tournament simulations, mirrored teams, repeatability and the six-lead comparison. The slower recommendation benchmark is separate from the daily checks.

The Databricks notebook records one row per successfully checked snapshot in vgc_scout.refresh_log. Query vgc_scout.monitoring for the latest row, pending count and freshness. A snapshot ages into stale status at 36 hours. The elapsed time covers notebook processing up to monitoring. Jobs run history also includes startup and can show failed attempts. The optional billing query is scoped to this project job and workspace in monitor.py. Change both IDs when forking. The seven-day number is a rolling sum of available DBU entries through the reported date and may lag. Never total these overlapping windows. Null means missing or unavailable billing data. No credentials or billing records are sent to the public site.

~~~sql
SELECT * FROM vgc_scout.monitoring
~~~
