# Certified Sample Workbook Answer Key (`fl-best-linear-pilot-v1`)

- **Product kind:** `workbook`
- **Framework:** `us-fl.best-math-2025`
- **Planned items:** 5 (all present, replayed in WASM)
- **Reader judgment scope:** `nonmathematical_content_only` (nonmathematical content only)
- **Publication ready:** `false`
- **Pending blocks:** `theorem_replay:pending_owner_approval`, `wrapper_theorem:missing`, `claim_theorem_missing:step_chains.linear.v1.substitution_check`, `comparator_evidence:stale_wasm_sha256`, `comparator_evidence:stale_step_cert_sha256`, `native_replay:missing_or_stale`
- **Hashes:** slice `71cc97019c71`, catalogue `c080720aaf36`, wasm `23d391ec6f7e`, step_cert `0de4625ce1ea`

> **Status note:** Every item below is `certificate-checked` via independent WASM deserialization replay. No Lean theorem proof is claimed for the `step_cert` wrapper while statement review, individual claim approvals, comparator evidence, and owner-approved Lean replay remain pending.

## shift-scale — `MA.7.AR.2.2` (`direct`)

- **Source fixture:** `tests/fixtures/k8/MA.7.AR.2.2.toml`
- **Prompt:** Solve \(3x+2 = 5\).
- **Work instruction:** Show each operation on both sides, then put your answer back in to check it.
- **Status:** `certificate-checked`
- **Frozen statement:** `3x+2=5`
- **Resolved statement:** `3x+2=5`
- **Assumptions:** x is a real number
- **Answer box:** `1` (derived: `x = 1`, outcome: `isolated`, sign reversals: 0, completeness claim: `step_chains.linear.v1.chain_completeness`)
- **Substitution check:** `substitute x = 1 into 3x+2 = 5: 5 = 5` (claim: `step_chains.linear.v1.substitution_check`)
- **Certificate:** `step_chains.linear.v1` v1 (`check_step_chain`)

| Step | Prev | Rule | Displayed operation | Result | Claim ID |
| --- | --- | --- | --- | --- | --- |
| `s1` | — | `subtract` | subtract 2 from both sides | `3x = 3` | `step_chains.linear.v1.subtract` |
| `s2` | `s1` | `divide` | divide both sides by 3 | `x = 1` | `step_chains.linear.v1.divide` |

## negative-scale — `MA.7.AR.2.1` (`direct`)

- **Source fixture:** `tests/fixtures/k8/MA.7.AR.2.1.toml`
- **Prompt:** Solve \(\frac{5}{6} \le -\frac{2}{3}x\). Write the solution as an inequality for \(x\).
- **Work instruction:** Show what you do to both sides, and say what happens to the sign.
- **Status:** `certificate-checked`
- **Frozen statement:** `5/6<=-2/3x`
- **Resolved statement:** `5/6<=-2/3x`
- **Assumptions:** x is a real number
- **Answer box:** `x <= -5/4` (derived: `x ≤ -5/4`, outcome: `isolated`, sign reversals: 2, completeness claim: `step_chains.linear.v1.chain_completeness`)
- **Certificate:** `step_chains.linear.v1` v1 (`check_step_chain`)

| Step | Prev | Rule | Displayed operation | Result | Claim ID |
| --- | --- | --- | --- | --- | --- |
| `s1` | — | `swap` | swap sides (<= -> >=) | `-2/3x >= 5/6` | `step_chains.linear.v1.swap` |
| `s2` | `s1` | `divide` | divide both sides by -2/3 (>= -> <=) | `x <= -5/4` | `step_chains.linear.v1.divide` |

## rational — `MA.8.AR.2.1` (`backwards`)

- **Source fixture:** `tests/fixtures/k8/MA.8.AR.2.1.toml`
- **Prompt:** Solve \(\frac{1}{2}x+3 = 2x-\frac{3}{2}\).
- **Work instruction:** Collect the \(x\) terms on one side, and keep the fractions exact.
- **Status:** `certificate-checked`
- **Frozen statement:** `1/2x+3=2x-3/2`
- **Resolved statement:** `1/2x+3=2x-3/2`
- **Assumptions:** x is a real number
- **Answer box:** `3` (derived: `x = 3`, outcome: `isolated`, sign reversals: 0, completeness claim: `step_chains.linear.v1.chain_completeness`)
- **Certificate:** `step_chains.linear.v1` v1 (`check_step_chain`)

| Step | Prev | Rule | Displayed operation | Result | Claim ID |
| --- | --- | --- | --- | --- | --- |
| `s1` | — | `simplify` | simplify both sides | `(1/2)*x + 3 = 2x - 3/2` | `step_chains.linear.v1.simplify` |
| `s2` | `s1` | `subtract_term` | subtract 2x from both sides | `(-3/2)*x + 3 = -3/2` | `step_chains.linear.v1.subtract_term` |
| `s3` | `s2` | `subtract` | subtract 3 from both sides | `(-3/2)*x = -9/2` | `step_chains.linear.v1.subtract` |
| `s4` | `s3` | `divide` | divide both sides by -3/2 | `x = 3` | `step_chains.linear.v1.divide` |

## every — `MA.8.AR.2.1` (`always`)

- **Source fixture:** `tests/fixtures/k8/MA.8.AR.2.1.toml`
- **Prompt:** Is \(2(x+1) = 2x+2\) true for one number, for no number or for all numbers? Write one, none or all.
- **Work instruction:** Expand the left side, compare the two sides, and explain how you know.
- **Status:** `certificate-checked`
- **Frozen statement:** `2(x+1)=2x+2`
- **Resolved statement:** `2(x+1)=2x+2`
- **Assumptions:** x is a real number
- **Answer box:** `all` (derived: `(-∞, ∞)`, outcome: `all`, sign reversals: 0, completeness claim: `step_chains.linear.v1.chain_completeness`)
- **Certificate:** `step_chains.linear.v1` v1 (`check_step_chain`)

| Step | Prev | Rule | Displayed operation | Result | Claim ID |
| --- | --- | --- | --- | --- | --- |
| `s1` | — | `simplify` | simplify both sides | `2x + 2 = 2x + 2` | `step_chains.linear.v1.simplify` |
| `s2` | `s1` | `subtract_term` | subtract 2x from both sides | `2 = 2` | `step_chains.linear.v1.subtract_term` |

## none — `MA.8.AR.2.1` (`cases`)

- **Source fixture:** `tests/fixtures/k8/MA.8.AR.2.1.toml`
- **Prompt:** An equation can be true for one number, for no number or for all numbers. Which is it for \(2(x+1) = 2x+3\)? Write one, none or all.
- **Work instruction:** Expand the left side, then take the \(x\) terms away from both sides.
- **Status:** `certificate-checked`
- **Frozen statement:** `2(x+1)=2x+3`
- **Resolved statement:** `2(x+1)=2x+3`
- **Assumptions:** x is a real number
- **Answer box:** `none` (derived: `∅`, outcome: `empty`, sign reversals: 0, completeness claim: `step_chains.linear.v1.chain_completeness`)
- **Certificate:** `step_chains.linear.v1` v1 (`check_step_chain`)

| Step | Prev | Rule | Displayed operation | Result | Claim ID |
| --- | --- | --- | --- | --- | --- |
| `s1` | — | `simplify` | simplify both sides | `2x + 2 = 2x + 3` | `step_chains.linear.v1.simplify` |
| `s2` | `s1` | `subtract_term` | subtract 2x from both sides | `2 = 3` | `step_chains.linear.v1.subtract_term` |
