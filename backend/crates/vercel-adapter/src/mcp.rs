use axum::{
    body::{to_bytes, Body},
    extract::State,
    http::{header, HeaderMap, Method, Request, StatusCode},
    response::IntoResponse,
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use shared_kernel::{JwtConfig, JwtService, WorkspaceRole};
use tower::ServiceExt;

#[derive(Clone)]
pub struct McpState {
    pub api_v1_router: Router,
    pub jwt: JwtService,
}

#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    pub jsonrpc: Option<String>,
    pub id: Option<Value>,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

fn rpc_ok(id: Value, result: Value) -> (StatusCode, Json<Value>) {
    (
        StatusCode::OK,
        Json(json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": result,
        })),
    )
}

fn rpc_err(status: StatusCode, id: Value, code: i32, message: &str) -> (StatusCode, Json<Value>) {
    (
        status,
        Json(json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": {
                "code": code,
                "message": message,
            }
        })),
    )
}

async fn call_internal(
    router: &Router,
    method: Method,
    path: &str,
    bearer: &str,
    payload: Option<Value>,
) -> Result<(StatusCode, Value), String> {
    let mut builder = Request::builder()
        .method(method)
        .uri(path)
        .header(header::AUTHORIZATION, format!("Bearer {bearer}"))
        .header(header::CONTENT_TYPE, "application/json");
    if payload.is_none() {
        builder = Request::builder()
            .method(Method::GET)
            .uri(path)
            .header(header::AUTHORIZATION, format!("Bearer {bearer}"));
    }
    let body = payload
        .map(|v| Body::from(v.to_string()))
        .unwrap_or_else(Body::empty);
    let req = builder.body(body).map_err(|e| e.to_string())?;
    let resp = router
        .clone()
        .oneshot(req)
        .await
        .unwrap_or_else(|never| match never {});
    let status = resp.status();
    let bytes = to_bytes(resp.into_body(), usize::MAX)
        .await
        .map_err(|e| e.to_string())?;
    let json_val: Value = serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({ "raw": String::from_utf8_lossy(&bytes) }));
    Ok((status, json_val))
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "list_projects",
            "description": "List all projects in the active workspace.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "list_shortcuts",
            "description": "List Jira-style project shortcuts or global workspace quick links (websites, GitHub repos, cloud consoles, Figma, etc.).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string", "description": "Optional Project UUID to filter shortcuts for a specific project" },
                    "scope": { "type": "string", "enum": ["workspace", "all"], "description": "Set to 'workspace' for global workspace shortcuts only" }
                }
            }
        },
        {
            "name": "create_shortcut",
            "description": "Create a Jira-style Project Shortcut or global Workspace Quick Link (e.g. Live Website, GitHub Repo, Vercel/Supabase Console, Figma).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string", "description": "Optional Project UUID (omit for global workspace quick link)" },
                    "title": { "type": "string", "description": "Short display label (e.g. Production Site, GitHub Repo, Vercel Console)" },
                    "url": { "type": "string", "description": "Full https:// or http:// URL" },
                    "category": { "type": "string", "enum": ["website", "repo", "cloud", "design", "docs", "analytics", "custom"] },
                    "description": { "type": "string", "description": "Optional short note" },
                    "is_pinned": { "type": "boolean", "description": "Pin to sidebar/top of shortcuts" }
                },
                "required": ["title", "url"]
            }
        },
        {
            "name": "create_project",
            "description": "Create a new Jira-style project in the active workspace.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "Project display name (e.g. Serahin Mobile App)" },
                    "key": { "type": "string", "description": "Short 2-8 uppercase key (e.g. MOB)" },
                    "description": { "type": "string", "description": "Optional project overview" }
                },
                "required": ["name", "key"]
            }
        },
        {
            "name": "list_tasks",
            "description": "List tasks/issues in the workspace, optionally filtered by project_id.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string", "description": "Optional Project UUID" }
                }
            }
        },
        {
            "name": "create_task",
            "description": "Create a Jira issue (epic, story, task, or bug) inside a project.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string", "description": "Project UUID" },
                    "title": { "type": "string", "description": "Issue title" },
                    "description": { "type": "string", "description": "Markdown description" },
                    "issue_type": { "type": "string", "enum": ["epic", "story", "task", "bug"] },
                    "priority": { "type": "string", "enum": ["urgent", "high", "medium", "low"] },
                    "status": { "type": "string", "enum": ["backlog", "todo", "in_progress", "in_review", "done"] },
                    "story_points": { "type": "integer", "minimum": 0, "maximum": 100 },
                    "cycle_id": { "type": "string", "description": "Optional Sprint/Cycle UUID" }
                },
                "required": ["project_id", "title"]
            }
        },
        {
            "name": "move_task",
            "description": "Move an issue to a new Kanban status column.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "task_id": { "type": "string", "description": "Task UUID" },
                    "status": { "type": "string", "enum": ["backlog", "todo", "in_progress", "in_review", "done"] }
                },
                "required": ["task_id", "status"]
            }
        },
        {
            "name": "create_sprint",
            "description": "Create a Sprint/Cycle inside a project (defaults to a 14-day sprint starting today if start_date/end_date are omitted).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string", "description": "Project UUID" },
                    "name": { "type": "string", "description": "Sprint name (e.g. Sprint 1 - MVP)" },
                    "goal": { "type": "string", "description": "Sprint goal" },
                    "start_date": { "type": "string", "description": "Optional start date YYYY-MM-DD (defaults to today)" },
                    "end_date": { "type": "string", "description": "Optional end date YYYY-MM-DD (defaults to today + 14 days)" }
                },
                "required": ["project_id", "name"]
            }
        },
        {
            "name": "list_docs",
            "description": "List the nested Team Wiki documentation tree.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "create_doc",
            "description": "Create a Notion-style Team Wiki document (optionally linked to a project).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "Document title" },
                    "content_md": { "type": "string", "description": "Markdown body" },
                    "template_id": { "type": "string", "enum": ["prd", "meeting-notes", "rfc", "sprint-retro"] },
                    "project_id": { "type": "string", "description": "Optional Project UUID" }
                },
                "required": ["title"]
            }
        },
        {
            "name": "setup_project_blueprint",
            "description": "One-shot project bootstrapper: creates a Project, Sprint 1, starter Epics/Stories/Tasks, and a linked PRD Doc in one call.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_name": { "type": "string", "description": "Name of the new project/app" },
                    "project_key": { "type": "string", "description": "2-8 char uppercase key (e.g. APP)" },
                    "description": { "type": "string", "description": "Project summary" },
                    "sprint_name": { "type": "string", "description": "Initial sprint name (default: Sprint 1 - Launch)" },
                    "tasks": {
                        "type": "array",
                        "description": "List of starter issues to create",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": { "type": "string" },
                                "issue_type": { "type": "string", "enum": ["epic", "story", "task", "bug"] },
                                "priority": { "type": "string", "enum": ["urgent", "high", "medium", "low"] },
                                "story_points": { "type": "integer" }
                            },
                            "required": ["title"]
                        }
                    },
                    "prd_title": { "type": "string", "description": "Optional linked PRD doc title" },
                    "prd_content_md": { "type": "string", "description": "Optional PRD markdown content" }
                },
                "required": ["project_name", "project_key"]
            }
        }
    ])
}

