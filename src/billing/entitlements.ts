// שכבת הרשאות — נפרדת מהלוגיקה. מסלולים ומחירים בקובץ plans.json, לא בקוד הליבה.
// שלב 1: אין חשבונות ואין תשלום — הכול פתוח וללא סימן מים.
import plans from './plans.json';

export interface Entitlements {
  cleanExport: boolean; // ייצוא ללא סימן מים
  maxPanels: number;
}

export interface UserBilling {
  plan: keyof typeof plans.plans;
  trialEndsAt?: string; // ISO — שלב 2
}

export function entitlements(user?: UserBilling): Entitlements {
  if (!plans.billingEnabled || !user) return { cleanExport: true, maxPanels: Infinity };
  const inTrial = user.trialEndsAt ? new Date(user.trialEndsAt) > new Date() : false;
  const p = plans.plans[inTrial ? 'trial' : user.plan];
  return { cleanExport: p.cleanExport, maxPanels: p.maxPanels ?? Infinity };
}
