# Database structure

`trace_schema.sql` is the structure of the live Trace database, read on 2026-12-30.
It was tested by building an empty Postgres 16 database from it, with stand-ins for Supabase's
auth, storage and cron parts: no errors.

- Run it on a new, empty Supabase project only.
- Not included: data, uploaded files, secrets, sign-in settings, and objects of other apps that share the live database.
- After a database change, this file has to be read again (or the change added as a migration).
