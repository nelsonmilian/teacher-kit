# Teacher Kit MCP specification

Status: draft, 2026-12-16. The Gemini facts come from the Gemini Apps Help Center and the Google Connected Apps Platform documentation, read on 2026-12-16. Sources are listed at the end.

## 1. Purpose

Teacher Kit can run inside a host app as two parts:

1. A skill. It holds the teaching interview, the writing rules and the workflow.
2. A remote MCP server. It runs Teacher Kit's code and returns checked results.

The host connects to the server with the Model Context Protocol. A host supplies the model, the skill loader and any tool-call UI. This document defines the server contract, then records what the Gemini app supports and how Teacher Kit fits there.

## 2. Architecture

```text
Teacher in a host app
  |
  |-- Skill: interview, writing rules, when to call tools
  |
  `-- MCP server: Teacher Kit
        |-- lookup_benchmarks
        |-- lookup_topics
        |-- get_standard_links
        |-- validate_pack
        |-- check_answers
        `-- build_page
              |
              `-- existing Python, Node and Rust/WASM code
                    returns JSON text and an artifact URL
```

The skill cannot call tools directly. It tells the model when to call which Teacher Kit tool. The model decides the call order and reads the JSON result.

## 3. Server

### 3.1 Transport

- One publicly reachable HTTPS endpoint. No `localhost` or private address.
- Streamable HTTP transport. `POST` carries JSON-RPC `initialize`, `tools/list` and `tools/call`.
- Stateless. Each call carries every input it needs.
- Return `application/json` for tool calls. Stream with `text/event-stream` only when needed.
- Return `405 Method Not Allowed` to `GET`. Do not hold a notification stream.
- Endpoint: `https://<host>/mcp/v1`. Use a new path version for a breaking schema change.
- Include server instructions in the `initialize` response.

Host-specific requirements, such as a protocol version ceiling or a schema freeze, are in the host sections below.

### 3.2 Server instructions

The `initialize` response includes a short instruction. It describes what the server does, not how to call each tool:

```text
Teacher Kit checks math worksheets, activities and lesson materials for teachers.
Use its tools to look up Florida math standards and topics, validate a pack,
check every answer, and build a printable page with a checked answer key.
Teacher Kit does not collect student names.
```

### 3.3 Common conventions

- Tool inputs are JSON. `pack_toml` is the full pack TOML file as a string. `lesson_js` is the lesson JavaScript as a string.
- Tool results are a JSON object serialized into `TextContent.text`.
- Success: `{"ok": true, ...}`.
- Recoverable failure: `{"ok": false, "errors": [{"code": "...", "message": "..."}]}`. The model can read the message and correct the pack.
- Terminal failure: an MCP error. Host platform codes, when they exist, are in the host section.
- Use `snake_case` names with a verb and a noun.
- Set annotations on every tool. No implicit defaults.
- Return compact JSON text. Do not echo the input pack, raw HTML or full reference data.
- Lookups return at most five matches. A check summary returns at most 20 problems. Keep artifact URLs short.

### 3.4 Tools in v1

| Tool | Purpose | Annotations |
| --- | --- | --- |
| `lookup_benchmarks` | Find Florida B.E.S.T. benchmarks by words and grade. | `readOnlyHint: true` |
| `lookup_topics` | Find math topics, prerequisites and common mistakes. | `readOnlyHint: true` |
| `get_standard_links` | Show what a benchmark builds on and leads to. | `readOnlyHint: true` |
| `validate_pack` | Check the pack structure and summary fields. | `readOnlyHint: true` |
| `check_answers` | Check every answer in a pack and an optional lesson. | `readOnlyHint: true` |
| `build_page` | Build the printable page and return its URL. | `readOnlyHint: false`, `destructiveHint: false`, `openWorldHint: false` |

Later versions can add plan and learner tools with the same shape: `check_plan`, `build_plan`, `learner_next`.

#### `lookup_benchmarks`

Input:

```json
{
  "type": "object",
  "properties": {
    "query": {"type": "string", "description": "Words about the skill or standard."},
    "grade": {"type": "string", "enum": ["PK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "912"]}
  },
  "required": ["query"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "matches": [
    {
      "code": "MA.6.AR.3.2",
      "grade": "6",
      "description": "Plain-language description of the benchmark.",
      "access_points": [{"code": "MA.6.AR.3.AP.2", "page": 51}],
      "topic": "Ratios and unit rates"
    }
  ],
  "notes": ["Read each benchmark against the problems. No program decides whether the problems are the work it asks for."]
}
```

#### `lookup_topics`

Input:

