use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use rand::RngCore;
use reqwest::Client;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use shared_kernel::DomainError;

pub const PUBLIC_BUCKET: &str = "workspace-media";
pub const PRIVATE_BUCKET: &str = "workspace-private";
pub const MAX_UPLOAD_BYTES: usize = 4 * 1024 * 1024; // 4 MB (Vercel serverless safe)

/// AES-256-GCM cipher helper for encrypting & decrypting Internal Vault secrets.
#[derive(Clone)]
pub struct VaultCrypto {
    key: [u8; 32],
}

impl VaultCrypto {
    pub fn from_env() -> Self {
        let raw_secret = std::env::var("VAULT_ENCRYPTION_KEY")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .or_else(|| std::env::var("JWT_SECRET").ok())
            .unwrap_or_else(|| "ethereal-workspace-dev-vault-key-change-me".to_string());
        let mut hasher = Sha256::new();
        hasher.update(raw_secret.as_bytes());
        let digest = hasher.finalize();
        let mut key = [0u8; 32];
        key.copy_from_slice(&digest);
        Self { key }
    }

    pub fn encrypt(&self, plaintext: &str) -> Result<(String, String), DomainError> {
        let cipher = Aes256Gcm::new_from_slice(&self.key)
            .map_err(|_| DomainError::Internal("Vault cipher initialization failed".into()))?;
        let mut nonce_bytes = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = cipher
            .encrypt(nonce, plaintext.as_bytes())
            .map_err(|_| DomainError::Internal("Vault encryption failed".into()))?;
        Ok((B64.encode(ciphertext), B64.encode(nonce_bytes)))
    }

    pub fn decrypt(&self, ciphertext_b64: &str, nonce_b64: &str) -> Result<String, DomainError> {
        let cipher = Aes256Gcm::new_from_slice(&self.key)
            .map_err(|_| DomainError::Internal("Vault cipher initialization failed".into()))?;
        let ciphertext = B64
            .decode(ciphertext_b64)
            .map_err(|_| DomainError::Internal("Invalid encrypted payload".into()))?;
        let nonce_vec = B64
            .decode(nonce_b64)
            .map_err(|_| DomainError::Internal("Invalid vault nonce".into()))?;
        if nonce_vec.len() != 12 {
            return Err(DomainError::Internal("Invalid vault nonce length".into()));
        }
        let nonce = Nonce::from_slice(&nonce_vec);
        let plain = cipher
            .decrypt(nonce, ciphertext.as_ref())
            .map_err(|_| DomainError::Internal("Failed to decrypt secret".into()))?;
        String::from_utf8(plain)
            .map_err(|_| DomainError::Internal("Decrypted secret is not valid UTF-8".into()))
    }
}

/// Supabase Storage CDN client (supports Public CDN bucket & Private Signed-URL bucket).
#[derive(Clone)]
pub struct SupabaseStorageClient {
    http: Client,
    base_url: Option<String>,
    service_role_key: Option<String>,
}

impl SupabaseStorageClient {
    pub fn from_env() -> Self {
        let explicit_url = std::env::var("SUPABASE_URL")
            .ok()
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty());

        let derived_url = explicit_url.or_else(|| {
            let db_url = std::env::var("DATABASE_URL").ok()?;
            // Matches postgresql://postgres.<project_ref>:...@...supabase.com...
            let after_scheme = db_url.split("://").nth(1)?;
            let user_part = after_scheme.split(':').next()?;
            let project_ref = user_part.strip_prefix("postgres.")?;
            if project_ref.len() >= 10 && project_ref.chars().all(|c| c.is_ascii_alphanumeric()) {
                Some(format!("https://{project_ref}.supabase.co"))
            } else {
                None
            }
        });

