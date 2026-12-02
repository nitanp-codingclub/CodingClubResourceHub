CREATE DATABASE "ResourceHubDB";

\connect ResourceHubDB;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    roll_number VARCHAR,
    name VARCHAR NOT NULL,
    email VARCHAR UNIQUE NOT NULL,
    oauth_provider VARCHAR,
    avatar_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE folders (
    folder_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tags (
    tag_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE resources (
    resource_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR,
    folder_id UUID,
    uploaded_by UUID NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_resources_folder FOREIGN KEY (folder_id) REFERENCES folders (folder_id) ON DELETE SET NULL,
    CONSTRAINT fk_resources_user FOREIGN KEY (uploaded_by) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE resource_files (
    file_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    resource_id UUID NOT NULL,
    file_name VARCHAR NOT NULL,
    file_type VARCHAR,
    file_size BIGINT,
    storage_key TEXT NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_files_resource FOREIGN KEY (resource_id) REFERENCES resources (resource_id) ON DELETE CASCADE
);

CREATE TABLE external_links (
    link_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    resource_id UUID NOT NULL,
    title VARCHAR,
    url TEXT NOT NULL,
    verification_status VARCHAR,
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_links_resource FOREIGN KEY (resource_id) REFERENCES resources (resource_id) ON DELETE CASCADE
);

CREATE TABLE resource_tags (
    resource_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (resource_id, tag_id),
    CONSTRAINT fk_rt_resource FOREIGN KEY (resource_id) REFERENCES resources (resource_id) ON DELETE CASCADE,
    CONSTRAINT fk_rt_tag FOREIGN KEY (tag_id) REFERENCES tags (tag_id) ON DELETE CASCADE
);

CREATE TABLE saved_resources (
    user_id UUID NOT NULL,
    resource_id UUID NOT NULL,
    saved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, resource_id),
    CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_saved_resource FOREIGN KEY (resource_id) REFERENCES resources (resource_id) ON DELETE CASCADE
);

CREATE TABLE recently_viewed (
    user_id UUID NOT NULL,
    resource_id UUID NOT NULL,
    viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, resource_id),
    CONSTRAINT fk_viewed_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_viewed_resource FOREIGN KEY (resource_id) REFERENCES resources (resource_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_resources_uploaded_by
    ON resources (uploaded_by);

CREATE INDEX IF NOT EXISTS idx_resources_folder_id
    ON resources (folder_id);

CREATE INDEX IF NOT EXISTS idx_resources_created_at
    ON resources (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resources_uploaded_by_created_at
    ON resources (uploaded_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resource_files_resource_id
    ON resource_files (resource_id);

CREATE INDEX IF NOT EXISTS idx_resource_files_storage_key
    ON resource_files (storage_key);

CREATE INDEX IF NOT EXISTS idx_external_links_resource_id
    ON external_links (resource_id);

CREATE INDEX IF NOT EXISTS idx_saved_resources_user_saved_at
    ON saved_resources (user_id, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_recently_viewed_user_viewed_at
    ON recently_viewed (user_id, viewed_at DESC);