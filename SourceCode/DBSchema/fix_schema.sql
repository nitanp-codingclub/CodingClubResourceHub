-- Apply this migration to align existing databases with schema.prisma and schema.sql.

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_roll_number_key;

DROP INDEX IF EXISTS users_roll_number_key;

ALTER TABLE resources
    ADD COLUMN IF NOT EXISTS title VARCHAR;

ALTER TABLE resources
    ALTER COLUMN title DROP NOT NULL;

ALTER TABLE resources
    ALTER COLUMN folder_id DROP NOT NULL;

UPDATE resources AS r
SET title = f.name
FROM folders AS f
WHERE r.folder_id = f.folder_id
  AND (r.title IS NULL OR r.title = '');

ALTER TABLE resources
    DROP CONSTRAINT IF EXISTS fk_resources_folder;

ALTER TABLE resources
    ADD CONSTRAINT fk_resources_folder
    FOREIGN KEY (folder_id)
    REFERENCES folders (folder_id)
    ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_resources_uploaded_by
    ON resources (uploaded_by);

CREATE INDEX IF NOT EXISTS idx_resources_folder_id
    ON resources (folder_id);

CREATE INDEX IF NOT EXISTS idx_resource_files_resource_id
    ON resource_files (resource_id);

CREATE INDEX IF NOT EXISTS idx_resource_files_storage_key
    ON resource_files (storage_key);

CREATE INDEX IF NOT EXISTS idx_external_links_resource_id
    ON external_links (resource_id);

CREATE INDEX IF NOT EXISTS idx_resources_created_at
    ON resources (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resources_uploaded_by_created_at
    ON resources (uploaded_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saved_resources_user_saved_at
    ON saved_resources (user_id, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_recently_viewed_user_viewed_at
    ON recently_viewed (user_id, viewed_at DESC);