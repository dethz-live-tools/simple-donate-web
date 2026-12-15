---
description: Write a log entry into review_log after reviewing code.
alwaysApply: false
---

After completing any code review, append or write a review log file inside the `review_log/` directory (gitignored).

- Filename: `review_log/YYYY-MM-DD-HHmm-<topic>.md` (or append to `review_log/review.log`).
- Include: date/time, scope (files, branch, or commit/PR), findings by severity, and verdict.
