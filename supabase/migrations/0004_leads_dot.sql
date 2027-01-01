-- 0004_leads_dot.sql
-- His rule (2027-01-01): the USDOT a Deep Dive verifies at FMCSA uploads
-- into the lead's own Leads Bank record automatically, like every other
-- field Cloud9 finds. The leads table had no DOT column, so the number
-- lived only in the on-device overlay (S.leadInfo). This adds the column.
-- The app already writes dot on every bank push and fails soft (retries
-- without it) until this migration runs, so running it is the only step.
alter table public.leads add column if not exists dot text;
