"""Report project DBUs when the workspace exposes billable usage."""
def measure(spark):
    try:
        row = spark.sql("""
            SELECT count(*) AS records, round(sum(usage_quantity), 6) AS units,
                   CAST(max(usage_date) AS STRING) AS through
            FROM system.billing.usage
            WHERE usage_metadata.job_id = '396115277214252'
              AND workspace_id = '7474646613060942'
              AND usage_unit = 'DBU'
              AND usage_date BETWEEN date_sub(current_date(), 6) AND current_date()
        """).first()
        if not row["records"] or row["units"] is None:
            return {"status": "no_records", "dbu": None, "through": None}
        return {"status": "available", "dbu": float(row["units"]), "through": str(row["through"])}
    except Exception as exc:
        # Keep the refresh metric even if access to billing data is restricted.
        print("Billing query unavailable", type(exc).__name__)
        return {"status": "unavailable", "dbu": None, "through": None}
