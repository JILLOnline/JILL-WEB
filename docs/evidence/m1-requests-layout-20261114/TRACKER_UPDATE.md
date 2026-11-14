### M1 SOURCE update — November 14, 2026

Local commit `36803270093463b2540867311bda15c9066f4a51` fixes the Requests editor-open action overlap with one property change in canonical `inbox.css`. PR #209 button CSS and existing interactions/gates are unchanged. This commit is local, not pushed or deployed.

The actual-component geometry regression fails before (four 48.2px overlaps) and passes after (zero). Each synthetic run covers 23 cases and 38 screenshots at 390/768/1440 plus phone/tablet touch. No horizontal overflow or clipped action labels; portals, keyboard/touch disclosure, focus and disabled states pass. All five collapsed screenshot pairs are byte-identical.

Requests/Home/navigation/security/repository checks and HQ typecheck/build passed: 22/24 commands. The two existing 0003 guards remain failed and unchanged. Missing Contact source module untouched.

**M0 IN PROGRESS; M1 SOURCE only; WORK HOLD.** No acceptance checklist completed. Authenticated installed-version/native Shopify acceptance remains outstanding. Next minimal M1 proposal: the existing 32px-wide end-chevron touch target, preserving action spacing. No merge, release, migration, feature activation, customer/financial/Rewards operation or LIVE/KEEP action.