        let service_role_key = std::env::var("SUPABASE_SERVICE_ROLE_KEY")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        Self {
            http: Client::new(),
            base_url: derived_url,
            service_role_key,
        }
    }

    pub fn is_configured(&self) -> bool {
        self.base_url.is_some() && self.service_role_key.is_some()
    }

    async fn ensure_bucket(&self, bucket: &str, is_public: bool) -> Result<(), DomainError> {
        let (Some(base), Some(key)) = (&self.base_url, &self.service_role_key) else {
            return Ok(());
        };
        let url = format!("{base}/storage/v1/bucket");
        let resp = self
            .http
            .post(&url)
            .header("apikey", key)
            .bearer_auth(key)
            .json(&json!({
                "id": bucket,
                "name": bucket,
                "public": is_public
            }))
            .send()
            .await
            .map_err(|e| DomainError::Internal(format!("Storage bucket request failed: {e}")))?;

        // 200/201 created, 409 already exists — both are fine.
        if resp.status().is_success() || resp.status().as_u16() == 409 {
            return Ok(());
        }
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        // Supabase sometimes returns 400 with "Duplicate" / "already exists"
        if body.to_ascii_lowercase().contains("already exists")
            || body.to_ascii_lowercase().contains("duplicate")
        {
            return Ok(());
        }
        Err(DomainError::Internal(format!(
            "Failed to ensure storage bucket ({status}): {body}"
        )))
    }

    pub async fn upload_object(
        &self,
        bucket: &str,
        is_public: bool,
        storage_path: &str,
        mime_type: &str,
        bytes: Vec<u8>,
    ) -> Result<Option<String>, DomainError> {
        let (Some(base), Some(key)) = (&self.base_url, &self.service_role_key) else {
            return Err(DomainError::Validation(
                "Supabase Storage CDN is not configured yet. Set SUPABASE_SERVICE_ROLE_KEY in Vercel environment variables.".into(),
            ));
        };

        self.ensure_bucket(bucket, is_public).await?;

        let url = format!("{base}/storage/v1/object/{bucket}/{storage_path}");
        let resp = self
            .http
            .post(&url)
            .header("apikey", key)
            .bearer_auth(key)
            .header("Content-Type", mime_type)
            .header("x-upsert", "true")
            .body(bytes)
            .send()
            .await
            .map_err(|e| DomainError::Internal(format!("Storage upload failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(DomainError::Internal(format!(
                "Storage upload rejected ({status}): {body}"
            )));
        }

        if is_public {
            Ok(Some(format!(
                "{base}/storage/v1/object/public/{bucket}/{storage_path}"
            )))
        } else {
            Ok(None)
        }
    }

    pub async fn create_signed_url(
        &self,
        bucket: &str,
        storage_path: &str,
        expires_in_secs: u64,
    ) -> Result<String, DomainError> {
        let (Some(base), Some(key)) = (&self.base_url, &self.service_role_key) else {
            return Err(DomainError::Validation(
                "Supabase Storage CDN is not configured yet.".into(),
            ));
        };
        let url = format!("{base}/storage/v1/object/sign/{bucket}/{storage_path}");
        let resp = self
            .http
            .post(&url)
            .header("apikey", key)
            .bearer_auth(key)
            .json(&json!({ "expiresIn": expires_in_secs }))
            .send()
            .await
            .map_err(|e| DomainError::Internal(format!("Signed URL request failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(DomainError::Internal(format!(
                "Failed to sign private file ({status}): {body}"
            )));
        }

        let json_val: Value = resp
            .json()
            .await
            .map_err(|e| DomainError::Internal(format!("Invalid signed URL JSON: {e}")))?;
        let signed_path = json_val["signedURL"]
            .as_str()
            .or_else(|| json_val["signedUrl"].as_str())
            .ok_or_else(|| DomainError::Internal("Missing signedURL in storage response".into()))?;

        if signed_path.starts_with("http://") || signed_path.starts_with("https://") {
            Ok(signed_path.to_string())
        } else if signed_path.starts_with("/storage/v1") {
            Ok(format!("{base}{signed_path}"))
        } else {
            Ok(format!("{base}/storage/v1{signed_path}"))
        }
    }

    pub async fn delete_object(&self, bucket: &str, storage_path: &str) {
        let (Some(base), Some(key)) = (&self.base_url, &self.service_role_key) else {
            return;
        };
        let url = format!("{base}/storage/v1/object/{bucket}/{storage_path}");
        let _ = self
            .http
            .delete(&url)
            .header("apikey", key)
            .bearer_auth(key)
            .send()
            .await;
    }
}

pub fn decode_base64_payload(raw: &str) -> Result<Vec<u8>, DomainError> {
    let trimmed = raw.trim();
    let b64_part = match trimmed.find(";base64,") {
        Some(idx) => &trimmed[idx + 8..],
        None => trimmed,
    };
    let bytes = B64
        .decode(b64_part)
        .map_err(|_| DomainError::Validation("Invalid base64 file payload".into()))?;
    if bytes.is_empty() {
        return Err(DomainError::Validation(
            "File payload cannot be empty".into(),
        ));
    }
    if bytes.len() > MAX_UPLOAD_BYTES {
        return Err(DomainError::Validation(
            "File exceeds maximum allowed size of 4 MB".into(),
        ));
    }
    Ok(bytes)
}

pub fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    if cleaned.is_empty() {
        "file.bin".to_string()
    } else {
        cleaned
    }
}
