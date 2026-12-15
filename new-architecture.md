Yes, you can deploy the Express backend directly on Vercel. Vercel officially supports Express applications with zero-configuration deployment. You don't need Railway, Render or GCP for your API. 

vercel.com

Your revised stack is a strong serverless-first architecture. I would approve it with two architectural changes concerning Neon sandbox execution and real-time communication.
1. Final recommended stack
Layer	Technology	Verdict
Frontend + Marketing	Next.js + Vercel	Approved
Backend	Express + TypeScript	Approved
Backend hosting	Vercel Functions	Approved
Background jobs	Inngest	Approved
Application DB	Neon PostgreSQL	Approved
SQL execution	PostgreSQL inside Vercel Sandbox	Adjusted
Execution isolation	Vercel Sandbox	Approved
Job orchestration	Inngest	Approved
Real-time updates	Inngest Realtime	Adjusted
Rate limiting	Upstash Redis	Approved
Authentication	Better Auth	Approved
Data access	Raw PostgreSQL client	Approved
Schema migrations	Prisma Migrate	Approved
AI integration	Vercel AI SDK	Approved
Object storage	Tigris	Optional
Observability	New Relic + OpenTelemetry	Approved
Error tracking	PostHog	Approved
Load testing	k6	Approved
CI/CD	GitHub Actions + Vercel	Approved
Container tooling	Docker + GHCR	Optional
Monorepo	Bun + Turborepo	Approved
Production runtime	Node.js	Recommended
2. Target architecture
#chatgpt-mermaid-_r_24c_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_24c_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_24c_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_24c_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-_r_24c_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_24c_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_24c_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_24c_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_24c_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_24c_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_24c_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_24c_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_24c_ p{margin:0;}#chatgpt-mermaid-_r_24c_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_24c_ .label text,#chatgpt-mermaid-_r_24c_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .node rect,#chatgpt-mermaid-_r_24c_ .node circle,#chatgpt-mermaid-_r_24c_ .node ellipse,#chatgpt-mermaid-_r_24c_ .node polygon,#chatgpt-mermaid-_r_24c_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .rough-node .label text,#chatgpt-mermaid-_r_24c_ .node .label text,#chatgpt-mermaid-_r_24c_ .image-shape .label,#chatgpt-mermaid-_r_24c_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_24c_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .rough-node .label,#chatgpt-mermaid-_r_24c_ .node .label,#chatgpt-mermaid-_r_24c_ .image-shape .label,#chatgpt-mermaid-_r_24c_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_24c_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_24c_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_24c_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-_r_24c_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-_r_24c_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-_r_24c_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-_r_24c_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-_r_24c_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-_r_24c_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_24c_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_24c_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_24c_ .icon-shape,#chatgpt-mermaid-_r_24c_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-_r_24c_ .icon-shape p,#chatgpt-mermaid-_r_24c_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-_r_24c_ .icon-shape .label rect,#chatgpt-mermaid-_r_24c_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-_r_24c_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_24c_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_24c_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_24c_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_24c_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_24c_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_24c_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_24c_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_24c_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_24c_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_24c_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_24c_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_24c_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_24c_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_24c_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_24c_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_24c_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_24c_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_24c_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .node rect,#chatgpt-mermaid-_r_24c_ .node circle,#chatgpt-mermaid-_r_24c_ .node ellipse,#chatgpt-mermaid-_r_24c_ .node polygon,#chatgpt-mermaid-_r_24c_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_24c_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_24c_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_24c_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_24c_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_24c_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}BrowserNext.js - VercelExpress API - VercelNeon PostgreSQLBetter AuthUpstash RedisVercel AI SDKInngest CloudExecution Functions - VercelVercel SandboxIsolated PostgreSQLTigris StorageInngest RealtimeNew RelicPostHogTelemetryTelemetryErrorsErrors





There are no continuously running API servers or dedicated worker servers in this design.
3. Express on Vercel


Vercel Functions + Express
Officially supported deployment modelExpress deployment documentation


You can retain your existing:
- Express routes.
- Controllers.
- Services.
- Repositories.
- Middleware.
- Better Auth integration.
- Zod validation.
However, you must refactor the process-oriented architecture.
Current architecture	Serverless architecture
Persistent HTTP server	On-demand function invocations
Persistent worker process	Inngest functions
Startup queue registration	Inngest serve handler
Process-local rate limiting	Upstash rate limiting
In-memory SSE registry	Managed realtime subscriptions
Persistent DB connections	Reusable, bounded connection pools
Background maintenance loop	Inngest scheduled functions
Process-level health metrics	Request and workflow telemetry
Vercel Functions have finite execution durations. Inngest orchestration does not remove those limits for individual execution steps. 

