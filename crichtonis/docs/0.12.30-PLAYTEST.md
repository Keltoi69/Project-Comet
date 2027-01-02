# Crichtonis 0.12.30-dev.1 — development playtest
Target: Foundry VTT 14.371. Previous release: 0.12.29-dev.1. Prior history retained.

## New functionality
- Narrative NPCs require explicit numerical review of five base attributes, movement speed, eligible location maximum HP, and confirmed skills. A source or WasteMaster-authored profile reference, anatomy, actions and equipment review are recorded on the actual world or synthetic Actor. Unsupported locations cannot receive automatic damage; a change to reviewed base values invalidates approval. Current injuries alone do not invalidate it. Older checkbox-only approvals require reconfirmation.
- The 21 source-only NPCs (4 Lights in the Deep, 17 Pit of Perdition) remain unapproved until their actual numerical profiles are established. No unsupported numerical values are promoted into canon.
- Map readiness is retained per scene level. Shared scene grid/dimension changes invalidate mismatching receipts, while interrupted writes block placement until reviewed. Group release checks actual initiative completion. Existing provisional maps remain provisional.
- Pending-defense transactions record durable phases before and after defense, damage, conditions and result chat. The active WasteMaster can inspect an interrupted receipt and close it with reconciliation notes, not replay damage. Manually inspect actual target HP, cover and gear; do not assume a checkpoint proves the last write failed. Notes are visible to original card recipients.
- Supplemental actor imports are active-WasteMaster-only and serialized per source; existing imports are reused.
- The installed Tracking Time in the New World journal now incorporates the previously verified Core v3 calendar text and tally table, preserving its stable identity. The generator retains this text.
- Private Lights in the Deep (25 scenes) and Pit of Perdition (14 scenes) each have a preparation index linking maps, actor references and numerical-profile review tasks. The 39 draft maps are retained; no new canon geometry or portraits were invented.
- New release guide, Quench plan and regression cases. Earlier theme selection, board coin visuals, defeated-token, creation and equipment checks retained.

## Validation
42 Comet batches / 332 cases registered; 87 pure tests passed, 0 failures. 245 native/read cases NOT RUN. All module JavaScript syntax checked. All 57 base and supplement packs rebuilt and verified against exact source values (3,626 primary records). Core reference and compendium target checks passed. This is not a completed Foundry live acceptance.

## Live acceptance checklist
1. Back up your Foundry installation and worlds. Stop Foundry, replace the system directory, restart, and confirm 0.12.30-dev.1. Match any enabled private supplement versions.
2. Use a disposable world, never a campaign: Quench remains ungated. Run development30-only first, then base-only with all supplements disabled, then full with all enabled. Use the required fresh combat/journal state and inactive player test users.
3. Import a narrative NPC, attempt combat before review, then establish and review its real source-backed profile. Verify injury does not revoke approval, a base stat change does, and unsupported hit locations fail safely.
4. Approve separate map levels; change shared grid size and verify outdated receipts are invalid. On a disposable fixture only, test interruption and reconfirmation.
5. Resolve a defense normally. Test an interrupted receipt only in a fixture and reconcile manually; verify damage cannot be replayed.
6. Open both adventure preparation indexes, calendar reference, WM guide, theme and board coin cases.
7. Confirm the full live test results before production use.

## Still open
Actual missing source NPC numerical values and nonstandard anatomy, final canonical map geometry and art, scene-by-scene adventure acceptance, native UI/permissions testing and live transaction interruption checks. This cycle uses the last verified v3 text snapshot, not a fresh full Google Docs editorial/art review. No changes to approved coin-flip rules.
