# ADIRU modes (No.10-1)

Selected state: OFF, ALIGN, NAV, ATT. Actual software state: OFF / POWER_CHECK / ALIGNING / ALIGN_COMPLETE / WAITING_FOR_POSITION / POSITION_RECHECK / MOTION_INTERRUPTED / NAV / ATT_DELAY / ATT_ALIGN / ATT / SHUTDOWN / FAILED.

- OFF → ALIGN or NAV: powered check (5 s ON DC), then full alignment; only NAV selector with accepted, validated position and completed alignment provides navigation.
- ALIGN complete: does not auto-switch to NAV. NAV→ALIGN stationary fast re-alignment resets anchor and requires entry; 30 s is an explicit training assumption, not OEM duration. Moving requires full alignment/restart.
- NAV→ATT uses pull. Delay 2 s, then ALIGN 30 s. ATT provides valid attitude only; heading requires separately entered magnetic heading; position/track are NCD. ATT→NAV/ALIGN mechanically allowed; training reinitializes full alignment.
- ALIGN→OFF requires pull; OFF from NAV/ALIGN stores last position and uses a modeled 30 s shutdown with ALIGN indication. Actual ATT OFF extinguishing and precise shutdown/F01-42 sequence unverified.
- A whole ADIRU fault or IR failure enters FAILED; ADR can remain valid for an IR-only failure. Restoring a failed IR starts alignment.
- AC restoration without complete power loss retains state. Complete loss clears valid outputs; preserved last position/fault memory survive.

F01-42 and AOM full figure comparison are required before claiming DOCUMENTED exact mode/annunciation sequence.
