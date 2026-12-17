-- UPPCS Prelims GS Paper 2 has 100 questions for 200 marks: 2 marks for a right answer and a penalty of one-third
-- of that (0.67) for a wrong one. The earlier migration gave every UPPCS Prelims paper the GS Paper 1 scheme
-- (1.33 / 0.44), which is only right for GS Paper 1 (150 questions for 200 marks).
WITH gs2 AS (
  SELECT p."id" FROM "PYQPaper" p
  JOIN "Examination" e ON e."id" = p."examinationId"
  WHERE e."code" = 'UPPCS' AND p."stage" = 'PRELIMS'
    AND lower(regexp_replace(coalesce(p."paperCode", ''), '[\s_-]+', '', 'g')) IN ('gsii', 'gs2', 'paper2', 'csat')
), fixed AS (
  UPDATE "PYQPaper" p SET
    "marksPerQuestion" = 2,
    "negativeMarks" = 2.0 / 3,
    "markingNote" = 'UPPCS Prelims GS Paper 2: 200 marks for 100 questions (2 each), one-third of the marks for a wrong answer (0.67).'
  FROM gs2 WHERE p."id" = gs2."id"
  RETURNING p."id"
)
UPDATE "QuestionAttempt" a SET "points" = CASE
    WHEN a."isCorrect" = true THEN 2
    WHEN a."isCorrect" = false THEN -2.0 / 3
    ELSE 0 END
FROM "PYQQuestion" q
WHERE a."pyqQuestionId" = q."id" AND a."mode" = 'PYQ' AND q."paperId" IN (SELECT "id" FROM fixed);

UPDATE "PYQPaper" p SET "markingNote" = 'UPPCS Prelims GS Paper 1: 200 marks for 150 questions (1.33 each), one-third of the marks for a wrong answer (0.44), as printed on the 2025 question booklet.'
FROM "Examination" e
WHERE e."id" = p."examinationId" AND e."code" = 'UPPCS' AND p."stage" = 'PRELIMS'
  AND lower(regexp_replace(coalesce(p."paperCode", ''), '[\s_-]+', '', 'g')) IN ('gsi', 'gs1', 'paper1');
