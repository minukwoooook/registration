# Optional test-quality review prompt (for HIGH-risk patches)

Inputs: original acceptance criteria and negative cases, actual production diff, actual test diff, and test logs.

Do not modify any files. Produce a short independent review of:

1. Requirement or failure-case not covered by an assertion.
2. Weak assertions or overly mocked behavior that could let a serious defect pass.
3. Compatibility, authorization, race, data integrity, or rollback risks **where applicable**.
4. Concrete additional test cases, ordered by likelihood/impact.
5. What the presented results do and do not prove.

Never infer that a test passed without execution evidence. Avoid recommending new tests for pure style/doc changes. Do not invent requirements. Separate confirmed omissions from speculative ones.
