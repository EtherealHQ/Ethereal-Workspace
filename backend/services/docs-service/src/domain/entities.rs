use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use shared_kernel::DomainError;
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DocStatus {
    Draft,
    Published,
    Archived,
}

impl fmt::Display for DocStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Draft => write!(f, "draft"),
            Self::Published => write!(f, "published"),
            Self::Archived => write!(f, "archived"),
        }
    }
}

impl FromStr for DocStatus {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_ascii_lowercase().as_str() {
            "draft" => Ok(Self::Draft),
            "published" => Ok(Self::Published),
            "archived" => Ok(Self::Archived),
            other => Err(DomainError::Validation(format!(
                "Invalid document status: {other}"
            ))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Document {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub parent_id: Option<Uuid>,
    pub project_id: Option<Uuid>,
    pub title: String,
    pub icon: String,
    pub cover_url: Option<String>,
    pub content_md: String,
    pub status: DocStatus,
    pub tags: Vec<String>,
    pub is_favorite: bool,
    pub position: i32,
    pub version: i32,
    pub created_by: Uuid,
    pub updated_by: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocTreeNode {
    pub id: Uuid,
    pub parent_id: Option<Uuid>,
    pub project_id: Option<Uuid>,
    pub title: String,
    pub icon: String,
    pub status: DocStatus,
    pub is_favorite: bool,
    pub position: i32,
    pub updated_at: DateTime<Utc>,
    pub children: Vec<DocTreeNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BreadcrumbItem {
    pub id: Uuid,
    pub title: String,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocDetailView {
    pub document: Document,
    pub breadcrumbs: Vec<BreadcrumbItem>,
    pub children: Vec<BreadcrumbItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocSearchHit {
    pub id: Uuid,
    pub title: String,
    pub icon: String,
    pub project_id: Option<Uuid>,
    pub snippet: String,
    pub rank: f32,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct DocFilter {
    pub project_id: Option<Uuid>,
    pub favorites_only: Option<bool>,
    pub status: Option<DocStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocTemplate {
    pub id: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    pub icon: &'static str,
    pub content_md: &'static str,
}

pub fn built_in_templates() -> Vec<DocTemplate> {
    vec![
        DocTemplate {
            id: "prd",
            name: "Product Requirements Doc (PRD)",
            description: "Structured product spec with goals, scope, and milestones",
            icon: "file-code-2",
            content_md: "# Product Requirements\n\n## 1. Problem Statement\nDescribe the core user problem and why it matters now.\n\n## 2. Goals & Non-Goals\n- [ ] Primary objective\n- [ ] Success metric\n\n## 3. User Stories\n- As a founder, I want...\n\n## 4. Architecture & Rollout Plan\n> [!NOTE]\n> Link related Kanban tasks to this document.",
        },
        DocTemplate {
            id: "meeting-notes",
            name: "Weekly Sync / Meeting Notes",
            description: "Agenda, key decisions, and assigned action items",
            icon: "calendar-days",
            content_md: "# Meeting Notes\n\n**Date:** YYYY-MM-DD  \n**Attendees:** @team\n\n## Agenda\n1. Sprint progress & blockers\n2. Product roadmap review\n\n## Decisions\n- Decision 1\n\n## Action Items\n- [ ] Owner — Next step",
        },
        DocTemplate {
            id: "rfc",
            name: "Technical RFC",
            description: "Architecture design proposal with trade-offs and security review",
            icon: "cpu",
            content_md: "# RFC: System Design Proposal\n\n## Context\nWhat architectural challenge are we solving?\n\n## Proposed Solution\nDetail the data model, API contracts, and failure modes.\n\n## Alternatives Considered\n| Option | Pros | Cons |\n| :--- | :--- | :--- |\n| Option A | Fast | Higher coupling |\n| Option B | Clean Arch | Extra adapter layer |",
        },
        DocTemplate {
            id: "sprint-retro",
            name: "Sprint Retrospective",
            description: "What went well, what to improve, and concrete experiments",
            icon: "sparkles",
            content_md: "# Sprint Retrospective\n\n## What Went Well\n- \n\n## What Could Be Improved\n- \n\n## Experiments for Next Cycle\n- [ ] ",
        },
    ]
}
