# Databricks notebook source
# MAGIC %md
# MAGIC # VGC Scout
# MAGIC Run from a Git source containing this notebook and its sibling files.
# MAGIC The scheduled job saves one row per tournament in the vgc_scout schema.
# MAGIC Set **save_delta** to **no** for a read-only preview.
# MAGIC The summaries below always show the current file, including in preview mode.

# COMMAND ----------

import json
import time
from monitor import measure
started_at = time.monotonic()
from pathlib import Path
from lakehouse_rows import SCHEMA, event_rows
from model55 import train
from model6 import train_release
from model65 import train65
from model7 import train as train7, encode as encode7, source as source7, validation as validation7
from replay_feed import history as replay_history
import gzip
import base64
from hashlib import sha256

dbutils.widgets.dropdown("save_delta", "yes", ["yes", "no"])
events_bytes = (Path.cwd() / "snapshot" / "events.json").read_bytes()
snapshot = json.loads(events_bytes)
rows = event_rows(snapshot)
print("Limitless checked", snapshot.get("checkedAt", snapshot["capturedAt"]))
incoming = spark.createDataFrame(rows, schema=SCHEMA)
incoming.createOrReplaceTempView("scout_incoming")
display(spark.sql("""
SELECT event_id, start_utc, event_name, api_format, regulation_basis, match_format,
       platform, valid_sheets, players, size(sets) AS decided_sets, captured_at
FROM scout_incoming ORDER BY start_utc DESC
"""))

# COMMAND ----------

if dbutils.widgets.get("save_delta") == "yes":
    spark.sql("CREATE SCHEMA IF NOT EXISTS vgc_scout")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.events_v1 USING DELTA
        AS SELECT * FROM scout_incoming WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.events_v1 AS dest USING scout_incoming AS src
        ON dest.event_id = src.event_id
        WHEN MATCHED AND src.captured_at > dest.captured_at THEN UPDATE SET *
        WHEN NOT MATCHED THEN INSERT *
    """)
    # Keep historical Delta rows intact, but only expose the current active IDs in usage views.
    spark.sql("""
        CREATE OR REPLACE TABLE vgc_scout.active_ids USING DELTA
        AS SELECT DISTINCT event_id FROM scout_incoming
    """)
    spark.sql("""
        CREATE OR REPLACE VIEW vgc_scout.active_events AS
        SELECT e.* FROM vgc_scout.events_v1 e
        JOIN vgc_scout.active_ids a ON a.event_id=e.event_id
    """)
    display(spark.sql("""
        SELECT count(*) AS stored_events, sum(valid_sheets) AS stored_sheets,
               sum(size(sets)) AS decided_sets FROM vgc_scout.events_v1
    """))
    spark.sql("""
        CREATE OR REPLACE VIEW vgc_scout.team_usage AS
        SELECT e.event_id, e.start_utc, e.event_name, e.api_format, e.regulation_basis,
               e.match_format, m.species, count(*) AS sheets,
               count_if(t.placing BETWEEN 1 AND 8) AS top8_sheets,
               round(100.0 * count(*) / e.valid_sheets, 1) AS usage_pct
        FROM vgc_scout.active_events e
        LATERAL VIEW explode(e.teams) t1 AS t
        LATERAL VIEW explode(t.roster) m1 AS m
        GROUP BY e.event_id, e.start_utc, e.event_name, e.api_format,
                 e.regulation_basis, e.match_format, m.species, e.valid_sheets
    """)
    # Keep zeros on sampled dates and leave unsampled dates out of the series.
    spark.sql("""
        CREATE OR REPLACE VIEW vgc_scout.daily_usage AS
        WITH field_totals AS (
            SELECT substr(start_utc, 1, 10) AS event_day, count(*) AS events,
                   sum(valid_sheets) AS teams
            FROM vgc_scout.active_events GROUP BY substr(start_utc, 1, 10)
        ), forms AS (
            SELECT DISTINCT species FROM vgc_scout.team_usage
        ), picks AS (
            SELECT substr(start_utc, 1, 10) AS event_day, species,
                   sum(sheets) AS appearances, sum(top8_sheets) AS top8_sheets
            FROM vgc_scout.team_usage GROUP BY substr(start_utc, 1, 10), species
        )
        SELECT f.event_day, s.species, f.events, f.teams,
               coalesce(p.appearances, 0) AS appearances, coalesce(p.top8_sheets, 0) AS top8_sheets,
               round(100.0 * coalesce(p.appearances, 0) / f.teams, 2) AS usage_pct
        FROM field_totals f CROSS JOIN forms s
        LEFT JOIN picks p ON p.event_day = f.event_day AND p.species = s.species
    """)

# COMMAND ----------

# MAGIC %md
# MAGIC ## Team usage by event format
# MAGIC Tournament titles provide provisional M-D labels. Review them before
# MAGIC treating an event as a verified example of that regulation.

# COMMAND ----------

spark.sql("""
CREATE OR REPLACE TEMP VIEW scout_picks AS
SELECT event_id, match_format, t.sheet_id, t.placing, m.species,
       m.item, m.moves, m.ability, m.nature
