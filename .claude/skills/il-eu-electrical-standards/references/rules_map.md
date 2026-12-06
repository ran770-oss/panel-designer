# מיפוי כללים → מקור

| כלל במנוע | מזהה מקור | סעיף | נתונים |
|---|---|---|---|
| cable.ib_in_iz | IL-REG-LOAD-2014 | 6(א) | data/il_conductor_iz.json → tables, correction |
| cable.i2_145 | IL-REG-LOAD-2014 | 6(א) | rules.I2_factor |
| cable.max_breaker_1_5_2_5 | IL-REG-LOAD-2014 | 6(ו) | rules.max_breaker_by_size_70C |
| cable.lighting_branch | IL-REG-LOAD-2014 | 11(ה) | rules.lighting_branch |
| cable.min_section_final | IL-REG-FINAL-1984 | 9 | rules.min_final_circuit_mm2 |
| cable.short_circuit_withstand | IL-REG-LOAD-2014 | 10 | rules.short_circuit_k |
| protect.no_fuse_in_pe_n | IL-REG-LOAD-2014 | 12 | — |
| rcd.exclusive_protection_cases | IL-REG-EARTH-1991 | 68 | — |
| earth.fault_loop | IL-REG-EARTH-1991 | 42 | — (לאסוף) |
| panel.rcd_requirement | IL-REG-PANEL-1991 | 29ד | — (לאסוף) |
| panel.operating_height | IL-REG-PANEL-1991 | 16(ב) — 0.5–2.0 מ' מעל הרצפה; 27(ד) — בדירת מגורים לפחות 1.4 מ' (נמדד מהמשטח שעומדים עליו, לפי ועדת הפירושים) | src/rules/data/mounting-height.json |
| breaker.icn_vs_fault | IEC-60898-1 / IEC-60947-2 | — | catalog/mcb.json |
| panel.dbo_scope | IEC-61439-3 | 1 | Inc ≤125A, InA ≤250A |
