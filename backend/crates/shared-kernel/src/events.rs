use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "payload", rename_all = "snake_case")]
pub enum DomainEvent {
    WorkspaceCreated {
        workspace_id: Uuid,
        name: String,
        owner_id: Uuid,
    },
    MemberInvited {
        workspace_id: Uuid,
        user_id: Uuid,
        role: String,
    },
    ProjectCreated {
        workspace_id: Uuid,
        project_id: Uuid,
        key: String,
        name: String,
    },
    TaskCreated {
        workspace_id: Uuid,
        project_id: Uuid,
        task_id: Uuid,
        title: String,
    },
    TaskStatusChanged {
        workspace_id: Uuid,
        task_id: Uuid,
        from_status: String,
        to_status: String,
    },
    DocUpdated {
        workspace_id: Uuid,
        doc_id: Uuid,
        title: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventEnvelope {
    pub event_id: Uuid,
    pub occurred_at: DateTime<Utc>,
    pub actor_id: Uuid,
    pub event: DomainEvent,
}

impl EventEnvelope {
    pub fn new(actor_id: Uuid, event: DomainEvent) -> Self {
        Self {
            event_id: Uuid::new_v4(),
            occurred_at: Utc::now(),
            actor_id,
            event,
        }
    }
}
