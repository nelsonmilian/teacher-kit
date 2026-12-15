# F · Prepare one standard for review

Use only after the project lead selects a standard. The lead supplies a single parent code, its rows from the current matrix, and the official pages including clarifications. Work on that parent only. This is a source inventory. Leave implementation, proof decisions and coverage labels to the reviewer.

1. Match each benchmark code to the official document. Keep its version and both printed and PDF page numbers when shown. Check the scope notes and clarifications. Project summaries omit some restrictions. If a page is missing, mark it `source missing`.
2. Return one TSV row per distinct requested learner action. Paraphrase briefly. Preserve conditions, alternatives such as “or”, and required representations. Mark ambiguous wording `review` and keep the locator. Never invent a requirement from an example.
3. List existing evidence for that action by source path and case ID if supplied. A passing example for a neighboring task is insufficient. Use `unknown` when evidence was not supplied. Distinguish computing a result from writing a model, demonstrating a method and interpreting the result.
4. Output just the TSV, a count of benchmarks and actions, and at most three unresolved questions. Do not change the repository or promote any status.

```text
standard	benchmark	source_version	print_page	pdf_page	locator	action	conditions	representation	alternatives	example_id	review_note
```

Stop if the supplied parent code, source version and benchmark list conflict. Return the conflicting fields. The reviewer will approve the family definitions before any new fixtures are assigned.
