use crate::domain::entities::{
    CustomRole, EmailOtp, InstanceBranding, MemberView, Membership, User, Workspace,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, WorkspaceRole};
use uuid::Uuid;

#[async_trait]
pub trait IdentityRepository: Send + Sync {
    // Users
    async fn create_user(&self, user: User) -> Result<User, DomainError>;
    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, DomainError>;
    async fn find_user_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError>;
    async fn update_user_password(
        &self,
        user_id: Uuid,
        password_hash: String,
        must_change_password: bool,
    ) -> Result<User, DomainError>;

    // Workspaces
    async fn create_workspace(&self, workspace: Workspace) -> Result<Workspace, DomainError>;
    async fn find_workspace_by_id(&self, id: Uuid) -> Result<Option<Workspace>, DomainError>;
    async fn find_workspace_by_slug(&self, slug: &str) -> Result<Option<Workspace>, DomainError>;
    async fn list_workspaces_for_user(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<(Workspace, WorkspaceRole)>, DomainError>;

    // Memberships
    async fn create_membership(&self, membership: Membership) -> Result<Membership, DomainError>;
    async fn find_membership(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<Option<Membership>, DomainError>;
    async fn list_members(&self, workspace_id: Uuid) -> Result<Vec<MemberView>, DomainError>;
    async fn update_member_role(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
        role: WorkspaceRole,
        custom_role_id: Option<Uuid>,
    ) -> Result<Membership, DomainError>;
    async fn delete_membership(&self, workspace_id: Uuid, user_id: Uuid)
        -> Result<(), DomainError>;

    // Custom Workspace Roles & SoD RBAC
    async fn list_custom_roles(&self, workspace_id: Uuid) -> Result<Vec<CustomRole>, DomainError>;
    async fn create_custom_role(&self, role: CustomRole) -> Result<CustomRole, DomainError>;
    async fn update_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
        name: String,
        description: String,
        permissions: Vec<String>,
    ) -> Result<CustomRole, DomainError>;
    async fn delete_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
    ) -> Result<(), DomainError>;

    // White-label Instance Branding & First-Run Setup
    async fn get_branding(&self) -> Result<Option<InstanceBranding>, DomainError>;
    async fn save_branding(
        &self,
        branding: InstanceBranding,
    ) -> Result<InstanceBranding, DomainError>;
    async fn has_real_users(&self) -> Result<bool, DomainError>;

    // Email OTP Verification (Forgot Password & Change Password)
    async fn create_email_otp(&self, otp: EmailOtp) -> Result<EmailOtp, DomainError>;
    async fn find_latest_active_otp(
        &self,
        email: &str,
        purpose: &str,
    ) -> Result<Option<EmailOtp>, DomainError>;
    async fn increment_otp_attempts(&self, otp_id: Uuid) -> Result<(), DomainError>;
    async fn consume_otp(&self, otp_id: Uuid) -> Result<(), DomainError>;
}

pub trait PasswordHasher: Send + Sync {
    fn hash_password(&self, plain: &str) -> Result<String, DomainError>;
    fn verify_password(&self, plain: &str, hash: &str) -> Result<bool, DomainError>;
}
