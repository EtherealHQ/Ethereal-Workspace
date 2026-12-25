-- Append-only migration: Jira Issue Types (epic/story/task/bug) & Story Points
ALTER TABLE projects.tasks
    ADD COLUMN IF NOT EXISTS issue_type TEXT NOT NULL DEFAULT 'task'
        CHECK (issue_type IN ('epic', 'story', 'task', 'bug')),
    ADD COLUMN IF NOT EXISTS story_points INTEGER
        CHECK (story_points IS NULL OR (story_points >= 0 AND story_points <= 100));