```json
{
  "type": "object",
  "properties": {
    "query": {"type": "string", "description": "Words about the topic or misconception."}
  },
  "required": ["query"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "matches": [
    {
      "id": "mt_ePXg_XyCKU",
      "name": "Bar Models for Ratios",
      "age_range": "ages 9 to 12",
      "area": "Ratio & Proportion",
      "description": "What the topic is.",
      "builds_on": [{"id": "mt_...", "name": "...", "strength": "hard"}],
      "common_mistakes": [
        {
          "name": "Short name of the mistake",
          "shows_up_as": "What the child does or says",
          "next_move": "A teaching move to try"
        }
      ]
    }
  ],
  "notes": ["Topic data is a suggestion to weigh, never a verdict on a child."]
}
```

#### `get_standard_links`

Input:

```json
{
  "type": "object",
  "properties": {
    "code": {"type": "string", "description": "Florida B.E.S.T. benchmark code."}
  },
  "required": ["code"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "code": "MA.6.AR.3.2",
  "builds_on": [{"code": "MA.5.AR.1.2", "description": "..."}],
  "leads_to": [{"code": "MA.7.AR.4.2", "description": "..."}],
  "notes": ["Florida says these lists are not complete."]
}
```

#### `validate_pack`

Input:

```json
{
  "type": "object",
  "properties": {
    "pack_toml": {"type": "string", "description": "The complete pack file."}
  },
  "required": ["pack_toml"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "errors": [],
  "warnings": [],
  "summary": {
    "title": {"en": "Game plan: keep the ratio"},
    "grade": 6,
    "benchmarks": ["MA.6.AR.3.2"],
    "problem_count": 6,
    "languages": ["en"]
  }
}
```

#### `check_answers`

Input:

```json
{
  "type": "object",
  "properties": {
    "pack_toml": {"type": "string", "description": "The complete pack file."},
    "lesson_js": {"type": "string", "description": "Optional lesson JavaScript."}
  },
  "required": ["pack_toml"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "summary": "7 of 7 answers confirmed.",
  "results": [
    {"id": "example", "ok": true, "message": ""},
    {"id": "p1", "ok": true, "message": ""}
  ],
  "unchecked": ["Wording, translated labels that are not native, and activity cards."]
}
```

The tool sets `ok: false` when any answer fails or the checker returns an error. The model must resolve every failure before claiming a checked page.

#### `build_page`

Input:

```json
{
  "type": "object",
  "properties": {
    "pack_toml": {"type": "string", "description": "The complete pack file."},
    "lesson_js": {"type": "string", "description": "Optional lesson JavaScript."},
    "options": {
      "type": "object",
      "properties": {
        "lang": {"type": "string"},
        "langs": {"type": "string", "description": "One or two language codes, such as en or en,ht."},
        "students": {"type": "boolean", "description": "Build a student page with no answers."},
        "on_screen": {"type": "boolean", "description": "With students, add answer boxes on screen."},
        "version": {"type": "string", "enum": ["A", "B", "C", "D"]},
        "paper": {"type": "string", "enum": ["letter", "a4"]},
        "orientation": {"type": "string", "enum": ["portrait", "landscape"]}
      },
      "additionalProperties": false
    }
  },
  "required": ["pack_toml"],
  "additionalProperties": false
}
```

Output:

```json
{
  "ok": true,
  "url": "https://<host>/a/<id>",
  "checks": {"confirmed": 7, "total": 7},
  "unchecked": ["Wording and activity cards."]
}
```

The server builds the page with the same code the local CLI uses. It stores the file under a random ID, serves it at a short URL, and deletes it after a set time. The page is not returned in the tool result. It can be several megabytes because it carries the interpreter and the WASM checker.

`build_page` fails when the checks fail. It does not return a URL for an unchecked page.

### 3.5 Security and privacy

- Teacher Kit never asks for or writes student names. The existing privacy scan stays in the server path.
- A pack may contain teacher-written text. Keep logs minimal and delete artifacts after their lifetime.
- Treat pack TOML and lesson JavaScript as untrusted input. Run pack checks in a subprocess with time and memory limits. Do not run them inside the MCP server process. The existing checker already runs each check in a VM sandbox with a turn limit; keep that and add a process-level limit.
- Cap request size. A pack of a few hundred kilobytes is enough. Reject larger inputs with a descriptive error.
- Protect the public endpoint with rate limits. Add authentication when accounts or saved data exist.
- Allow the host platform's outbound IP ranges through any firewall or WAF.

### 3.6 Versioning

- Path version: `/mcp/v1`, then `/mcp/v2` for breaking changes.
- Keep tool names and input schemas stable within a version.
- Add an optional input field only when the change is backward compatible.
- Artifact URLs do not depend on tool schemas.

## 4. Gemini app

The Gemini app connects to a remote MCP server as a custom Connected App. A Gemini skill supplies the workflow instructions.

### 4.1 Transport and protocol

