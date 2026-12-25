use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::{Arc, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailMessage {
    pub workspace_id: Uuid,
    pub to: String,
    pub subject: String,
    pub body_text: String,
    pub event_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentEmailRecord {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub to: String,
    pub subject: String,
    pub body_text: String,
    pub event_type: String,
    pub provider: String,
    pub status: String,
    pub sent_at: DateTime<Utc>,
}

/// Production Email Notification Service.
///
/// - When `RESEND_API_KEY` is configured, dispatches real transactional emails via Resend API.
/// - Always records dispatched notifications in the workspace outbox so Sandbox & local devs
///   can inspect every triggered email notification in real time.
#[derive(Clone)]
pub struct EmailService {
    resend_api_key: Option<String>,
    from_address: String,
    client: reqwest::Client,
    outbox: Arc<RwLock<Vec<SentEmailRecord>>>,
}

impl EmailService {
    pub fn from_env() -> Self {
        let resend_api_key = std::env::var("RESEND_API_KEY")
            .ok()
            .filter(|v| !v.trim().is_empty());
        let from_address = std::env::var("EMAIL_FROM")
            .unwrap_or_else(|_| "Ethereal Workspace <notifications@ethereal.local>".to_string());
        Self {
            resend_api_key,
            from_address,
            client: reqwest::Client::new(),
            outbox: Arc::new(RwLock::new(Vec::new())),
        }
    }

    pub async fn send(&self, msg: EmailMessage) -> SentEmailRecord {
        let mut provider = "sandbox_outbox".to_string();
        let mut status = "delivered_sandbox".to_string();

        if let Some(ref api_key) = self.resend_api_key {
            provider = "resend".to_string();
            let resp = self
                .client
                .post("https://api.resend.com/emails")
                .bearer_auth(api_key)
                .json(&json!({
                    "from": self.from_address,
                    "to": [msg.to],
                    "subject": msg.subject,
                    "text": msg.body_text
                }))
                .send()
                .await;

            match resp {
                Ok(r) if r.status().is_success() => {
                    status = "sent".to_string();
                    info!(to = %msg.to, subject = %msg.subject, "Email sent via Resend");
                }
                Ok(r) => {
                    let code = r.status();
                    warn!(to = %msg.to, status = %code, "Resend API returned non-2xx");
                    status = format!("failed_{}", code.as_u16());
                }
                Err(err) => {
                    warn!(to = %msg.to, error = %err, "Failed to reach Resend API");
                    status = "failed_network".to_string();
                }
            }
        } else {
            info!(
                to = %msg.to,
                subject = %msg.subject,
                event = %msg.event_type,
                "Recorded email notification in sandbox outbox (set RESEND_API_KEY for live SMTP/Resend delivery)"
            );
        }

        let record = SentEmailRecord {
            id: Uuid::new_v4(),
            workspace_id: msg.workspace_id,
            to: msg.to,
            subject: msg.subject,
            body_text: msg.body_text,
            event_type: msg.event_type,
            provider,
            status,
            sent_at: Utc::now(),
        };

        if let Ok(mut guard) = self.outbox.write() {
            guard.push(record.clone());
            if guard.len() > 200 {
                guard.remove(0);
            }
        }

        record
    }

    pub fn list_for_workspace(&self, workspace_id: Uuid, limit: usize) -> Vec<SentEmailRecord> {
        let Ok(guard) = self.outbox.read() else {
            return Vec::new();
        };
        let mut items: Vec<SentEmailRecord> = guard
            .iter()
            .filter(|r| r.workspace_id == workspace_id)
            .cloned()
            .collect();
        items.sort_by_key(|r| std::cmp::Reverse(r.sent_at));
        items.truncate(limit);
        items
    }
}
