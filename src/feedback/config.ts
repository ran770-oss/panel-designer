// כתובת ה-Web App של Google Apps Script שמקבל את ההערות (ראו feedback/README.md).
// כתובת ציבורית מטבעה — לא סוד. ריק = ההערות נשמרות מקומית בלבד עד שיוגדר.
export const FEEDBACK_URL = '';

// גרסת קבוצת מיקוד: מציג תג "גרסת ניסיון" ואת כפתור ההערות
export const FOCUS_GROUP = true;

export const APP_VERSION = `${__APP_VERSION__}${import.meta.env.VITE_APP_COMMIT ? `+${String(import.meta.env.VITE_APP_COMMIT).slice(0, 7)}` : ''}`;