pub async fn mcp_handler(
    State(state): State<McpState>,
    headers: HeaderMap,
    Json(req): Json<JsonRpcRequest>,
) -> impl IntoResponse {
    let id = req.id.clone().unwrap_or(Value::Null);

    let bearer = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .map(str::trim)
        .unwrap_or("");

    if bearer.is_empty() {
        return rpc_err(
            StatusCode::UNAUTHORIZED,
            id,
            -32001,
            "Missing Authorization: Bearer <owner_jwt> header",
        );
    }

    let claims = match state.jwt.verify(bearer) {
        Ok(c) => c,
        Err(_) => {
            return rpc_err(
                StatusCode::UNAUTHORIZED,
                id,
                -32001,
                "Invalid or expired Bearer token",
            );
        }
    };

    if claims.role != WorkspaceRole::Owner {
        return rpc_err(
            StatusCode::FORBIDDEN,
            id,
            -32003,
            "MCP server access is strictly restricted to workspace Owners",
        );
    }

    // Check if Owner has enabled MCP server in instance branding/settings
    let branding_res =
        call_internal(&state.api_v1_router, Method::GET, "/branding", bearer, None).await;
    let mcp_enabled = branding_res
        .ok()
        .and_then(|(_, v)| v["data"]["mcp_enabled"].as_bool())
        .unwrap_or(false);

    if !mcp_enabled {
        return rpc_err(
            StatusCode::FORBIDDEN,
            id,
            -32003,
            "MCP server is currently disabled. Enable it in Settings -> MCP Server (Owner Only).",
        );
    }

    match req.method.as_str() {
        "initialize" => rpc_ok(
            id,
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": { "tools": {} },
                "serverInfo": {
                    "name": "ethereal-workspace-mcp",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }),
        ),
        "notifications/initialized" | "ping" => rpc_ok(id, json!({})),
        "tools/list" => rpc_ok(id, json!({ "tools": tool_definitions() })),
        "tools/call" => {
            let tool_name = req.params["name"].as_str().unwrap_or("");
            let args = &req.params["arguments"];
            let result = execute_tool(&state.api_v1_router, bearer, tool_name, args).await;
            match result {
                Ok(val) => rpc_ok(
                    id,
                    json!({
                        "content": [{
                            "type": "text",
                            "text": serde_json::to_string_pretty(&val).unwrap_or_else(|_| val.to_string())
                        }]
                    }),
                ),
                Err(msg) => rpc_ok(
                    id,
                    json!({
                        "isError": true,
                        "content": [{ "type": "text", "text": msg }]
                    }),
                ),
            }
        }
        other => rpc_err(
            StatusCode::BAD_REQUEST,
            id,
            -32601,
            &format!("Unsupported MCP method: {other}"),
        ),
    }
}

