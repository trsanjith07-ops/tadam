-- Rights for the three logins. backend/setup.py creates the logins with passwords from .env.
REVOKE ALL ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA app, ops, pipeline TO tadam_app;
GRANT SELECT ON ALL TABLES IN SCHEMA app, ops, pipeline TO tadam_app;
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app, ops TO tadam_app;
GRANT INSERT ON pipeline.runs, pipeline.step_versions TO tadam_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA app, ops, pipeline TO tadam_app;

GRANT USAGE ON SCHEMA ops TO tadam_pipeline;
GRANT USAGE, CREATE ON SCHEMA pipeline TO tadam_pipeline;
GRANT SELECT ON ALL TABLES IN SCHEMA ops, pipeline TO tadam_pipeline;
GRANT UPDATE ON pipeline.runs TO tadam_pipeline;
GRANT INSERT, UPDATE ON pipeline.step_runs TO tadam_pipeline;
GRANT INSERT ON pipeline.published_results TO tadam_pipeline;

GRANT USAGE ON SCHEMA ops, pipeline TO tadam_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA ops, pipeline TO tadam_reader;

-- The pipeline login builds its result tables again on every run, so rights must follow new tables.
ALTER DEFAULT PRIVILEGES IN SCHEMA ops GRANT SELECT ON TABLES TO tadam_app, tadam_pipeline, tadam_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA pipeline GRANT SELECT ON TABLES TO tadam_app, tadam_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE tadam_pipeline IN SCHEMA pipeline GRANT SELECT ON TABLES TO tadam_app, tadam_reader;
