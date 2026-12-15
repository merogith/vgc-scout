# VGC Scout

[Build a team](https://merogith.github.io/vgc-scout/#builder) · [Explore meta trends](https://merogith.github.io/vgc-scout/#trends) · [Daily refresh history](https://github.com/merogith/vgc-scout/actions/workflows/scout.yml)

Compare Pokémon Champions VGC tournament rosters and build a six-Pokémon practice team. The page trains a small statistical model in your browser. It works offline after download, without a sign-in or API key. See [the original tool comparison and build plan](RESEARCH.md).

## Try it

1. Start with Heatran and Rillaboom or use **Clear team** to start from scratch. **Paste team** accepts comma-separated names or Showdown blocks separated by blank lines. It imports species from the snapshot only. Moves, stats, abilities and items in the paste are ignored.
2. Select Balanced, Defensive, Tailwind or Trick Room and choose **Build with AI**. Compare the options, open **View set**, then select **Use this team**. You can also add common partners manually or copy a real roster.
3. Check shared weaknesses and which teammates can switch into each type. Open **All 18 defensive matchups** for individual multipliers. The analysis uses base types before Mega Evolution. Abilities, items, field effects and weather can change the result.
4. On a full team, select **Replace** for a single slot and compare how many shared or uncovered weaknesses remain. This keeps the other five sets when available. **Suggest sets for six** refreshes all six sets. Use **Undo** to go back, **View sets & export** for Showdown text, or **ChatGPT brief** to take the analysis to your own ChatGPT session.
5. In **Meta trends**, compare three Pokémon by day, inspect a point, open the daily table or select a rising or falling Pokémon to plot it. The tournament filter applies to both pages. Time windows apply to the charts and end on the last sampled day.

Team selections stay in the tab and disappear on reload. The builder does not check legality, assign Stat Points, simulate battles or predict wins. Verify the proposed sets before playing.

## What the AI learns

`engine.js` fits a naïve Bayes ranker to the selected sheets. Each candidate starts with its usage rate. Observed teammate frequencies adjust its score, with 12 pseudo-observations at the field rate to reduce the influence of rare pairs. A beam search scores partial teams for defensive coverage, support roles, speed control and observed sets. Defensive mode increases the weight of type matchups. Tailwind and Trick Room require the named move. The search avoids duplicate species numbers and duplicate held items and can return up to three options. Each suggested set comes from one registration, but sets can come from different teams. The synergy multiplier compares observed pair frequency with the product of individual usage rates.

To check the ranker, run `node evaluate.js 2026-12-12`. It trains on earlier UTC dates and hides one teammate at a time on later sheets. On the first 40-event backfill, 2,329 training sheets and 689 later sheets produced 4,134 hidden picks. The top three candidates contained the missing pick 2,601 times (62.9%). Ranking available picks by popularity alone found 1,279 (30.9%). The same roster can occur in multiple events. This measures how well the ranker reconstructs registered teams. Team strength, moves and the final search need separate evaluation.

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

- **Scope.** The daily collector checks the latest 250 VGC listings for public online events with published sheets and at least 24 entrants since 2 December 2026. It examines up to 12 events per run, prioritizing missing events and then rechecking up to two recent events. It retains older tournaments by ID. An M-D API tag qualifies directly. Title matches including M-D, M/D, MD and M D are provisional, and titles with “no restrictions” are excluded. The original API format is preserved. Change the regulation in both the collector and template when the season changes.
- **Time series.** Registrations are pooled by tournament start date in UTC. Zero denotes a sampled day without the selected species. Gaps indicate dates without sampled events. Movers compare equal-length calendar windows at the beginning and end of the range, skipping the middle day for odd lengths. Each window is weighted by team entries. Changes are in percentage points.
- **Freshness.** The page displays the last successful API check. The Sources dialog reports when the underlying sample changed. The GitHub run shows the last attempted refresh. The scheduled job samples recent events and can miss events between runs. For full history, add pagination, a durable cursor, a late-correction window and retries based on response headers. A [Limitless webhook](https://docs.limitlesstcg.com/developer/webhooks) requires approval and reports tournament completion.
- **Privacy.** Raw player names and IDs are discarded. Sheets retain their moves, held items, abilities, natures, placing and event link. Public source data can allow reidentification. Keep private practice teams and replays separate from this report.
- **Denominators.** A sheet contributes once per event if it has six distinct named picks. Usage divides by valid sheets. Partner percentages divide by valid sheets containing every selected pick. Top 8 counts recorded finishes of 1–8. Missing placements remain unknown. Larger events receive more weight.
- **Results.** A set must map to two distinct valid sheets and have a unique winner. Draws, double losses, byes and unmatched rows are omitted. Each stored pair is [winning sheet index, losing sheet index] within an event. A core's record only counts sets where exactly one roster contains the core. Administrative wins may be included. A team registration cannot establish which four were brought. Each sheet stores [species, item, ability, nature, moves] for each member.
- **Validation.** The workflow runs tests before and after each refresh. If collection fails the last published dashboard remains available. Check the Actions history and Lakeflow runs for recent failures.
