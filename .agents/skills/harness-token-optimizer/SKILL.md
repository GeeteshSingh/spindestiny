---
name: harness-token-optimizer
description: Optimizes agent context tokens and executes recursive Propose-Probe-Compose loops for complex implementations without context bloat.
---

# Harness² Token Optimizer

Apply Google Research Harness² principles to minimize token consumption and maximize code output accuracy.

## 1. Context Pruning Protocol

- Never dump entire multi-thousand line files into context when a targeted symbol or slice suffices.
- Use `read_file` with `StartLine` and `EndLine` to read only relevant functions.
- Run targeted tests (`npm run test:run -- <specific_test>`) instead of full end-to-end test suites.

## 2. Propose–Probe–Compose Cycle

1. **Propose:** Formulate a lean hypothesis or code change (< 100 lines).
2. **Probe:** Execute the isolated check in standard sandbox mode first.
3. **Compose:** Synthesize learnings, update the codebase, and purge temporary scratch buffers.
