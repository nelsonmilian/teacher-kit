# Future exploration — teaching ML, AI and transformers

**Deferred.** This idea adds no requirements to the current consolidation,
typed math work, or release checks. Revisit it when curriculum planning resumes.

## What should students be able to do?

Choose a learning goal before estimating the work. Each goal assumes a
different starting point.

| Possible goal | Example student task |
| --- | --- |
| Understand prediction | Use a small dataset to make a prediction and explain a mistake. |
| Understand how a model learns | Calculate a prediction, its error, and one weight update. Check whether the error fell. |
| Understand a transformer | Trace how two tokens receive attention weights and contribute to an output. |
| Build a small language model | Train on a tiny dataset and compare predictions on unseen examples. |

## What we observed in December 2026

The sample packs reviewed contained no dedicated ML sequence. The Rust DSL
could multiply rectangular matrices, differentiate a squared error, and
compute a two-token weighted average from unscaled attention scores.
These were individual calculations. Grading student work, verifying intermediate
steps, and rendering a lesson were untested for these examples.

One useful boundary case involved a query of (1, 1), keys of (1, 1) and
(1, 0), and values of 8 and 4. The unscaled calculation returned 6.9242.
Dividing each score by √2 before exponentiation should give about 6.6790.
The engine rejected the irrational exponent. Rounding the scores to six
decimal places first hit a calculation limit. Recheck this against the
engine available when the idea is revisited.

## Where to start if we revisit this

Pick one audience and one lesson. Inventory existing lessons separately
from engine operations. Try a correct solution and a plausible wrong
intermediate step with the right final answer. Record what students can
see, what the checker catches, and what still needs teacher judgment.
Use that evidence to estimate curriculum and engineering work separately.
