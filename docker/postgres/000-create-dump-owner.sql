DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'alexis') THEN
        CREATE ROLE alexis NOLOGIN;
    END IF;
END
$$;
