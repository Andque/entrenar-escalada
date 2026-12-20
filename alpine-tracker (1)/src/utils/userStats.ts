import { doc, setDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { normalizeActivityType } from './activityUtils';
import { checkFirestoreQuotaError } from './firestoreError';

export async function updateUserStats(
  userId: string, 
  year: number, 
  distanceDelta: number, 
  elevationDelta: number, 
  countDelta: number,
  activityType?: string,
  partners?: string,
  oldActivityType?: string,
  oldPartners?: string
) {
  if (!userId) return;
  try {
    const safeYear = Number.isFinite(year) && year > 1900 && year < 2100 ? year : new Date().getFullYear();
    const safeDist = Number.isFinite(distanceDelta) ? distanceDelta : 0;
    const safeEle = Number.isFinite(elevationDelta) ? elevationDelta : 0;
    const safeCount = Number.isFinite(countDelta) ? countDelta : 0;

    const statsRef = doc(db, 'user_stats', `${userId}_${safeYear}`);
    const statsUpdate: any = {
      userId,
      year: safeYear,
      totalDistance: increment(safeDist),
      totalElevation: increment(safeEle),
      totalActivities: increment(safeCount),
      updatedAt: new Date().toISOString()
    };

    if (safeCount !== 0) {
      if (activityType) {
        const typeKey = normalizeActivityType(activityType);
        statsUpdate.distribution = {
          [typeKey]: increment(safeCount)
        };
      }

      if (partners) {
        const partnersList = partners.split(',').map((p: string) => p.trim()).filter(Boolean);
        if (partnersList.length > 0) {
          statsUpdate.partners = {};
          partnersList.forEach((partner: string) => {
            const sanitized = partner.replace(/\./g, '_');
            statsUpdate.partners[sanitized] = increment(safeCount);
          });
        }
      }
    } else {
      // This is an EDIT of an already Logged activity (countDelta === 0)
      const typeKey = activityType ? normalizeActivityType(activityType) : null;
      const oldTypeKey = oldActivityType ? normalizeActivityType(oldActivityType) : null;

      if (oldTypeKey && typeKey && oldTypeKey !== typeKey) {
        statsUpdate.distribution = {
          [oldTypeKey]: increment(-1),
          [typeKey]: increment(1)
        };
      }

      const partnersList = partners ? partners.split(',').map((p: string) => p.trim()).filter(Boolean) : [];
      const oldPartnersList = oldPartners ? oldPartners.split(',').map((p: string) => p.trim()).filter(Boolean) : [];

      const partnersMap: Record<string, any> = {};
      let hasPartnerChanges = false;

      oldPartnersList.forEach((partner: string) => {
        if (!partnersList.includes(partner)) {
          const sanitized = partner.replace(/\./g, '_');
          partnersMap[sanitized] = increment(-1);
          hasPartnerChanges = true;
        }
      });

      partnersList.forEach((partner: string) => {
        if (!oldPartnersList.includes(partner)) {
          const sanitized = partner.replace(/\./g, '_');
          partnersMap[sanitized] = increment(1);
          hasPartnerChanges = true;
        }
      });

      if (hasPartnerChanges) {
        statsUpdate.partners = partnersMap;
      }
    }

    await setDoc(statsRef, statsUpdate, { merge: true });
  } catch (err) {
    console.error("Failed to update user stats aggregations:", err);
    checkFirestoreQuotaError(err);
  }
}
