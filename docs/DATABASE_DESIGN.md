# Database design

The schema is relational and UUID-based. `Examination` owns `PYQPaper`, which owns `PYQQuestion` and `QuestionOption`. `CurrentAffairSubject`/`CurrentAffairTopic` model content classification. `NewsPYQMapping` is the many-to-many bridge and also records the examination context and an optional relevance note.

Original Hindi and English fields are separate so translations never overwrite source text. `sourceDocument`, source URL, verification status, and timestamps support traceability and review. User bookmarks and attempts are scoped to users. The seed creates only the UPPCS examination record; no historical question data is invented.
