# VGC Scout

[Open VGC Scout](https://merogith.github.io/vgc-scout/) · [Daily refresh history](https://github.com/merogith/vgc-scout/actions/workflows/scout.yml)

Compare Pokémon Champions VGC tournament rosters and build a six-Pokémon practice team. The page runs entirely in your browser. You can also build an offline copy with Python. There is no account sign-in, model call, or private player database. See [the tool comparison and build plan](RESEARCH.md).

## Try it

1. Start with Heatran and Rillaboom. Switch between all events and best-of-three events to see how the third partner changes.
2. Select a partner with **+**, inspect a submitted example or choose **Use this six**. Removing a selection widens the pool.
3. **Paste team** accepts comma-separated names and common Showdown blocks separated by blank lines. It only imports species found in the snapshot. Forms and nicknames may need editing. It ignores custom moves, stats, abilities and items.
4. Open **ChatGPT brief**, copy it, then paste it in ChatGPT with your own sets and practice goals. A submitted example is included when available. It may have different moves from your team.

The report shows observed co-occurrence and records. It does not check legality, run any battle, estimate a human win probability or generate AI output. Team selections are local to the tab and disappear on reload. Publishing the report makes the embedded tournament sample public.

## Refresh locally

Python 3.9 or later is sufficient. From this folder, run the following commands in order.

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

The browser report and notebook read the same snapshot independently. Pages does not query Databricks. Only the optional save job requests repository write permission. If the branch is protected, use a reviewed snapshot update instead. No passwords, ChatGPT cookies or deployment keys belong in the repository.

## Data definitions and limits

- **Scope.** The collector reads one page of 100 recent VGC events, examines up to 12 title or format matches with at least 30 players, then takes up to eight public online events with usable sheets. A title containing M-D, M/D or M D is provisional. The API format is preserved. The sample is intentionally narrow. Change the regulation in both the collector and template when the season changes.
- **Freshness.** The page displays the last successful API check. The Sources dialog reports when the underlying sample changed. The GitHub run shows the last attempted refresh. The scheduled job samples recent events and can miss events between runs. For full history, add pagination, a durable cursor, a late-correction window and retries based on response headers. A [Limitless webhook](https://docs.limitlesstcg.com/developer/webhooks) requires approval and reports tournament completion.
- **Privacy.** Raw player names and IDs are discarded. Sheets retain their moves, held items, abilities, natures, placing and event link. Public source data can allow reidentification. Keep private practice teams and replays separate from this report.
- **Denominators.** A sheet contributes once per event if it has six distinct named picks. Usage divides by valid sheets. Partner percentages divide by valid sheets containing every selected pick. Top 8 counts recorded finishes of 1–8. Missing placements remain unknown. Larger events receive more weight.
- **Results.** A set must map to two distinct valid sheets and have a unique winner. Draws, double losses, byes and unmatched rows are omitted. Each stored pair is [winning sheet index, losing sheet index] within an event. A core's record only counts sets where exactly one roster contains the core. Administrative wins may be included. A team registration cannot establish which four were brought. Each sheet stores [species, item, ability, nature, moves] for each member.
- **Validation.** The workflow runs tests before and after each refresh. If collection fails the last published dashboard remains available. Check the Actions history and Lakeflow runs for recent failures.
