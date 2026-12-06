# panel-designer — הנחיות לקלוד קוד

תמיד לענות בעברית.

## סקילים של הפרויקט
הסקילים נמצאים בתיקייה `skills/` (לא ב-`.claude/skills`). לפני כל עבודה, קרא את הקובץ הרלוונטי:
- `skills/electrical-panel-designer/SKILL.md` — המוצר, מודל הנתונים, הפלטים ומפת הדרכים.
- `skills/il-eu-electrical-standards/SKILL.md` — חוקים, תקנות ותקנים בישראל ובאירופה, וחתכי מוליכים.
  - נתוני העמסת מוליכים: `skills/il-eu-electrical-standards/data/il_conductor_iz.json`
  - מיפוי כללים למקורות: `skills/il-eu-electrical-standards/references/rules_map.md`

התקנה חד-פעמית כסקילים אמיתיים (אחרי אישור המשתמש): להעתיק את `skills/*` אל `.claude/skills/`.

## חתכי מוליכים — מחובר
- `src/rules/conductors.ts` קורא את `src/rules/data/il-conductor-iz.json` — עותק זהה של קובץ הסקיל (בדיקה ב-`conductors.test.ts` נכשלת אם הם נפרדים). כשמעדכנים את הסקיל — להעתיק גם לשם.
- כללים: `cable.ib_in_iz`, `cable.i2_145`, `cable.max_breaker_1_5_2_5`, `cable.min_section_final` — כל אחד עם `ref` ותג "לאמת".
- `cable.max_breaker_1_5_2_5` חל רק על לוח דירתי (`panel.dwelling`; לא הוגדר = דירה) — החלטת המשתמש (19.11.2026), גם אחרי שהוצג לו שנוסח 6(ו) כללי. לא לשנות בלי לשאול.
- `panel.operating_height`: אמצעי הפעלה 50–200 ס"מ (תקנות לוחות 1991, 16(ב)); בדירת מגורים לפחות 140 ס"מ (27(ד)). נמדד מהמשטח שעומדים עליו. נתונים ב-`rules/data/mounting-height.json`.
- שיטת התקנה לא נבחרה → הערך הנמוך מכל הטבלאות (מחמיר).
- עוד לא מומש: הסתעפות תאורה 1.5 ממ"ר (11(ה)), עמידות בקצר (10), איסור מבטח ב-N/PE (12).

## הערות קבוצת מיקוד
- כפתור "הערה" (`src/feedback/`) מצמיד הערה למקום במסך ושולח אותה לגיליון Google דרך Apps Script (`feedback/apps-script.gs`). הוראות ב-`feedback/README.md`.
- לקריאת ההערות: Google Sheets connector, גיליון `1KOimtGbKyXAvgs5G2h0XYPHPe6wwx7uMBvHlC75UgQI`, לשונית "הערות". לסכם לפי רכיב/לשונית ולעדכן את עמודת "טיפול" רק אם המשתמש מבקש.
- `FOCUS_GROUP` ב-`src/feedback/config.ts` מכבה את הכפתור ואת תג "גרסת ניסיון".

## משימות פתוחות
- `_incoming/` = קבצים שהועברו מהצ'אט (zip מקוריים + עותק כפול של הקטלוג). אפשר למחוק אחרי שהכל עובד.
