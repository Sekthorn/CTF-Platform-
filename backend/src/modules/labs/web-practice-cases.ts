type Control = readonly [requirement: string, field: string, passing: string, failing: string];
export interface PracticeCase {
  scenario: string;
  checks: readonly [Control, Control];
}

const cases: Record<string, PracticeCase> = {
  "http-method-verb-safety-lab": {
    scenario: "Audit a profile service after its HTTP handlers were reorganized.",
    checks: [
      ["Reading a profile must leave the database untouched.", "Writes during GET /profile", "0", "1"],
      ["Changing a profile must require an authenticated owner.", "Update from signed-out client", "401, no changes", "200, profile changed"],
    ],
  },
  "owasp-top10-taxonomy-lab": {
    scenario: "Review proposed classifications for a cross-tenant records incident.",
    checks: [
      ["Classify a missing object ownership check under broken access control.", "OWASP 2021 category", "A01 Broken Access Control", "A02 Cryptographic Failures"],
      ["Record an observed disclosure as a confidentiality impact.", "Impact recorded", "Confidentiality", "Availability only"],
    ],
  },
  "tls-https-transport-basics-lab": {
    scenario: "Compare browser transport checks for a staff portal.",
    checks: [
      ["Require HTTPS for subsequent visits through an active HSTS policy.", "HTTPS response header", "Strict-Transport-Security: max-age=31536000", "Strict-Transport-Security: max-age=0"],
      ["Load the sign-in form and its submission over HTTPS.", "Form submission destination", "https://portal.example/session", "http://portal.example/session"],
    ],
  },
  "same-origin-policy-boundaries-lab": {
    scenario: "Review origin comparisons used by a document viewer.",
    checks: [
      ["Treat a scheme change on the same hostname as cross-origin.", "HTTP document opening an HTTPS document", "Cross-origin", "Same origin"],
      ["Treat a non-default port change as cross-origin.", "HTTPS port 443 compared with port 8443", "Cross-origin", "Same origin"],
    ],
  },
  "cors-preflight-trust-flaws-lab": {
    scenario: "Inspect CORS test results for a partner API.",
    checks: [
      ["Allow browser reads only from the approved partner origin.", "Unlisted origin response", "No allow-origin header", "Request origin echoed"],
      ["Keep cached responses distinct when the allow-origin header varies by origin.", "Cache variation", "Vary: Origin", "Vary: Accept-Encoding only"],
    ],
  },
  "rfc6265-cookie-flags-lab": {
    scenario: "Evaluate the session cookie returned after a successful login.",
    checks: [
      ["Keep the session cookie off cleartext connections.", "Secure attribute", "Present", "Absent"],
      ["Keep the cookie inaccessible to page scripts.", "HttpOnly attribute", "Present", "Absent"],
    ],
  },
  "browser-storage-session-basics-lab": {
    scenario: "Audit where a browser keeps its session credential and what happens on logout.",
    checks: [
      ["Keep the credential inaccessible to page JavaScript.", "Credential location", "HttpOnly cookie", "localStorage"],
      ["Revoke the prior session when the user logs out.", "Server check after logout", "Old session rejected", "Old session accepted"],
    ],
  },
  "web-proxy-interception-lab": {
    scenario: "Review the application's handling of identity headers behind its gateway.",
    checks: [
      ["Discard identity headers supplied by an external client.", "Gateway identity header policy", "Replace with verified identity", "Forward client value"],
      ["Reject direct application traffic lacking a verified gateway identity.", "Direct backend request", "Denied", "Accepted"],
    ],
  },
  "owasp-threat-modeling-a00-lab": {
    scenario: "Review a threat model for a new document-sharing service.",
    checks: [
      ["Model the trust boundary between the public upload and the private processor.", "Data-flow model", "Boundary recorded between upload and worker", "Single trusted zone for both"],
      ["Assign the resulting security requirement to an accountable owner.", "Review ticket", "Owner and acceptance test recorded", "Owner unassigned"],
    ],
  },
  "client-side-inspection": {
    scenario: "Assess which information belongs in a downloadable browser bundle.",
    checks: [
      ["Exclude private service credentials from public assets.", "Bundle scan", "Public configuration only", "Private service credential present"],
      ["Authorize restricted actions on the server.", "Direct request without entitlement", "403", "200"],
    ],
  },
  "weak-admin-password": {
    scenario: "Compare enrollment and sign-in policy records for administrator accounts.",
    checks: [
      ["Reject passwords on the organization's compromised-password list.", "Enrollment with listed password", "Rejected", "Accepted"],
      ["Require a second factor for administrative access.", "Login with password alone", "Additional factor required", "Admin session issued"],
    ],
  },
  "username-enumeration": {
    scenario: "Compare login failures for an unknown account and a wrong password.",
    checks: [
      ["Show the same public failure text for both cases.", "Failure messages", "Identical", "Different by account existence"],
      ["Use the same HTTP status for both cases.", "Status pair", "401 and 401", "404 and 401"],
    ],
  },
  "idor-profile-view": {
    scenario: "Review access checks for private profile records.",
    checks: [
      ["Scope profile retrieval to the authenticated user's authorized records.", "Database lookup scope", "Authorized profiles for caller", "All profiles"],
      ["Deny the recorded cross-account read.", "Cross-account audit result", "No profile returned", "Other profile returned"],
    ],
  },
  "password-reset-token-flaw": {
    scenario: "Review the lifecycle of account recovery tokens.",
    checks: [
      ["Bind a reset token to its intended account.", "Token issued for A presented for B", "Rejected", "Accepted"],
      ["Permit exactly one successful redemption.", "Second redemption", "Rejected", "Accepted"],
    ],
  },
  "missing-role-authorization-check": {
    scenario: "Review deployment tests for a staff-only reporting endpoint.",
    checks: [
      ["Enforce the staff role on the report endpoint itself.", "Standard user opening report directly", "403", "200"],
      ["Deny requests when the role lookup fails.", "Directory timeout", "Access denied", "Request allowed"],
    ],
  },
  "bola-order-resource-hijack": {
    scenario: "Inspect authorization results for an order history service.",
    checks: [
      ["Restrict an order read to its owning tenant.", "Foreign tenant reading order", "Denied", "Allowed"],
      ["Apply the same boundary to order updates.", "Foreign tenant updating order", "Denied", "Allowed"],
    ],
  },
  "session-fixation-vulnerability": {
    scenario: "Review session identifiers across the login boundary.",
    checks: [
      ["Issue a fresh session identifier after authentication.", "Identifier before and after login", "Different", "Same"],
      ["Invalidate the pre-login identifier for authenticated operations.", "Original identifier used after login", "Denied", "Accepted"],
    ],
  },
  "jwt-none-algorithm-bypass": {
    scenario: "Compare token validation policies for a signed-token service.",
    checks: [
      ["Require a valid signature on every accepted token.", "Unsigned token", "Rejected", "Accepted"],
      ["Choose acceptable signing algorithms from trusted service configuration.", "Algorithm policy source", "Server allowlist", "Incoming token only"],
    ],
  },
  "privilege-escalation-parameter-tampering": {
    scenario: "Audit a self-service account settings submission.",
    checks: [
      ["Restrict profile updates to editable fields.", "Profile write schema", "Display name and locale only", "All user properties"],
      ["Require administrative authorization for role changes.", "Standard user role-change request", "Denied", "Allowed"],
    ],
  },
  "mfa-response-manipulation-bypass": {
    scenario: "Review server-side session states during multi-factor sign-in.",
    checks: [
      ["Issue a full session only after verified completion of the second factor.", "Session after password alone", "Pending verification", "Fully authenticated"],
      ["Protect private routes when a session is pending.", "Pending session on private route", "Denied", "Allowed"],
    ],
  },
  "classic-login-bypass-sqli": {
    scenario: "Review database traces from an authentication refactor.",
    checks: [
      ["Keep the identity lookup statement constant across different login names.", "Statement template digest", "Same across inputs", "Varies by supplied name"],
      ["Pass the name as a bound parameter.", "Value bindings in trace", "One name binding", "No bindings"],
    ],
  },
  "numeric-sql-injection-query": {
    scenario: "Review a handler that looks up a numeric catalog item.",
    checks: [
      ["Reject an item identifier that fails integer validation.", "Non-integer ID", "400 before database access", "Database queried"],
      ["Bind the parsed integer to a fixed statement.", "Lookup trace", "Integer parameter bound", "Value rendered in SQL text"],
    ],
  },
  "union-based-data-extraction": {
    scenario: "Review a reporting account and the statement it executes.",
    checks: [
      ["Limit the reporting account to its approved sales view.", "Readable objects", "sales_summary only", "All schema tables"],
      ["Keep filter values separate from SQL structure.", "Filter handling", "Bound parameters", "Text concatenation"],
    ],
  },
  "error-based-sql-injection": {
    scenario: "Inspect how the service handles a failed database query.",
    checks: [
      ["Keep database diagnostics out of the public response.", "Client error body", "Generic message with incident ID", "Database message and schema"],
      ["Retain diagnostic detail only in restricted server logs.", "Diagnostic log access", "Operations role only", "Public download"],
    ],
  },
  "boolean-based-blind-sqli": {
    scenario: "Review two search implementations that accept an optional condition value.",
    checks: [
      ["Keep supplied values out of the SQL predicate structure.", "Predicate construction", "Fixed predicate and bound value", "Predicate assembled from form text"],
      ["Restrict the database reader to its required view.", "Reader grants", "SELECT on search view only", "SELECT on all application tables"],
    ],
  },
  "time-based-blind-sqli": {
    scenario: "Evaluate query handling in a time-sensitive search service.",
    checks: [
      ["Bind the search term to a fixed query.", "Search term trace", "Driver parameter", "Embedded in statement text"],
      ["Enforce the service's 500 ms statement deadline.", "Database statement timeout", "500 ms", "Disabled"],
    ],
  },
  "second-order-stored-sqli": {
    scenario: "Inspect a profile label stored today and reused in a nightly job.",
    checks: [
      ["Bind the label when the profile is written.", "Profile writer", "Parameterized insert", "Concatenated insert"],
      ["Bind it again when the report job reuses it.", "Report lookup", "Parameterized lookup", "Saved text joined into query"],
    ],
  },
  "order-by-clause-sqli": {
    scenario: "Review a table widget that supports sorting.",
    checks: [
      ["Map client column labels to known database column identifiers.", "Sort column policy", "Fixed label mapping", "Verbatim input"],
      ["Limit sort direction to the two supported choices.", "Sort direction policy", "Enum with rejection of unknown values", "Arbitrary text"],
    ],
  },
  "blind-sqli-http-header": {
    scenario: "Inspect telemetry that writes client metadata to a database.",
    checks: [
      ["Treat header values as data in the insert statement.", "Telemetry insert", "Bound header parameter", "Header concatenated into SQL"],
      ["Limit the telemetry writer to append-only access.", "Database permissions", "INSERT on telemetry only", "Database administrator"],
    ],
  },
  "waf-filter-bypass-sqli": {
    scenario: "Compare application behavior with the edge filter temporarily unavailable in a test fixture.",
    checks: [
      ["Preserve parameter binding inside the application.", "Application SQL trace", "Fixed template and bindings", "Query assembled by string joining"],
      ["Keep database grants limited to required operations.", "Application account", "Scoped application grants", "Global administrative grants"],
    ],
  },
  "reflected-xss-basic-alert": {
    scenario: "Audit how a search page renders a query in a result heading.",
    checks: [
      ["Render the query as text content.", "Heading update", "Text node assignment", "HTML fragment assignment"],
      ["Keep the template's contextual escaping enabled.", "Template setting", "Autoescape on", "Autoescape off"],
    ],
  },
  "dom-innerhtml-injection": {
    scenario: "Review the rendering of an untrusted chat nickname.",
    checks: [
      ["Assign the nickname to a text-only DOM property.", "DOM sink", "textContent", "innerHTML"],
      ["Pass a literal string as the nickname value.", "Input representation", "Plain string", "Parsed HTML fragment"],
    ],
  },
  "stored-guestbook-xss": {
    scenario: "Inspect the public and moderator views of stored guestbook comments.",
    checks: [
      ["Render stored comments as text on the public page.", "Public renderer", "Escaped text", "Raw HTML"],
      ["Use the same protection in the moderator queue.", "Moderator renderer", "Escaped text", "Raw HTML"],
    ],
  },
  "attribute-based-xss-breakout": {
    scenario: "Audit a generated input element whose title comes from a profile field.",
    checks: [
      ["Keep the title attribute name fixed in the template.", "Attribute name source", "Literal title", "User-selectable attribute name"],
      ["Encode the value for its quoted attribute context.", "Attribute serializer", "Context-aware escaping", "Direct interpolation without escaping"],
    ],
  },
  "javascript-url-scheme-xss": {
    scenario: "Review rules for user-submitted external profile links.",
    checks: [
      ["Limit navigation to the approved HTTPS scheme.", "Parsed URL scheme allowlist", "HTTPS only", "All schemes"],
      ["Apply the decision to the normalized URL used for navigation.", "Checked representation", "Parsed final URL", "Unparsed display label"],
    ],
  },
  "filter-evasion-event-handlers": {
    scenario: "Inspect a rich-text sanitizer that permits basic formatting.",
    checks: [
      ["Remove event handler attributes from the parsed document.", "Attribute policy", "Formatting allowlist only", "All attributes retained"],
      ["Keep allowed elements limited to the formatting specification.", "Element policy", "Documented formatting tags only", "All parsed tags"],
    ],
  },
  "dom-document-write-injection": {
    scenario: "Review a browser component that displays a visitor greeting.",
    checks: [
      ["Build the greeting using DOM nodes.", "Rendering operation", "Create and append text node", "Write string into document stream"],
      ["Keep the visitor name as literal text.", "Name representation", "Literal text", "Parsed markup"],
    ],
  },
  "blind-xss-admin-log-exfiltration": {
    scenario: "Review a private console that displays client-supplied log messages.",
    checks: [
      ["Render log fields as plain text in the console.", "Log viewer sink", "Text-only renderer", "Raw HTML renderer"],
      ["Limit log access to authorized support staff.", "Viewer access", "Support role required", "Any authenticated user"],
    ],
  },
  "markdown-parser-script-injection": {
    scenario: "Review the processing order for user-authored Markdown.",
    checks: [
      ["Disable embedded raw HTML in the Markdown parser.", "Raw HTML setting", "Disabled", "Enabled"],
      ["Sanitize the final HTML after all transformations.", "Sanitization stage", "After final render", "Only before Markdown parsing"],
    ],
  },
  "csp-bypass-script-gadget": {
    scenario: "Inspect a site's script policy and its trusted resource loader.",
    checks: [
      ["Authorize executable inline scripts using a fresh response nonce.", "Inline script policy", "Per-response nonce", "All inline scripts allowed"],
      ["Restrict loader destinations to approved assets.", "Loader source", "Fixed asset manifest", "User-selected URL"],
    ],
  },
  "basic-directory-traversal": {
    scenario: "Review how a document server resolves stored filenames.",
    checks: [
      ["Compare the resolved file path against the authorization root.", "Boundary check", "Canonical path with directory boundary", "Raw string prefix only"],
      ["Refuse a symlink that resolves outside the root.", "Outside-root symlink", "Rejected", "Followed"],
    ],
  },
  "absolute-path-file-disclosure": {
    scenario: "Audit a download service that accepts a public document identifier.",
    checks: [
      ["Translate public identifiers with a server-owned file map.", "File selection", "Authorized ID mapping", "Client supplies host path"],
      ["Reject requests for records outside the caller's collection.", "Other collection's document", "Denied", "Served"],
    ],
  },
  "path-traversal-extension-append": {
    scenario: "Review a text export endpoint that appends a filename extension.",
    checks: [
      ["Check the canonical destination after constructing the final filename.", "Validation stage", "After suffix and path resolution", "Before final filename construction"],
      ["Enforce containment beneath the export directory.", "Resolved destination outside exports", "Rejected", "Opened"],
    ],
  },
  "unrestricted-avatar-upload": {
    scenario: "Review a profile service's avatar ingestion policy.",
    checks: [
      ["Decode and re-encode an accepted image before publication.", "Published bytes", "Generated from decoded pixels", "Original upload"],
      ["Store published avatars in a non-executable location.", "Storage permissions", "Static media only", "Script execution enabled"],
    ],
  },
  "client-side-upload-filter-bypass": {
    scenario: "Compare server-side upload checks for a file submission form.",
    checks: [
      ["Perform file type verification on the server.", "Type decision source", "Server decoder", "Browser-reported type only"],
      ["Enforce the size limit before accepting the full upload.", "Server byte limit", "Bounded stream with rejection", "Client-side check only"],
    ],
  },
  "double-extension-file-execution": {
    scenario: "Inspect the names and storage used for submitted documents.",
    checks: [
      ["Assign storage keys independently of user filenames.", "Storage key", "Server-generated opaque key", "Original filename"],
      ["Serve the files through a static-only media handler.", "Media handler", "Byte streaming only", "Executable handlers enabled"],
    ],
  },
  "lfi-to-log-poisoning": {
    scenario: "Audit a diagnostic page that displays selected application logs.",
    checks: [
      ["Select the log through a fixed server-owned list.", "Log selection", "Named diagnostic IDs", "Client-selected filesystem paths"],
      ["Read logs strictly as data.", "Display operation", "Text reader", "Template include"],
    ],
  },
  "zip-slip-path-traversal": {
    scenario: "Review archive extraction before a deployment package is accepted.",
    checks: [
      ["Require each resolved entry to stay inside the extraction directory.", "Outside-root entry", "Rejected before writing", "Written to resolved path"],
      ["Reject symlink entries under the package policy.", "Archive symlink", "Rejected", "Created"],
    ],
  },
  "remote-file-inclusion-simulation": {
    scenario: "Review how a tenant theme selects its layout.",
    checks: [
      ["Load layouts only from the local approved theme registry.", "Layout source", "Registered local template", "Request-supplied remote URL"],
      ["Deny network reads from the template renderer.", "Renderer egress", "Denied", "Unrestricted"],
    ],
  },
  "polyglot-file-upload-rce": {
    scenario: "Review the publication pipeline for uploaded image assets.",
    checks: [
      ["Publish only bytes regenerated by an approved image decoder.", "Published artifact", "Re-encoded image", "Original upload after signature check"],
      ["Keep media delivery isolated from executable content handlers.", "Delivery mode", "Static media origin", "Application interpreter"],
    ],
  },
  "api-debug-endpoint-disclosure": {
    scenario: "Compare production diagnostics configurations.",
    checks: [
      ["Disable developer debug responses on public routes.", "Public diagnostic response", "Unavailable", "Environment dump"],
      ["Redact secrets from operational diagnostics.", "Restricted support snapshot", "Sensitive fields redacted", "Raw credential fields"],
    ],
  },
  "missing-api-authentication": {
    scenario: "Review authentication tests for a private API.",
    checks: [
      ["Reject requests without credentials before reading the resource.", "Anonymous request", "401 before lookup", "Record returned"],
      ["Reject credentials after expiration.", "Expired session", "401", "200"],
    ],
  },
  "mass-assignment-privilege-escalation": {
    scenario: "Audit request binding in a user registration handler.",
    checks: [
      ["Bind only explicitly editable registration fields.", "Binding policy", "Allowlisted registration DTO", "All model properties"],
      ["Assign initial privileges using server policy.", "Initial role source", "Server default", "Request body"],
    ],
  },
  "excessive-data-exposure-api": {
    scenario: "Review the public representation of an account record.",
    checks: [
      ["Serialize only fields in the public response schema.", "Response builder", "Explicit public projection", "Full persistence entity"],
      ["Omit private contact data for unrelated callers.", "Public response sample", "Handle and avatar only", "Handle, avatar and private email"],
    ],
  },
  "basic-ssrf-loopback-service": {
    scenario: "Review egress checks for a service that fetches an approved partner resource.",
    checks: [
      ["Require a destination on the approved partner list.", "Initial destination check", "Exact approved host", "Any HTTP host"],
      ["Reject connections resolving to loopback.", "Loopback address after resolution", "Denied", "Allowed"],
    ],
  },
  "ssrf-cloud-metadata-exfiltration": {
    scenario: "Inspect network controls for a cloud-hosted URL fetcher.",
    checks: [
      ["Deny access to link-local destinations at the network boundary.", "Link-local egress test", "Blocked", "Reachable"],
      ["Keep instance credentials out of the fetcher workload.", "Fetcher workload identity", "No metadata credential access", "Host credentials exposed"],
    ],
  },
  "bopla-property-tampering": {
    scenario: "Audit an update API shared by account owners and billing staff.",
    checks: [
      ["Authorize protected billing fields individually.", "Ordinary owner modifying credit limit", "Denied", "Allowed"],
      ["Apply authorized fields within the transaction only.", "Unauthorized mixed-field update", "Rejected before commit", "Protected field persisted"],
    ],
  },
  "rate-limit-bypass-header-spoof": {
    scenario: "Review how an API selects its rate-limit bucket.",
    checks: [
      ["Accept forwarding information only from a trusted proxy.", "Client-provided forwarding header", "Ignored at public ingress", "Used as identity"],
      ["Group repeated authenticated requests by stable caller identity.", "Authenticated bucket key", "Verified account ID", "Arbitrary request label"],
    ],
  },
  "multi-stage-api-exploitation-chain": {
    scenario: "Review a two-stage workflow for exporting restricted reports.",
    checks: [
      ["Authorize report creation against the source tenant.", "Cross-tenant creation test", "Denied", "Allowed"],
      ["Authorize the download independently at retrieval.", "Download with unrelated account", "Denied", "Allowed"],
    ],
  },
  "invoice-vault": {
    scenario: "Review access records for a private invoice vault.",
    checks: [
      ["Require the caller to belong to the invoice tenant.", "Other tenant reading an invoice", "Denied", "Allowed"],
      ["Apply the same check to PDF export.", "Other tenant exporting PDF", "Denied", "Allowed"],
    ],
  },
  "ghost-patient": {
    scenario: "Review a clinic's patient chart retrieval controls.",
    checks: [
      ["Scope chart access to a documented care relationship.", "Clinician outside care team", "Denied", "Allowed"],
      ["Deny access once a care relationship expires.", "Former care team member", "Denied", "Allowed"],
    ],
  },
  "link-preview": {
    scenario: "Review the network policy used while generating link previews.",
    checks: [
      ["Validate each redirect against the preview destination policy.", "Redirect check", "Every hop", "First URL only"],
      ["Bind the connection to an approved resolved address.", "Connection address", "Validated address", "Fresh unchecked resolution"],
    ],
  },
  "metadata-maze": {
    scenario: "Review network isolation for a content fetcher in a cloud workload.",
    checks: [
      ["Reject private and link-local destinations after resolution.", "Resolved address check", "Applied before connecting", "Hostname text only"],
      ["Restrict redirects from approved public resources.", "Redirect to disallowed network", "Rejected", "Followed"],
    ],
  },
  "ping-pong": {
    scenario: "Inspect a network diagnostic service before deployment.",
    checks: [
      ["Launch the diagnostic without invoking a command shell.", "Process API", "Direct executable and argument array", "Shell command string"],
      ["Limit targets to addresses admitted by the diagnostic policy.", "Destination validation", "Parsed address and allowlist", "Unrestricted text"],
    ],
  },
  "log-cruncher": {
    scenario: "Review the log processing service's job launcher.",
    checks: [
      ["Select the processing operation from a fixed command map.", "Command selection", "Server-owned operation map", "Job supplies command text"],
      ["Pass the validated filename as a separate argument.", "Filename handling", "Single argument with option boundary", "Interpolated shell text"],
    ],
  },
  "token-trouble": {
    scenario: "Review acceptance criteria for access tokens issued to a service.",
    checks: [
      ["Reject tokens issued for a different audience.", "Wrong audience test", "Rejected", "Accepted"],
      ["Reject tokens past the allowed lifetime.", "Expired token test", "Rejected", "Accepted"],
    ],
  },
  "key-confusion": {
    scenario: "Review the key registry for a signed-token verifier.",
    checks: [
      ["Bind each verification key to its configured algorithm family.", "Key metadata", "Fixed algorithm and purpose", "Any token-specified algorithm"],
      ["Resolve key IDs only from the trusted issuer registry.", "Unrecognized key ID", "Rejected", "External key lookup"],
    ],
  },
  "flash-sale": {
    scenario: "Review stock reservation results under concurrent checkout.",
    checks: [
      ["Prevent two reservations from consuming the same final item.", "Final unit, two shoppers", "One reservation committed", "Two reservations committed"],
      ["Keep inventory and reservation creation atomic.", "Injected reservation write failure", "Inventory debit rolled back", "Inventory debit persisted"],
    ],
  },
  "double-spend": {
    scenario: "Review wallet transfers after repeated transaction submissions.",
    checks: [
      ["Make a repeated client transaction ID idempotent.", "Same transfer sent twice", "One debit", "Two debits"],
      ["Keep both account entries in one transaction.", "Credit write failure", "Debit rolled back", "Debit persisted"],
    ],
  },
  "cookie-monster": {
    scenario: "Review a service that persists preferences in a cookie.",
    checks: [
      ["Deserialize only simple validated data.", "Decoder", "JSON with a fixed schema", "Native object deserializer"],
      ["Reject unauthenticated changes to server-trusted state.", "Modified signed cookie", "Rejected", "Trusted"],
    ],
  },
  "object-lessons": {
    scenario: "Review message decoding at a job queue boundary.",
    checks: [
      ["Allow only the documented message type and field schema.", "Message type selection", "Fixed decoder per topic", "Sender selects runtime class"],
      ["Reject unknown fields before invoking a handler.", "Unexpected privileged field", "Message rejected", "Passed to handler"],
    ],
  },
};

export function getPracticeCase(slug: string) {
  return Object.hasOwn(cases, slug) ? cases[slug] : null;
}