| Item | Requirement |
| --- | --- |
| Endpoint | One public HTTPS URL. Google cannot reach `localhost` or private addresses. |
| Transport | Streamable HTTP. Legacy HTTP+SSE (2024-11-05) is not supported. |
| Protocol version | Up to `2025-11-25`. Newer versions are not yet supported. |
| Response | `application/json` or `text/event-stream`. |
| `GET` stream | Optional. A stateless server can return `405 Method Not Allowed`. |
| Caller identity | Google sends `User-Agent: Google` on JSON-RPC requests. |
| Schema changes | Not allowed after registration. Google takes a snapshot of tools, arguments and server instructions. Use versioned paths. |

### 4.2 Supported MCP surface

Supported and documented:

| Feature | Notes |
| --- | --- |
| `initialize` | Server `instructions` are ingested into the model prompt. |
| `tools/list` | Tool name, description, JSON Schema input and annotations. |
| `tools/call` | Request and response. Tool results use `TextContent`. |
| `structuredContent` | Not supported. Serialize structured data as JSON text in `TextContent`. |
| Tool annotations | `readOnlyHint`, `destructiveHint`, `openWorldHint`. Gemini uses them for confirmation prompts. |
| Tool Context | `_meta` signals added to `tools/call`: `user_locale`, `current_user_location_coarse`, `current_user_location_fine`. Enabled per tool in Connected Console. |
| URLs in results | Allowed as text. Keep them short. |
| Errors | JSON-RPC errors plus platform codes such as `USER_RATE_LIMITED` (-32300), `MISSING_REQUIRED_INFORMATION` (-32301), `USER_PERMISSION_DENIED` (-32302), `RUNTIME_ERROR` (-32400), `DEADLINE_EXCEEDED` (-32500), `RESOURCE_EXHAUSTED` (-32501) and `SERVICE_UNAVAILABLE` (-32502). |
| MCP Apps UI | Optional UI widgets. Beta and may be ignored. See section 4.4. |

Not documented or explicitly missing:

- MCP prompts (`prompts/list`, `prompts/get`). Gemini skills fill this role.
- MCP data resources (`resources/list`, `resources/read`). Only UI resources are fetched, at tool ingestion.
- Sampling, elicitation, roots, logging and progress notifications.
- Async tools or tasks. Tool calls are request and response. No timeout number is published.
- Binary or file outputs, image content and embedded resources. The documented result type is text in `TextContent`.
- Numeric limits on tool count, payload size or timeout. The docs say "dozens of tools" and deeply nested schemas are flagged in review, and that guardrails exist for context, latency and reasoning steps.

Teacher Kit does not need the location or locale signals. It takes the language from the pack, not from the user's account.

### 4.3 Authentication

Gemini accepts these modes:

- No auth. The endpoint returns `200 OK` to unauthenticated `initialize` and `tools/list`.
- OAuth 2.1 with PKCE and a user-delegated flow. Client registration uses Dynamic Client Registration (RFC 7591), Client ID Metadata Documents, or a pre-registered client ID and secret.
- Machine-to-machine OAuth client credentials.

Discovery uses OAuth Protected Resource Metadata (RFC 9728) and Authorization Server Metadata (RFC 8414 or OpenID configuration).

Teacher Kit v1 needs no auth. Its tools are stateless and take all inputs in the call.

### 4.4 MCP Apps UI

The platform follows the MCP Apps specification (SEP-1865).

- A tool binds to a UI resource with `meta: { ui: { resourceUri: "ui://..." } }`.
- UI resources use `text/html`, `text/html;profile=mcp-app`, `text/javascript` or `text/css`.
- Gemini fetches UI resources at tool ingestion. Changes need a re-sync or a new version.
- Limits: 15 MB per resource, 100 MB total.
- Modes: inline card, carousel and fullscreen. Modals, nested scrolling, breadcrumbs and duplicate inputs inside cards are not allowed.
- CSP: inline scripts allowed, external scripts need SRI, `wasm-unsafe-eval` allowed, `data:` and `blob:` only if declared.
- Shape: `structuredContent` is not supported, and the docs do not describe how tool data reaches the widget. Test the handoff before building on it.

The Connected Console warns: "MCP Apps for Connected Apps is in beta and may not be available. UI resources found on your server may be ignored if detected."

### 4.5 Registration and availability

Two ways exist:

1. **Custom app by URL.** A user adds the MCP server URL under Settings, Connected Apps. Available in the U.S., to users 18 and over with a personal Google Account, History on, in English, on Gemini web and mobile. Google does not review or monitor the server. Test with Gemini Apps Developer Mode at `gemini.google.com/devmode`.
2. **Published connected app.** Register in Google Connected Console. This needs app details, a 512 px icon, at least three capabilities and example prompts, Terms of Service and Privacy Policy URLs, domain verification at `/.well-known/google-connected-apps`, a tool sync, testers with `@gmail.com` accounts, and Google review before publishing. Availability by country, language and Google product is set in Connected Console.

