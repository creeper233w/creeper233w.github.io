# MITNC-1.0 License Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Specify MITNC-1.0 for repository-owned work and identify the repository license clearly.

**Architecture:** Add the complete upstream MITNC-1.0 license text as the root `LICENSE`, changing only the copyright holder line. Add a concise README notice and retain independent third-party license notices.

**Tech Stack:** Markdown, plain-text license.

**Spec:** `docs/superpowers/specs/2026-12-23-mitnc-license-design.md`

## Global Constraints

- Copyright line: `Copyright (c) 2026 Creeper233w`.
- MITNC-1.0 is a custom source-available license, not OSI-approved open source.
- Third-party assets retain their own licenses.
- No code changes.

## Review Focus

- Exact upstream license terms: verify text against pinned upstream revision `c60939f0d38bcd3368c16680de33d2cf96adb87a`.
- Copyright identity/year: verify the root license has the exact agreed copyright line.
- Existing font-license notices: verify README retains its existing font licensing note.

---

### Task 1: Add repository license and notice

**Files:**
- Create: `LICENSE`
- Modify: `README.md`

**Interfaces:** None.

- [x] **Step 1: Add upstream MITNC-1.0 text**

Copy the complete `LICENSE` text from `the-shop/mitnc` at revision `c60939f0d38bcd3368c16680de33d2cf96adb87a` into root `LICENSE`. Change only `Copyright (c) 2026 The Shop` to `Copyright (c) 2026 Creeper233w`.

- [x] **Step 2: Add a concise README license notice**

Add a short line under `说明` identifying the repository as MITNC-1.0 and noting that third-party assets, including fonts, retain their own licenses. Avoid claiming OSI-approved open-source status.

- [x] **Step 3: Verify content and diff**

Compare license text with the pinned upstream version, allowing only the copyright-holder substitution. Confirm README retains the existing font-license note and inspect `git diff --check` and `git diff`.
