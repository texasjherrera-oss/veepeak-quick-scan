# Development roadmap

Priorities agreed December 8, 2026. The first validation platform is the 2022 Ford Explorer ST-Line RWD with Veepeak OBDCheck BLE and Bluefy on iPhone.

| Order | Workstream | First deliverable or completion criterion |
| --- | --- | --- |
| 1 | Finish 12 V battery and charging diagnostics | Validate both voltage sources through baseline, engine start, electrical load and recovery. Compare sessions and check exported values against timestamped readings. |
| 2 | All-systems scanning | Start with a read-only Explorer module inventory and DTC scan. Record which controllers responded, which were inaccessible and which returned no codes. Document adapter and network coverage per module. |
| 3 | Finish emissions readiness, sensor tests and sensor development | Validate readiness and live onboard monitor results (Mode $06), including units and limits where defined. Discover supported sensor signals and verify decoding, graphing and export. |
| 4 | Guided diagnosis, AI, repair steps and links | Connect codes and freeze-frame evidence to ranked checks, bilingual explanations and verified repair references or videos. Identify generated guidance and its sources. |
| 5 | Vehicle identification and model-specific specifications | Add vehicle-reported VIN where supported, then match year, engine and configuration to traceable specifications with appropriate usage rights. |
| 6 | Code clearing | Start with supported emissions codes. Save a pre-clear report, explain readiness consequences, require explicit confirmation and re-read the vehicle afterward. |

## First milestone — 12 V validation

Use the existing test build. Preserve the command, source, units, status and timestamp for control-module voltage (0142) and adapter supply voltage (ATRV). Test both against RPM during a parked load-and-recovery session and verify alerts, summary statistics, graphs and report export. Check a Bluetooth interruption for missing samples and stale values. Record sampling intervals around engine start and identify the lowest observed sample. A fast external logger may be needed to capture the actual cranking minimum.

Document smart-charging behavior and external-meter comparisons. Report battery current, temperature, state of charge or charging targets only where verified vehicle-specific definitions and hardware access support them. A resting terminal measurement requires appropriate rest conditions. Voltage alone cannot establish battery health or alternator output current.

## Later priorities

7. Broaden vehicle coverage using a documented matrix of vehicles, adapters and validated functions.
8. Evaluate CAN FD, authorized secure-gateway access and scanner administration against specific hardware and manufacturer requirements.

Further EV development is deferred. Build 18 includes an offline cell-balance review on the test site. Future live EV support requires a documented vehicle profile and vehicle evidence.