### 4.6 Skill side

Each Teacher Kit workflow is its own Gemini skill. Upload one skill folder or `.zip` with `SKILL.md` at the root. Gemini app skill limits:

- One skill per upload.
- At most 100 files, 100 MB total and a `SKILL.md` under 10 MB.
- `name` is kebab-case, at most 64 characters. `description` is at most 1,024 characters.
- Supported files are text, document, data, image and code types such as `.md`, `.json`, `.py`, `.sh` and `.js`. Unsupported: binaries, `.wasm`, `.mjs`, `.pyc`, `__pycache__`, archives, extensionless files such as `LICENSE`, `.ts` and `.sql`.
- Scripts in a skill are blocked from internet access and external calls.

The Gemini variant of a skill contains only `SKILL.md` and small reference files. The code lives in the MCP server. Do not upload the current plugin skill folders as they are: they carry `.mjs`, `.wasm`, `.license` files, `__pycache__` and megabytes of page assets.

`SKILL.md` tells Gemini:

- Ask one question at a time. Ask once for missing inputs.
- Write the pack TOML. Call `@Teacher Kit` tools for lookup, validation, checks and the page.
- Never say an answer is checked unless `check_answers` returned ok.
- Never say a benchmark is covered unless the tool returned it.
- Disclose what code did not check, as the local skill does.
- Do not ask for or write student names.

The skill upload is manual today: Customize, Skills, Create, Upload. Gemini can also create a skill from a chat. Skill sharing is rolling out in the Gemini app.

### 4.7 Verification checklist

Run these in Gemini Apps Developer Mode with a U.S. personal Google Account, History on:

1. Connect the custom MCP app by URL. Confirm `initialize` instructions and `tools/list` appear.
2. Call each tool with valid and invalid input. Confirm Gemini parses the JSON in `TextContent`.
3. Upload the Gemini skill. Confirm `/` or `@` selects it. Confirm the skill directs Gemini to call `@Teacher Kit` tools.
4. Confirm a failed check stops the page claim. Confirm `build_page` fails when checks fail.
5. Open the artifact URL in the Gemini web app and mobile app.
6. Confirm annotations and any write confirmation behave as expected.
7. If an MCP App widget is built, confirm it renders and receives its data. If it does not, fall back to the URL.
8. Test a long pack and a check that runs near the time limit.
9. Confirm the skill upload passes Gemini's file checks.
10. Then register in Connected Console for preview and review.

### 4.8 Open questions

- Does a Gemini skill reliably trigger a Connected App's tools from its instructions, or does the user need to mention the app?
- How do tool result links render in the Gemini app? Can Gemini open the URL, or does the user click it?
- What is the actual tool timeout? Only the `DEADLINE_EXCEEDED` code is documented.
- Do MCP App widgets receive tool results without `structuredContent`?
- Does MCP Apps UI render for unregistered custom apps added by URL, or only for published apps in Connected Console?
- Will skill sharing and Drive attachments change the install step for teachers?

## 5. Sources

Gemini Apps Help:

- [Create and manage skills for Gemini Apps](https://support.google.com/gemini/answer/17094296)
- [Transfer skills from other platforms to Gemini Apps](https://support.google.com/gemini/answer/18977944)
- [Write effective skills for Gemini Apps](https://support.google.com/gemini/answer/17102773)
- [Connect and manage custom apps for Gemini Apps](https://support.google.com/gemini/answer/17209137)
- [Customize your Gemini chats experience](https://support.google.com/gemini/answer/18736938)
- [About the transition from Gems to skills](https://knowledge.workspace.google.com/admin/generative-ai/gemini-app/about-the-transition-to-skills)

Google Connected Apps Platform:

- [MCP server developer guide](https://developers.google.com/connected-apps/mcp)
- [MCP connected app integration standards](https://developers.google.com/connected-apps/mcp/server-optimization)
- [Design guidelines for Connected Apps](https://developers.google.com/connected-apps/mcp/guidelines)
- [Gemini Apps Developer Mode](https://developers.google.com/connected-apps/mcp/dev-mode)
- [Test, debug, and evaluate in Gemini Apps Developer Mode](https://developers.google.com/connected-apps/mcp/dev-mode/usage)
- [OAuth 2.1 implementation guide](https://developers.google.com/connected-apps/mcp/oauth)
- [Prerequisites for using connected apps](https://developers.google.com/connected-apps/gpc/prerequisites)
- [Register, test, and publish your connected app](https://developers.google.com/connected-apps/gpc/perform-the-steps)
- [Troubleshoot your registration](https://developers.google.com/connected-apps/gpc/troubleshooting)
- [Developer's guide to implementing MCP apps in Gemini](https://cloud.google.com/blog/topics/developers-practitioners/devs-guide-to-mcp-apps-in-gemini)
