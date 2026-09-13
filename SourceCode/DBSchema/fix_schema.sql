-- Apply this migration to databases created from the original schema.sql.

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

CREATE INDEX IF NOT EXISTS idx_external_links_resource_id
    ON external_links (resource_id);