# Building a Pokémon Champions VGC coach

Research and sample dated 14 December 2026. Recommendations use published features and a direct test of the Limitless Play API. No controlled comparison of bot strength was performed.

## Start with a player decision

Let a player lock a core and ask, “If I change one slot, which matchups get better, and what do I give up?” Save each team version, the exact tournament sample, and the player's practice results. Show which recommendations held up on opponents the optimizer had never seen. A history of personal, reproducible tests would give players a reason to return.

[Wisp](https://wispcoach.com/teams/test) already describes testing versus common teams. It also offers [lead and spread analysis](https://wispcoach.com/teams/matchups) and [AI-modified teams](https://wispcoach.com/meta/evolved). A generic team generator or meta win rate would overlap substantially.

## What to study

| Job | Best starting points for this project | What to borrow |
| --- | --- | --- |
| Practice and replay review | [Wisp](https://wispcoach.com/) and [PokéBase](https://pokebase.app/pokemon-champions/battle-sim) | Explain pivotal turns. Compare one replay with the batch result. |
| Batch testing | [ChampionsHub](https://championshub.gg/battle-bot) and [ChampTeams](https://champteams.gg/landing) | Set both rosters, review outcomes, and show damage and speed checks in the same workflow. Check rules compatibility before comparing results. ChampionsHub displays a 508 EV budget. |
| Measuring bots | [pkmn.ai Arena](https://pkmn.ai/arena/stats/) and [Champions Lab project](https://github.com/jth1011/ChampionsLab) | Report the ruleset, decision time, crashes, opponents and games played. The lab's simulation counts are self-reported. A large simulation count alone says little about accuracy. |
| Starting a team | [AI Team Builder](https://aiteambuilder.com/) and [allpokemon.info](https://allpokemon.info/) | Begin with favorite Pokémon or a theme. Preserve locked picks. Check regulation, learnsets, item rules and spreads before export. |
| Completing a team | [PokeSynergy](https://pokesynergy.app/home), [Pokéos](https://www.pokeos.com/teambuilder) and [Stratagem](https://stratagemvgc.app/en) | Show why the next slot helps with threats, speed control and damage. Use Champions Stat Points and separate ruleset versions. |
| Choosing four | [Bring Four](https://bringfour.com/about), [RotomPicks](https://rotompicks.com/en/matchup/) and [Stratagem](https://stratagemvgc.app/en) | Compare a lead pair and two in back. Label ladder observations separately. RotomPicks illustrates a copyable prompt. Its linked matchup page describes M-C. |
| Tournament and ladder statistics | [MunchStats](https://www.munchstats.com/about/), [Pikalytics](https://www.pikalytics.com/), [Pokémon Zone](https://www.pokemon-zone.com/champions/team-cores/) and [MetaVGC](https://metavgc.com/) | Make the data source, date range, format and sample size visible. Show teammate frequency, spreads, repeated rosters and tournament context. |
| On-screen coaching | [Questie](https://www.questie.ai/gaming-ai/pokemon-champions) | Screen interpretation is a separate project. Start with voluntary post-match review and private practice. Check each event's rules before considering in-match features. |

These sites are feature references. Do not assume a website provides an API or permission to replicate its database.

## What a real data feed can tell us

[Limitless Play](https://docs.limitlesstcg.com/developer.html) permits keyless tournament queries under its rate limits. Start with [the VGC listing](https://play.limitlesstcg.com/api/tournaments?game=VGC&limit=10). Fetch [details, standings and pairings](https://docs.limitlesstcg.com/developer/tournaments.html) for each relevant ID. Read the response rate headers and cache results. The [approved webhook](https://docs.limitlesstcg.com/developer/webhooks) only announces the end of a tournament. This is a practical way to refresh the meta after events. It does not provide in-game turn telemetry.

The included snapshot uses eight online events from 11–14 December UTC. All eight named M-D in their titles. Six had a CUSTOM API tag and two had M-C. For example, compare the [Sketch Academy details](https://play.limitlesstcg.com/api/tournaments/6b15c83b13afd1a674545adb/details) with the [public standings](https://play.limitlesstcg.com/tournament/6b15c83b13afd1a674545adb/standings). The report's Sources window links all eight events. No Stat Point spreads, turn logs, or actual bring-four choices appeared in these sheets. The [official announcement](https://www.pokemon.com/us/news/regulation-set-m-d-is-now-live-in-pokemon-champions) establishes the regulation. It does not verify each event's rules.

| Observed sample | All events | BO3 throughout |
| --- | ---: | ---: |
| Events | 8 | 7 |
| Six-Pokémon teams | 833 | 726 |
| Decisive sets with two known teams | 2,024 | 1,745 |
| Teams with Heatran and Rillaboom | 266 | 237 |
| Also chose Sneasler | 139 (52.3%) | 118 (49.8%) |
| Also chose Primarina | 133 (50.0%) | 123 (51.9%) |
| Pair's record excluding mirrors | 404–472 | 348–416 |

One mixed-format tournament changes the third partner ranking. The observed margins are small, and the samples overlap. Use them to shortlist both options for testing. They cannot establish which partner causes more wins.

For major events, check [Limitless VGC Standings](https://standings.limitlessvgc.com/) separately. For ladder analysis, [Smogon monthly JSON](https://www.smogon.com/stats/2026-11/chaos/) is useful when the exact format is available. The November files include M-C, so they should stay outside an M-D sample. Use permitted replays or a player's own logs for actual leads, switches and actions. Mark unrevealed slots as unknown.

## Where each component runs

| Component | Recommended role |
| --- | --- |
| GitHub | Version control, tests, scheduled collection, and an optional [static Pages report](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Keep private submissions off public branches. |
| Databricks | The main analytics store. A [Git-backed Lakeflow Job](https://docs.databricks.com/aws/en/jobs/git) reads the snapshot. Delta retains event history. Add versioned team variants, practice results and experiment metrics later. |
| Practice worker | For later experiments, use a separate compute worker for an existing compatible simulator. Keep the engine version, policies, selected four and random seeds with every result. Databricks can analyze returned logs in batches. |
| Public interaction | A static browser page can filter data and prepare a report locally. Add an authenticated backend and job queue for on-demand cloud computation. [Databricks Apps](https://docs.databricks.com/aws/en/dev-tools/databricks-apps/permissions/) require account authentication. [Free Edition](https://docs.databricks.com/aws/en/getting-started/free-edition-limitations) is non-commercial, restricts outbound access and stops apps after up to 24 hours. |

### How to use your ChatGPT account

- **Personal work.** Use [Codex with ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) for code, tests and troubleshooting. [Cloud tasks](https://learn.chatgpt.com/docs/cloud) can use a connected GitHub repository when the account is eligible. Copy the report's brief into ChatGPT for coaching. Neither the Python collector nor the report requires an OpenAI API key.
- **An installed personal or open-source coach.** Consider [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) for supported clients. A user grants access to their own plan for eligible requests, subject to limits. The documentation gives a separate route for remotely hosted and paid applications.
- **Hosted AI.** For unattended summaries or an online coach serving others, budget for [separate API billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) or another model endpoint. Keep a project key on the server and apply per-user cost limits. Start with the [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart). Call a model once per requested explanation after computing the evidence.

## How to test a suggested change

1. **Validate.** Parse the complete sets and require the target ruleset. The [Showdown format definitions](https://github.com/smogon/pokemon-showdown/blob/master/config/formats.ts) list M-D doubles and BO3. Pin a compatible release or commit. Check [damage ranges](https://github.com/smogon/damage-calc) against known Champions examples before relying on them. Label any assumed opponent spreads.
2. **Benchmark.** Pick ten representative opponent teams and reserve additional teams for a final check. Use an existing [simulator interface](https://github.com/smogon/pokemon-showdown/blob/master/sim/SIMULATOR.md) and two defined decision policies. The rules engine alone cannot choose good plays. Begin with 20 seeds per opponent, two policies and two team versions for 800 simulated games. This is a screening budget, not a precision guarantee. Evaluate adaptive BO3 sets separately.
3. **Compare fairly.** Keep the same opponents, seeds and policies for the original and modified team. Change one item, move, spread or slot. Report per-matchup changes, the weighting method, and uncertainty. Increase the sample before trusting close calls. Recheck finalists on held-out opponents and alternative plausible spreads.
4. **Explain.** Show what improved, which matchup got worse and one replay to review. Store human practice results separately from bot games. Ask for feedback after actual practice and retain the old version for rollback.

The supplied code covers data collection, team exploration, prompt preparation and an optional Databricks import. These simulation and coaching steps are the next development phase.
