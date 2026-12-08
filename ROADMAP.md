# Roadmap

1. Develop Battery & Charging System Diagnostics on a feature branch. Probe adapter supply voltage (AT RV) and control-module voltage (PID 42) independently. Preserve the source, unit, timestamp and unsupported state. Add trend, dial, bar, sampled minimum/maximum/average and export. Keep synthetic fixtures separate from vehicle history.
2. Record ignition-on and running observations, configurable voltage alerts, guided load changes and before/after sessions. Label resting-state assumptions and sampled recovery. Establish measurement cadence before interpreting cranking minima. A resting terminal reading after vehicle sleep may require an external meter; fast cranking capture can require a logger.
3. Evaluate manufacturer-specific battery current, temperature, state-of-charge and charging targets only after verifying vehicle coverage, licensed definitions and hardware access. Document smart-charging limitations. Voltage alone cannot establish alternator capacity or battery health.
4. Link freeze-frame evidence to code-specific checks and charging-related codes. Validate repair references and bilingual explanations before adding AI prioritization.

EV priority: offline battery condition and cell balance first. Live EV auxiliary voltage, traction-pack charging curves and charging-session reports are deferred. Acquire a documented vehicle-specific profile and test evidence before advertising live BMS compatibility.