vercel.com+1

4. Inngest — replace pg-boss and your worker process


Durable event-driven execution
Managed orchestration, scheduling, retries and concurrency control.Inngest Vercel integration


Inngest officially supports deploying its functions alongside your existing API on Vercel. 

Inngest Docs

I would define these workflows:
Event	Responsibility
sandbox/init.requested	Provision sandbox
sandbox/execute.requested	Run student SQL
sandbox/reset.requested	Reset workspace
sandbox/grade.requested	Grade submission
sandbox/cleanup.requested	Destroy expired sandboxes
hints/generate.requested	Generate AI hint
maintenance/reconcile.requested	Recover inconsistent job state
Replace your existing worker lifecycle
Vercel SandboxInngestNeonExpress APIBrowserVercel SandboxInngestNeonExpress APIBrowser#chatgpt-mermaid-_r_25h_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_25h_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_25h_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_25h_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-_r_25h_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-_r_25h_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_25h_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_25h_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_25h_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_25h_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_25h_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_25h_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_25h_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_25h_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_25h_ p{margin:0;}#chatgpt-mermaid-_r_25h_ .actor{stroke:rgb(31, 78, 148);fill:rgb(9, 23, 44);stroke-width:1;}#chatgpt-mermaid-_r_25h_ rect.actor.outer-path[data-look="neo"]{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ rect.note[data-look="neo"]{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ text.actor>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-_r_25h_ .actor-line{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_25h_ .innerArc{stroke-width:1.5;stroke-dasharray:none;}#chatgpt-mermaid-_r_25h_ .messageLine0{stroke-width:1.5;stroke-dasharray:none;stroke:rgb(154, 154, 154);}#chatgpt-mermaid-_r_25h_ .messageLine1{stroke-width:1.5;stroke-dasharray:2,2;stroke:rgb(154, 154, 154);}#chatgpt-mermaid-_r_25h_ [id$="-arrowhead"] path{fill:rgb(154, 154, 154);stroke:rgb(154, 154, 154);}#chatgpt-mermaid-_r_25h_ .sequenceNumber{fill:rgb(0, 0, 0);}#chatgpt-mermaid-_r_25h_ [id$="-sequencenumber"]{fill:rgb(154, 154, 154);}#chatgpt-mermaid-_r_25h_ [id$="-crosshead"] path{fill:rgb(154, 154, 154);stroke:rgb(154, 154, 154);}#chatgpt-mermaid-_r_25h_ .messageText{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-_r_25h_ .labelBox{stroke:rgba(255, 255, 255, 0.15);fill:rgb(0, 0, 0);filter:none;}#chatgpt-mermaid-_r_25h_ .labelText,#chatgpt-mermaid-_r_25h_ .labelText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-_r_25h_ .loopText,#chatgpt-mermaid-_r_25h_ .loopText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-_r_25h_ .sectionTitle,#chatgpt-mermaid-_r_25h_ .sectionTitle>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-_r_25h_ .loopLine{stroke-width:2px;stroke-dasharray:2,2;stroke:rgba(255, 255, 255, 0.15);fill:rgba(255, 255, 255, 0.15);}#chatgpt-mermaid-_r_25h_ .note{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);}#chatgpt-mermaid-_r_25h_ .noteText,#chatgpt-mermaid-_r_25h_ .noteText>tspan{fill:rgb(237, 237, 237);stroke:none;font-weight:normal;}#chatgpt-mermaid-_r_25h_ .activation0{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-_r_25h_ .activation1{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-_r_25h_ .activation2{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-_r_25h_ .actorPopupMenu{position:absolute;}#chatgpt-mermaid-_r_25h_ .actorPopupMenuPanel{position:absolute;fill:rgb(9, 23, 44);box-shadow:0px 8px 16px 0px rgba(0,0,0,0.2);filter:drop-shadow(3px 5px 2px rgb(0 0 0 / 0.4));}#chatgpt-mermaid-_r_25h_ .actor-man circle,#chatgpt-mermaid-_r_25h_ line{fill:rgb(9, 23, 44);stroke-width:2px;}#chatgpt-mermaid-_r_25h_ g rect.rect{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));stroke:rgb(31, 78, 148);}#chatgpt-mermaid-_r_25h_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_25h_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_25h_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_25h_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_25h_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_25h_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_25h_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_25h_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_25h_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_25h_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Submit SQLPersist job and outbox eventPublish job event202 AcceptedExecute SQLExecution resultPersist final resultRealtime status update





