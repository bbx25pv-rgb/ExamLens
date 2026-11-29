# ExamLens Security Specification

## 1. Data Invariants
1. **Answer Key Isolation**: Students cannot read `/tests/{testId}/answerKeys/key` until they have written a valid `/submissions/{uid}_{testId}` receipt for that test.
2. **Test Authorship & Publication**: Only verified Admins (designated bootstrapped admin or records in `/admins/{uid}`) may create, update, publish, or delete `/tests/{testId}` and `/tests/{testId}/answerKeys/{keyId}`.
3. **Draft Secrecy**: Non-admin users cannot read or list `/tests/{testId}` documents whose `status` is `'draft'`.
4. **Immutable Submissions & Attempts**: Once a student submits a test receipt (`/submissions/{uid}_{testId}`) or graded attempt (`/attempts/{attemptId}`), it cannot be updated or deleted by students.
5. **PII Isolation**: `/users/{uid}` documents (containing email) and `/attempts/{attemptId}` documents (containing `studentEmail`) are strictly readable only by the owning user (`uid == request.auth.uid`) or an Admin.
6. **Temporal & Identity Integrity**: All `createdAt`, `updatedAt`, and `submittedAt` fields must equal `request.time`; `userId` and `createdBy` must equal `request.auth.uid` on creation and remain immutable on update.
7. **Strict Schema & Size Bounds**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, regex-validated IDs (`^[a-zA-Z0-9_-]+$`), and explicit `.size()` bounds on every string and array.
8. **Parent Test Score & Count Integrity**: Every student attempt must match its parent published test's `questionCount`, `totalMarks`, `durationMinutes`, `title`, and `subject`, with `score` bounded strictly within `[-(questionCount * negativeMarks), totalMarks]` and `correctCount + wrongCount + skippedCount == responses.size() == questionCount`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Test Creation**: Unauthenticated client attempts `create` on `/tests/test_1`. -> `PERMISSION_DENIED`
2. **Student Privilege Escalation via User Profile**: Verified student creates `/users/{uid}` with extra field `role: "admin"` or `isAdmin: true`. -> `PERMISSION_DENIED`
3. **Student Self-Promotion in `/admins`**: Student attempts to write `/admins/{uid}`. -> `PERMISSION_DENIED`
4. **Pre-Submission Answer Key Snooping**: Verified student attempts `get` on `/tests/test_1/answerKeys/key` without an existing `/submissions/{uid}_test_1` doc. -> `PERMISSION_DENIED`
5. **Draft Test Scraping**: Student queries `/tests` without `where('status', '==', 'published')` or requests a `draft` test directly. -> `PERMISSION_DENIED`
6. **Spoofed Submission Receipt**: Student attempts to create `/submissions/otherUid_test_1` with `userId: otherUid`. -> `PERMISSION_DENIED`
7. **Orphaned Attempt Injection**: Student creates `/attempts/att_1` referencing a non-existent `testId` or without a `/submissions/{uid}_{testId}` receipt. -> `PERMISSION_DENIED`
8. **Score Inflation & Tampering**: Student attempts to `create` `/attempts/att_1` with `score > test.totalMarks` or mismatched `totalQuestions`, or `update` `/attempts/att_1` post-submit. -> `PERMISSION_DENIED`
9. **ID Poisoning Attack**: Attacker attempts `create` with a 500-character or slash-containing document ID. -> `PERMISSION_DENIED`
10. **Shadow Field Injection on Test**: Admin attempts `update` on `/tests/test_1` injecting an undeclared field `shadowFlag: true`. -> `PERMISSION_DENIED`
11. **Timestamp Forgery**: Client attempts `create` on `/attempts/att_1` with a backdated `createdAt` instead of `serverTimestamp()`. -> `PERMISSION_DENIED`
12. **Cross-Student PII Read**: Student A attempts `get` or `list` on `/attempts` belonging to Student B. -> `PERMISSION_DENIED`