FROM scout_incoming
LATERAL VIEW explode(teams) t1 AS t
LATERAL VIEW explode(t.roster) m1 AS m
""")
display(spark.sql("""
WITH counts AS (
  SELECT match_format, species, count(*) AS sheets,
         count_if(placing BETWEEN 1 AND 8) AS top8_sheets
  FROM scout_picks GROUP BY match_format, species
), totals AS (
  SELECT match_format, sum(valid_sheets) AS total FROM scout_incoming GROUP BY match_format
)
SELECT c.*, round(100.0 * sheets / total, 1) AS usage_pct
FROM counts c JOIN totals USING (match_format)
ORDER BY c.match_format, sheets DESC, species
"""))

# COMMAND ----------

# MAGIC %md
# MAGIC ## Common third partners
# MAGIC Change the two species below to investigate a different core.

# COMMAND ----------

display(spark.sql("""
WITH core AS (
  SELECT event_id, sheet_id FROM scout_picks
  WHERE species IN ('Heatran', 'Rillaboom')
  GROUP BY event_id, sheet_id HAVING count(DISTINCT species) = 2
)
SELECT p.match_format, p.species, count(*) AS appearances
FROM scout_picks p JOIN core USING (event_id, sheet_id)
WHERE species NOT IN ('Heatran', 'Rillaboom')
GROUP BY p.match_format, p.species
ORDER BY p.match_format, appearances DESC, species
"""))

# COMMAND ----------

# Report verified counts to the Jobs API so the import can be checked without SQL access.
if dbutils.widgets.get("save_delta") == "yes":
    result = spark.sql("""
        SELECT count(*) AS events, sum(d.valid_sheets) AS teams,
               sum(size(d.sets)) AS decided_sets
        FROM vgc_scout.events_v1 d JOIN scout_incoming i
        ON i.event_id = d.event_id AND i.captured_at = d.captured_at
    """).first().asDict()
    expected = {"events": len(rows), "teams": sum(r[8] for r in rows),
                "decided_sets": sum(len(r[-1]) for r in rows)}
    if result != expected:
        raise ValueError(f"Snapshot verification failed. Expected {expected}, read {result}")
    picks = spark.sql("""
        SELECT sum(u.sheets) AS slots FROM vgc_scout.team_usage u
        JOIN scout_incoming i ON u.event_id = i.event_id
    """).first()["slots"]
    if picks != 6 * expected["teams"]:
        raise ValueError("Missing or repeated Pokémon slots in the usage view")
    history = spark.sql("""
        SELECT count(DISTINCT event_day) AS days, count(DISTINCT species) AS forms,
               sum(appearances) AS slots, count(*) AS daily_rows
        FROM vgc_scout.daily_usage
    """).first().asDict()
    stored = spark.sql("SELECT sum(valid_sheets) AS n FROM vgc_scout.active_events").first()["n"]
    if history["slots"] != 6 * stored or history["daily_rows"] != history["days"] * history["forms"]:
        raise ValueError("Incomplete daily usage history")
    result.update(slots=picks, history=history, checked_at=snapshot.get("checkedAt", snapshot["capturedAt"]))
    # Each row is fit after an entire UTC day. The evaluation columns use
    # the previous day's model, never any result from the evaluated day.
    forecast=train(snapshot)
    if not forecast["models"]:
        raise ValueError("No compatible model days")
    coeff=[(m["digest"],m["through"],m["pairs"],m["weights"],m["tested"],
            float(m["credit"]),float(m["squared"])) for m in forecast["models"]]
    spark.createDataFrame(coeff,schema="""
        digest STRING, trained_through STRING, training_pairs BIGINT,
        weights ARRAY<DOUBLE>, evaluation_pairs BIGINT, correct_credit DOUBLE,
        squared_error DOUBLE
    """).createOrReplaceTempView("scout_forecasts")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.forecast_models_v1 USING DELTA
        AS SELECT *, current_timestamp() AS recorded_at FROM scout_forecasts WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.forecast_models_v1 AS t USING scout_forecasts AS s
        ON t.digest=s.digest
        WHEN NOT MATCHED THEN INSERT
        (digest,trained_through,training_pairs,weights,evaluation_pairs,correct_credit,squared_error,recorded_at)
        VALUES (s.digest,s.trained_through,s.training_pairs,s.weights,s.evaluation_pairs,
                s.correct_credit,s.squared_error,current_timestamp())
    """)
    verified=spark.sql("""
        SELECT count(*) AS n FROM scout_forecasts s
        JOIN vgc_scout.forecast_models_v1 t
          ON t.digest=s.digest AND t.weights=s.weights AND t.training_pairs=s.training_pairs
    """).first()["n"]
    if verified!=len(coeff):
        raise ValueError("Stored forecast coefficients differ from training output")
    result["forecast"]=forecast
    replay_source=json.loads((Path.cwd() / "snapshot" / "turns6.json").read_bytes())
    context=train_release(snapshot,replay_source)
    payload=json.dumps(context,separators=(",",":"),sort_keys=True,allow_nan=False)
    fingerprint=sha256(payload.encode()).hexdigest()
    latest=context["models"][-1]
    if latest["pairs"]!=forecast["models"][-1]["pairs"]:
        raise ValueError("Phase 6 and Phase 5.5 scopes differ")
    spark.createDataFrame([(fingerprint,latest["through"],latest["pairs"],
                            context["actions"]["games"],context["actions"]["tested"],payload)],
        schema="digest STRING, trained_through STRING, training_pairs BIGINT, training_games INT, heldout_actions INT, payload STRING"
    ).createOrReplaceTempView("scout_context")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.context_models_v1 USING DELTA
        AS SELECT *, current_timestamp() AS recorded_at FROM scout_context WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.context_models_v1 AS t USING scout_context AS s
          ON t.digest=s.digest
          WHEN NOT MATCHED THEN INSERT
          (digest,trained_through,training_pairs,training_games,heldout_actions,payload,recorded_at)
          VALUES (s.digest,s.trained_through,s.training_pairs,s.training_games,s.heldout_actions,s.payload,current_timestamp())
    """)
    if spark.sql("""SELECT count(*) AS n FROM scout_context s JOIN vgc_scout.context_models_v1 t
                    ON s.digest=t.digest AND s.payload=t.payload""").first()["n"]!=1:
        raise ValueError("Phase 6 Delta verification failed")
    result["context"]=context

    # Phase 6.5 uses the exact same public decision rows as the offline build.
    games65=replay_history(snapshot)
    learned=train65(snapshot,games65)
    packed=json.dumps(learned,separators=(",",":"),sort_keys=True,allow_nan=False)
    version65=sha256(packed.encode("utf-8")).hexdigest()
    decisions=sum(learned["policy"]["actions"]["total"])
    if learned["models"][-1]["pairs"]!=latest["pairs"] or decisions!=sum(len(g["rows"]) for g in games65):
        raise ValueError("Phase 6.5 model scope mismatch")
    spark.createDataFrame([(version65,learned["digest"],learned["through"],len(games65),
                            decisions,learned["policy"]["targets"],packed)],
        schema="digest STRING, sample_hash STRING, trained_through STRING, games BIGINT, decisions BIGINT, target_examples BIGINT, payload STRING"
    ).createOrReplaceTempView("scout_policy")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.replay_models_v1 USING DELTA
        AS SELECT *, current_timestamp() AS recorded_at FROM scout_policy WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.replay_models_v1 AS t USING scout_policy AS s ON t.digest=s.digest
        WHEN NOT MATCHED THEN INSERT
        (digest,sample_hash,trained_through,games,decisions,target_examples,payload,recorded_at)
        VALUES (s.digest,s.sample_hash,s.trained_through,s.games,s.decisions,s.target_examples,s.payload,current_timestamp())
    """)
    if spark.sql("""SELECT count(*) AS n FROM scout_policy s JOIN vgc_scout.replay_models_v1 t
                    ON s.digest=t.digest AND s.payload=t.payload AND s.games=t.games
                    AND s.decisions=t.decisions AND s.target_examples=t.target_examples""").first()["n"]!=1:
        raise ValueError("Phase 6.5 Delta verification failed")
    if learned["policy"]["targetGames"]<10000:
        raise ValueError("Phase 7.5 requires at least 10,000 games with two opposing targets")
    result["release75"]=dict(version=1,events_sha256=sha256(events_bytes.replace(b"\r\n",b"\n")).hexdigest(),
        seed_sha256=sha256((Path.cwd()/"snapshot"/"replaySeed75.gz").read_bytes()).hexdigest())
    result["replay65"]=dict(games=len(games65),decisions=decisions,targets=learned["policy"]["targets"],
        target_games=learned["policy"]["targetGames"],
        digest=version65,payload=base64.b64encode(gzip.compress(packed.encode())).decode("ascii"))
    battle=train7(snapshot)
    body=encode7(battle)
    version7=sha256(body).hexdigest()
    if battle["lead"]["sides"]!=2*battle["games"] or not 0<battle["four"]["sides"]<=battle["lead"]["sides"]:
        raise ValueError("Phase 7 preview coverage mismatch")
    spark.createDataFrame([(version7,battle["digest"],battle["through"],battle["games"],
                            battle["four"]["sides"],battle["switch"]["decisions"],body.decode())],
        schema="digest STRING, sample_hash STRING, trained_through STRING, games BIGINT, fours BIGINT, decisions BIGINT, payload STRING"
    ).createOrReplaceTempView("scout_battle")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.battle_models_v1 USING DELTA
        AS SELECT *, current_timestamp() AS recorded_at FROM scout_battle WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.battle_models_v1 AS t USING scout_battle AS s ON t.digest=s.digest
        WHEN NOT MATCHED THEN INSERT
        (digest,sample_hash,trained_through,games,fours,decisions,payload,recorded_at)
        VALUES (s.digest,s.sample_hash,s.trained_through,s.games,s.fours,s.decisions,s.payload,current_timestamp())
    """)
    if spark.sql("""SELECT count(*) AS n FROM scout_battle s JOIN vgc_scout.battle_models_v1 t
                    ON s.digest=t.digest AND s.payload=t.payload AND s.games=t.games
                    AND s.fours=t.fours AND s.decisions=t.decisions""").first()["n"]!=1:
        raise ValueError("Phase 7 Delta verification failed")
    # Keep evaluation fixed to the release cohort even as daily training grows.
    sample7,calibration7,_=source7({})
    trial7=validation7(sample7,calibration7)
    result["intel7"]=dict(games=battle["games"],decisions=battle["switch"]["decisions"],
        evaluation_digest=sha256(encode7(trial7["model"])).hexdigest(),
        earlier=trial7["model"]["games"],heldout=len(trial7["games"]),excluded=trial7["excluded"],
        fours=battle["four"]["sides"],digest=version7,payload=base64.b64encode(gzip.compress(body)).decode("ascii"))
    billing=measure(spark)
    elapsed=round(time.monotonic()-started_at,2)
    measured=[(result["checked_at"], result["events"], result["teams"], result["decided_sets"],
               history["days"], history["forms"], elapsed, billing["status"], billing["dbu"],
               billing["through"], len(snapshot.get("pending", [])))]
    spark.createDataFrame(measured, schema="""
        checked_at STRING, events BIGINT, teams BIGINT, decided_sets BIGINT, event_days INT,
        forms INT, notebook_seconds DOUBLE, billing_status STRING, dbu_7d DOUBLE,
        billing_through STRING, pending_events INT
    """).createOrReplaceTempView("scout_metrics")
    spark.sql("""
        CREATE TABLE IF NOT EXISTS vgc_scout.refresh_log USING DELTA
        AS SELECT *, current_timestamp() AS recorded_at FROM scout_metrics WHERE false
    """)
    spark.sql("""
        MERGE INTO vgc_scout.refresh_log AS r
        USING (SELECT *, current_timestamp() AS recorded_at FROM scout_metrics) AS m
        ON r.checked_at=m.checked_at
        WHEN MATCHED THEN UPDATE SET *
        WHEN NOT MATCHED THEN INSERT *
    """)
    spark.sql("""
        CREATE OR REPLACE VIEW vgc_scout.monitoring AS
        SELECT *, timestampdiff(HOUR, to_timestamp(checked_at), current_timestamp()) AS age_hours,
               CASE WHEN timestampdiff(HOUR, to_timestamp(checked_at), current_timestamp()) >= 36
                    THEN 'stale' WHEN pending_events>0 THEN 'backlog' ELSE 'current' END AS freshness
        FROM vgc_scout.refresh_log ORDER BY recorded_at DESC LIMIT 1
    """)
    last=spark.sql("SELECT checked_at, freshness FROM vgc_scout.monitoring").first()
    if last["checked_at"]!=result["checked_at"]:
        raise ValueError("Monitor is missing this snapshot")
    result.update(billing_7d=billing, notebook_seconds=elapsed, freshness=last["freshness"])
    dbutils.notebook.exit(json.dumps(result))