Important engineering requirements
- Use durable step.run() operations.
- Configure global sandbox concurrency.
- Configure keyed concurrency per attempt.
- Use explicit job IDs and idempotency keys.
- Maintain job state in Neon.
- Reconcile events that failed to publish.
- Never blindly retry mutating SQL.
Inngest supports durable steps and automatic retries, but concurrency limits apply to running steps, not necessarily the complete business workflow. Your sandbox lifecycle still needs durable coordination. 

Retriable Durable Steps - Inngest Docs+2

Since Neon and Inngest are separate systems, I would introduce a transactional outbox to reliably coordinate application job creation and event publication.

Inngest event ID deduplication currently covers a 24-hour window, so retain permanent application-level idempotency where required. 

Prevent Duplicate Runs - Inngest Docs

5. Neon + Vercel Sandbox — important distinction
These two services solve different problems.


Neon

Durable managed PostgreSQL
- Users
- Assignments
- Attempts
- Submissions
- Grades
- Job records




Vercel Sandbox

Isolated execution environment
- Student SQL
- Temporary databases
- PostgreSQL processes
- Resource limits
- Disposable grading



If student SQL is executed against a remote Neon database from inside a Vercel Sandbox, the SQL processing still happens on Neon. Your microVM does not control the remote PostgreSQL server's resource consumption.

You have two valid designs:
Architecture	Isolation approach
A. Neon + native PostgreSQL in Vercel Sandbox	Execute SQL inside isolated microVMs
B. Neon + separate Neon sandbox project	Provision isolated database branches and compute endpoints
Neon supports programmable branching, giving branches independent data state and connection strings. However, its sandbox-related privileges, limits and compute consumption still require careful validation. 

GitHub+1

My preference is Architecture A. Keep the durable application database on Neon and move untrusted PostgreSQL execution into Vercel Sandbox.

If you specifically want Neon for student execution as well, I would evaluate Architecture B instead of unnecessarily combining both services in the same execution path.
6. Replace LISTEN/NOTIFY with Inngest Realtime
Since you have chosen a serverless backend, this is the cleaner architecture.
#chatgpt-mermaid-_r_26o_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_26o_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_26o_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_26o_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-_r_26o_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_26o_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_26o_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_26o_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_26o_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_26o_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_26o_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_26o_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_26o_ p{margin:0;}#chatgpt-mermaid-_r_26o_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_26o_ .label text,#chatgpt-mermaid-_r_26o_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .node rect,#chatgpt-mermaid-_r_26o_ .node circle,#chatgpt-mermaid-_r_26o_ .node ellipse,#chatgpt-mermaid-_r_26o_ .node polygon,#chatgpt-mermaid-_r_26o_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .rough-node .label text,#chatgpt-mermaid-_r_26o_ .node .label text,#chatgpt-mermaid-_r_26o_ .image-shape .label,#chatgpt-mermaid-_r_26o_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_26o_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .rough-node .label,#chatgpt-mermaid-_r_26o_ .node .label,#chatgpt-mermaid-_r_26o_ .image-shape .label,#chatgpt-mermaid-_r_26o_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_26o_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_26o_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_26o_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-_r_26o_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-_r_26o_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-_r_26o_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-_r_26o_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-_r_26o_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-_r_26o_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_26o_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-_r_26o_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_26o_ .icon-shape,#chatgpt-mermaid-_r_26o_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-_r_26o_ .icon-shape p,#chatgpt-mermaid-_r_26o_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-_r_26o_ .icon-shape .label rect,#chatgpt-mermaid-_r_26o_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-_r_26o_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_26o_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_26o_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_26o_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_26o_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_26o_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_26o_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_26o_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_26o_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_26o_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_26o_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_26o_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_26o_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_26o_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_26o_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_26o_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_26o_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_26o_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_26o_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .node rect,#chatgpt-mermaid-_r_26o_ .node circle,#chatgpt-mermaid-_r_26o_ .node ellipse,#chatgpt-mermaid-_r_26o_ .node polygon,#chatgpt-mermaid-_r_26o_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_26o_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_26o_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_26o_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_26o_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-_r_26o_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Inngest FunctionNeon job stateInngest RealtimeBrowserExpressStatus fallback





