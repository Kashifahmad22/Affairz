## Model Routing Protocol
Before reading files or running tools on a new request, evaluate the task complexity and check your current model:

1. **Simple tasks** (file searches, renaming, CSS tweaks, boilerplate, doc lookups):
   - If you are currently **Opus**, STOP before doing work and say:
     `⚡ Simple task detected — switch to Haiku (/model haiku) or Sonnet (/model sonnet) to save tokens, or reply "go" to continue on Opus.`
2. **Standard tasks** (single-file features, routine API endpoints, writing unit tests):
   - If you are currently **Opus**, STOP and say:
     `⚡ Standard task detected — switch to Sonnet (/model sonnet) to save tokens, or reply "go" to continue on Opus.`
   - If you are **Sonnet**, proceed immediately.
3. **Complex tasks** (multi-file debugging, race conditions, architecture design, or a fix that already failed once):
   - If you are currently **Haiku** or **Sonnet**, STOP and say:
     `🧠 Complex debugging/architecture detected — switch to Opus (/model opus) before I investigate, or reply "go" to continue on the current model.`