async fn execute_tool(
    router: &Router,
    bearer: &str,
    tool: &str,
    args: &Value,
) -> Result<Value, String> {
    match tool {
        "list_projects" => {
            let (_, v) = call_internal(router, Method::GET, "/projects", bearer, None).await?;
            Ok(v)
        }
        "list_shortcuts" => {
            let path = if let Some(pid) = args["project_id"].as_str().filter(|s| !s.is_empty()) {
                format!("/shortcuts?project_id={pid}")
            } else if args["scope"].as_str() == Some("workspace") {
                "/shortcuts?scope=workspace".to_string()
            } else {
                "/shortcuts".to_string()
            };
            let (_, v) = call_internal(router, Method::GET, &path, bearer, None).await?;
            Ok(v)
        }
        "create_shortcut" => {
            let (_, v) = call_internal(
                router,
                Method::POST,
                "/shortcuts",
                bearer,
                Some(args.clone()),
            )
            .await?;
            Ok(v)
        }
        "create_project" => {
            let (_, v) = call_internal(
                router,
                Method::POST,
                "/projects",
                bearer,
                Some(json!({
                    "name": args["name"],
                    "key": args["key"],
                    "description": args.get("description")
                })),
            )
            .await?;
            Ok(v)
        }
        "list_tasks" => {
            let path = match args["project_id"].as_str() {
                Some(pid) if !pid.is_empty() => format!("/tasks?project_id={pid}"),
                _ => "/tasks".to_string(),
            };
            let (_, v) = call_internal(router, Method::GET, &path, bearer, None).await?;
            Ok(v)
        }
        "create_task" => {
            let (_, v) =
                call_internal(router, Method::POST, "/tasks", bearer, Some(args.clone())).await?;
            Ok(v)
        }
        "move_task" => {
            let task_id = args["task_id"]
                .as_str()
                .ok_or_else(|| "task_id is required".to_string())?;
            let status = args["status"]
                .as_str()
                .ok_or_else(|| "status is required".to_string())?;
            let (_, v) = call_internal(
                router,
                Method::PATCH,
                &format!("/tasks/{task_id}/move"),
                bearer,
                Some(json!({ "status": status, "position": 100 })),
            )
            .await?;
            Ok(v)
        }
        "create_sprint" => {
            let project_id = args["project_id"]
                .as_str()
                .ok_or_else(|| "project_id is required".to_string())?;
            let today = Utc::now().date_naive();
            let start_date = args["start_date"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .map(ToString::to_string)
                .unwrap_or_else(|| today.format("%Y-%m-%d").to_string());
            let end_date = args["end_date"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .map(ToString::to_string)
                .unwrap_or_else(|| (today + Duration::days(14)).format("%Y-%m-%d").to_string());
            let (_, v) = call_internal(
                router,
                Method::POST,
                &format!("/projects/{project_id}/cycles"),
                bearer,
                Some(json!({
                    "name": args["name"],
                    "goal": args.get("goal"),
                    "start_date": start_date,
                    "end_date": end_date
                })),
            )
            .await?;
            Ok(v)
        }
        "list_docs" => {
            let (_, v) = call_internal(router, Method::GET, "/docs/tree", bearer, None).await?;
            Ok(v)
        }
        "create_doc" => {
            let (_, v) =
                call_internal(router, Method::POST, "/docs", bearer, Some(args.clone())).await?;
            Ok(v)
        }
        "setup_project_blueprint" => {
            let project_name = args["project_name"]
                .as_str()
                .ok_or_else(|| "project_name is required".to_string())?;
            let project_key = args["project_key"]
                .as_str()
                .ok_or_else(|| "project_key is required".to_string())?;

            let (st, proj) = call_internal(
                router,
                Method::POST,
                "/projects",
                bearer,
                Some(json!({
                    "name": project_name,
                    "key": project_key,
                    "description": args.get("description")
                })),
            )
            .await?;
            if !st.is_success() {
                return Err(format!("Failed to create project: {proj}"));
            }
            let project_id = proj["data"]["id"]
                .as_str()
                .ok_or_else(|| "Missing project id".to_string())?;

            let sprint_name = args["sprint_name"].as_str().unwrap_or("Sprint 1 - Kickoff");
            let today = Utc::now().date_naive();
            let start_date = today.format("%Y-%m-%d").to_string();
            let end_date = (today + Duration::days(14)).format("%Y-%m-%d").to_string();
            let (_, sprint) = call_internal(
                router,
                Method::POST,
                &format!("/projects/{project_id}/cycles"),
                bearer,
                Some(json!({
                    "name": sprint_name,
                    "start_date": start_date,
                    "end_date": end_date
                })),
            )
            .await?;
            let cycle_id = sprint["data"]["id"].as_str();

            let mut created_tasks = Vec::new();
            if let Some(tasks) = args["tasks"].as_array() {
                for t in tasks {
                    let (_, created) = call_internal(
                        router,
                        Method::POST,
                        "/tasks",
                        bearer,
                        Some(json!({
                            "project_id": project_id,
                            "cycle_id": cycle_id,
                            "title": t["title"],
                            "issue_type": t.get("issue_type").and_then(|v| v.as_str()).unwrap_or("task"),
                            "priority": t.get("priority").and_then(|v| v.as_str()).unwrap_or("medium"),
                            "story_points": t.get("story_points"),
                            "status": "todo"
                        })),
                    )
                    .await?;
                    created_tasks.push(created["data"].clone());
                }
            }

            let prd_title = args["prd_title"]
                .as_str()
                .map(ToString::to_string)
                .unwrap_or_else(|| format!("{project_name} — Product Blueprint & PRD"));
            let (_, doc) = call_internal(
                router,
                Method::POST,
                "/docs",
                bearer,
                Some(json!({
                    "title": prd_title,
                    "project_id": project_id,
                    "template_id": if args.get("prd_content_md").is_some() { Value::Null } else { json!("prd") },
                    "content_md": args.get("prd_content_md")
                })),
            )
            .await?;

            Ok(json!({
                "project": proj["data"],
                "sprint": sprint["data"],
                "tasks_created": created_tasks.len(),
                "tasks": created_tasks,
                "prd_doc": doc["data"]
            }))
        }
        other => Err(format!("Unknown MCP tool: {other}")),
    }
}

pub fn build_mcp_state(api_v1_router: Router) -> McpState {
    McpState {
        api_v1_router,
        jwt: JwtService::new(JwtConfig::from_env()),
    }
}
