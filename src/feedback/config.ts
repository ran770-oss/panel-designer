// כתובת ה-Web App של Google Apps Script שמקבל את ההערות (ראו feedback/README.md).
// כתובת ציבורית מטבעה — לא סוד. ריק = ההערות נשמרות מקומית בלבד עד שיוגדר.
export const FEEDBACK_URL = 'https://script.google.com/macros/s/AKfycbxuAcz3j6do1iCcmFWfGqJAscmNFOIvxM1aCDUzcTiY2V4fJSDqsk2pfPdvptzVbhf1/exec';

// גרסת קבוצת מיקוד: מציג תג "גרסת ניסיון" ואת כפתור ההערות
export const FOCUS_GROUP = true;

export const APP_VERSION = `${__APP_VERSION__}${import.meta.env.VITE_APP_COMMIT ? `+${String(import.meta.env.VITE_APP_COMMIT).slice(0, 7)}` : ''}`;