Inngest now offers Realtime with server-issued, scoped subscription tokens for authorized browser clients. 

Realtime - Inngest Docs+1

SSE + LISTEN/NOTIFY	Inngest Realtime
Long-lived backend connections	Managed subscriptions
Requires a persistent PostgreSQL listener	No custom database listener
Function timeout considerations	Managed realtime transport
Manual event distribution	Native workflow updates
Keep GET /sandbox/jobs/:jobId as your durable fallback.

If you want to retain SSE, you can implement bounded, reconnectable SSE streams on Vercel. However, Neon transaction-mode pooling is not appropriate for persistent LISTEN subscriptions, and Vercel functions cannot act as permanent listeners. 

GitHub+1

Inngest Realtime documentation
7. Prisma migrations + raw PostgreSQL
This combination is completely reasonable.

I would recommend:
Responsibility	Technology
Schema definition	Prisma schema
Application migrations	Prisma Migrate
Domain queries	pg or Postgres.js (postgres)
Authentication	Existing Better Auth Prisma adapter
Sandbox execution	Direct PostgreSQL connections
Runtime pooling	Neon pooled URL
Migration connection	Neon direct URL
Since your existing implementation uses node-pg-migrate, you must baseline the existing database before adopting Prisma Migrate.

Do not simply delete your previous migrations and run Prisma against production. Prisma officially supports baselining existing databases and custom SQL migrations for database-specific features. 

Prisma Documentation+1

Prisma baselining documentation
8. Observability stack


New Relic
- APM
- Distributed tracing
- Infrastructure telemetry
- Performance monitoring
- Operational alerts




PostHog
- Error tracking
- Product analytics
- Session replay
- Feature flags
- User funnels



New Relic has an official Vercel integration for logs and serverless traces. PostHog also officially supports error tracking. 

docs.newrelic.com+1

I would use OpenTelemetry for instrumentation and New Relic as the observability backend.

Make sure PostHog session recordings and telemetry do not inadvertently capture student SQL, credentials or hidden grading data.
9. Recommended monorepo structure
sqlflow/
├── apps/
│   ├── web/                   # Next.js product
│   ├── landing/               # Next.js marketing
│   ├── api/                   # Express on Vercel
│   └── workflows/             # Inngest functions
│
├── packages/
│   ├── database/              # PostgreSQL + Prisma
│   ├── auth/                  # Better Auth
│   ├── sandbox/               # Sandbox SDK and lifecycle
│   ├── grading/               # Evaluation engine
│   ├── events/                # Typed Inngest events
│   ├── ai/                    # Vercel AI SDK
│   ├── storage/               # Tigris S3 client
│   ├── observability/         # OpenTelemetry + New Relic
│   ├── validation/            # Zod
│   ├── types/                 # Shared contracts
│   └── ui/                    # Shared UI
│
├── loadtest/                  # k6
├── .github/workflows/
├── docker-compose.yaml
├── turbo.json
└── bun.lock


I would create four separate Vercel projects from this monorepo to manage deployments and execution configuration independently. Vercel officially supports deploying multiple monorepo projects from one repository. 

vercel.com

Keep Docker for local integration tests and reproducible runner tooling. GitHub Container Registry is optional because standard Express and Next.js deployments on Vercel do not require you to publish container images.
10. Official documentation
Technology	Documentation
Vercel Express	Backend deployment
Vercel Sandbox	Sandbox documentation
Inngest	Durable execution
Inngest Realtime	Realtime subscriptions
Neon	PostgreSQL documentation
Prisma	Prisma Migrate
Upstash	Distributed rate limiting
Better Auth	Authentication documentation
Vercel AI SDK	AI SDK documentation
Tigris	Object storage documentation
New Relic	Vercel integration
PostHog	Error tracking
k6	Load testing
My verdict: this is a very good modern architecture for SqlFlow — serverless, event-driven, durable, independently scalable and substantially simpler to operate than your GCP infrastructure.

The two changes I made to your chosen stack are using native PostgreSQL inside Vercel Sandbox for workload isolation and Inngest Realtime instead of persistent PostgreSQL listeners.

Before committing to the migration, I would specifically benchmark PostgreSQL provisioning and execution inside Vercel Sandbox. That is the most important unverified compatibility and performance assumption in this proposed architecture.