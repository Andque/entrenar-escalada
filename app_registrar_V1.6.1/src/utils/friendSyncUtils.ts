import { 
  collection, 
  query, 
  where, 
  getDocs, 
  getDoc,
  doc, 
  setDoc, 
  writeBatch 
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { normalizeSearchString, sanitizeForFirestore } from './activityUtils';
import { isRopeActivity } from '../constants/activityTypes';
import { updateUserStats } from './userStats';
import { getOfflineImageSync, isOfflinePendingUrl } from './offlineImageStore';
import { uploadGpxToCloudinary } from './cloudinary';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const EMBEDDED_EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Splits raw partner/rope-partner strings by commas, semicolons, and newlines.
 */
export function splitPartnerTokens(partners: string = '', ropePartners: string = ''): string[] {
  return [partners, ropePartners]
    .filter(Boolean)
    .join(',')
    .split(/[,;\n/|]+/)
    .map(p => p.trim())
    .filter(Boolean);
}

/**
 * Sanitizes image and croquis URLs from friend activities to avoid broken foreign offline keys.
 */
export function sanitizeFriendImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const clean = url.trim();
  if (isOfflinePendingUrl(clean)) {
    // Only preserve offline-pending key if this local device actually holds the base64 data
    const local = getOfflineImageSync(clean);
    return local ? clean : '';
  }
  return clean;
}

export function normalizeEmail(email: string): string {
  return email ? email.trim().toLowerCase() : '';
}

/**
 * Masks an email address for privacy in the UI (e.g. "u***@email.com")
 */
export function maskEmail(email: string): string {
  if (!email || typeof email !== 'string') return '';
  const clean = email.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return clean;

  const localPart = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);

  const firstChar = localPart[0];
  return `${firstChar}***@${domain}`;
}

/**
 * Extracts a map of token -> email from partner strings and saved partnerEmailMap.
 */
export function extractPartnerEmailMapping(
  partners: string = '',
  ropePartners: string = '',
  partnerEmailMap: Record<string, string> = {},
  activityType?: string
): Record<string, string> {
  const isRope = activityType ? isRopeActivity(activityType) : false;
  // For rope activities (Clásica, Multilargo, etc.), only link persons in cordada (ropePartners), ignoring "gente con la que has ido" (partners)
  const effectivePartners = isRope ? '' : partners;
  const mapping: Record<string, string> = {};
  const rawList = splitPartnerTokens(effectivePartners, ropePartners);

  rawList.forEach(rawToken => {
    const embeddedMatches = rawToken.match(EMBEDDED_EMAIL_REGEX);
    if (embeddedMatches && embeddedMatches.length > 0) {
      const email = normalizeEmail(embeddedMatches[0]);
      mapping[rawToken] = email;
      const cleanName = rawToken.replace(EMBEDDED_EMAIL_REGEX, '').replace(/[<()[\]>]/g, '').trim();
      if (cleanName) {
        mapping[cleanName] = email;
      }
    } else {
      const cleanName = rawToken.replace(/[<()[\]>]/g, '').trim();
      const normalizedName = normalizeSearchString(cleanName);
      for (const [savedName, savedEmail] of Object.entries(partnerEmailMap || {})) {
        if (savedEmail && normalizeSearchString(savedName) === normalizedName) {
          const mappedMatches = savedEmail.match(EMBEDDED_EMAIL_REGEX);
          if (mappedMatches && mappedMatches.length > 0) {
            mapping[rawToken] = normalizeEmail(mappedMatches[0]);
            if (cleanName) mapping[cleanName] = normalizeEmail(mappedMatches[0]);
            break;
          }
        }
      }
    }
  });

  return mapping;
}

/**
 * Generates all possible normalized alias tokens for the current user
 * based on email, displayName, email local part, and partnerEmailMap.
 */
export function getUserAliases(
  currentUser: { email?: string | null; displayName?: string | null },
  partnerEmailMap?: Record<string, string>
): Set<string> {
  const aliases = new Set<string>();

  // Self keywords/pronouns
  aliases.add('yo');
  aliases.add('me');
  aliases.add('myself');
  aliases.add('moi');
  aliases.add('self');

  const currentEmail = normalizeEmail(currentUser.email || '');
  if (currentEmail) {
    aliases.add(currentEmail);
    const [localPart] = currentEmail.split('@');
    if (localPart) {
      const normLocal = normalizeSearchString(localPart);
      aliases.add(normLocal);
      aliases.add(normLocal.replace(/[^a-z0-9]/g, ''));
      aliases.add(normLocal.replace(/[^a-z0-9]+/g, ' ').trim());

      // Split email local parts e.g. "andres.queralto" -> ["andres", "queralto"]
      const emailParts = normLocal.split(/[^a-z0-9]+/).filter(p => p.length >= 2);
      emailParts.forEach(p => aliases.add(p));

      if (emailParts.length >= 2) {
        aliases.add(`${emailParts[0]} ${emailParts[1][0]}`); // "andres q"
        aliases.add(`${emailParts[0][0]} ${emailParts[1]}`); // "a queralto"
        aliases.add(`${emailParts[0]} ${emailParts[1]}`); // "andres queralto"
      }
    }
  }

  const displayName = currentUser.displayName?.trim();
  if (displayName) {
    const normDisplay = normalizeSearchString(displayName);
    if (normDisplay) {
      aliases.add(normDisplay);
      aliases.add(normDisplay.replace(/[^a-z0-9]/g, ''));
      aliases.add(normDisplay.replace(/[^a-z0-9]+/g, ' ').trim());

      const nameParts = normDisplay.split(/\s+/).filter(p => p.length >= 2);
      nameParts.forEach(p => aliases.add(p));

      if (nameParts.length >= 2) {
        aliases.add(`${nameParts[0]} ${nameParts[1][0]}`); // "andres q"
        aliases.add(`${nameParts[0][0]} ${nameParts[1]}`); // "a queralto"
        aliases.add(`${nameParts[0]} ${nameParts[1]}`); // "andres queralto"
      }
    }
  }

  // Any custom alias in partnerEmailMap that points to the current user's email
  if (currentEmail && partnerEmailMap) {
    for (const [name, email] of Object.entries(partnerEmailMap)) {
      if (email && normalizeEmail(email) === currentEmail) {
        const normName = normalizeSearchString(name);
        if (normName) {
          aliases.add(normName);
          const parts = normName.split(/\s+/).filter(p => p.length >= 2);
          parts.forEach(p => aliases.add(p));
        }
      }
    }
  }

  return aliases;
}

/**
 * Checks if a token matches the current user (by email, display name, initials,
 * subwords, self-pronouns, or mapped names in partnerEmailMap).
 */
export function isCurrentUser(
  token: string,
  currentUser: { email?: string | null; displayName?: string | null },
  partnerEmailMap?: Record<string, string>
): boolean {
  const clean = token.trim();
  if (!clean) return false;

  const currentEmail = normalizeEmail(currentUser.email || '');
  const tokenEmail = normalizeEmail(clean);
  if (currentEmail && tokenEmail === currentEmail) return true;

  const normToken = normalizeSearchString(clean);
  if (!normToken) return false;

  // Direct check against user aliases
  const aliases = getUserAliases(currentUser, partnerEmailMap);
  if (aliases.has(normToken)) return true;

  // Clean punctuation / parentheses, e.g. "Andrés (yo)" -> "andres" or "Andres Q." -> "andres q"
  const cleanTokenPunctuation = normToken.replace(/[().,_\-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanTokenPunctuation && aliases.has(cleanTokenPunctuation)) return true;

  // Check individual words inside token if it contains self-pronouns or user first/last name
  const tokenWords = cleanTokenPunctuation.split(/\s+/).filter(Boolean);
  if (tokenWords.some(w => w === 'yo' || w === 'me' || w === 'myself' || w === 'moi')) {
    return true;
  }

  // Check if token without numbers / special chars matches an alias
  const tokenAlpha = normToken.replace(/[^a-z]/g, '');
  if (tokenAlpha && aliases.has(tokenAlpha)) return true;

  return false;
}

/**
 * Gets the friendly display name for the author of a friend activity.
 * If mapped in importer's partnerEmailMap, returns the friendly name;
 * otherwise returns the author's email (or author name if no email).
 */
export function getAuthorDisplayName(
  friendActivity: any,
  partnerEmailMap?: Record<string, string>
): string {
  const authorEmail = normalizeEmail(friendActivity.userEmail || friendActivity.originalAuthorEmail || '');
  if (authorEmail && partnerEmailMap) {
    for (const [name, mappedEmail] of Object.entries(partnerEmailMap)) {
      if (mappedEmail && normalizeEmail(mappedEmail) === authorEmail) {
        return name.trim();
      }
    }
  }
  return authorEmail || friendActivity.userName || friendActivity.authorName || friendActivity.userDisplayName || 'Compañero';
}

/**
 * Resolves a partner token from a friend's activity for the importing user:
 * 1. Checks if the token refers to the current user (via friend's mapping, token email, 1-to-1 match, or aliases) -> returns null (exclude)
 * 2. If it's another person with an email -> looks up importer's partnerEmailMap (if mapped, returns name; if not, returns email)
 * 3. If it's a person without an email -> returns the original name
 */
export function resolvePartnerTokenForImporter(
  token: string,
  friendActivity: any,
  currentUser: { email?: string | null; displayName?: string | null },
  myPartnerEmailMap?: Record<string, string>
): string | null {
  const clean = token.trim();
  if (!clean) return null;

  const currentEmail = normalizeEmail(currentUser.email || '');

  // 1. Find if this token has an associated email
  let associatedEmail = '';
  if (EMAIL_REGEX.test(clean)) {
    associatedEmail = normalizeEmail(clean);
  } else if (friendActivity.partnerEmailMap) {
    const norm = normalizeSearchString(clean);
    for (const [authorName, authorMappedEmail] of Object.entries(friendActivity.partnerEmailMap)) {
      if (authorMappedEmail && normalizeSearchString(authorName) === norm && EMAIL_REGEX.test(authorMappedEmail as string)) {
        associatedEmail = normalizeEmail(authorMappedEmail as string);
        break;
      }
    }
  }

  // Fallback: If friend activity has only 1 partnerEmail and only 1 partner token total
  if (!associatedEmail && Array.isArray(friendActivity.partnerEmails) && friendActivity.partnerEmails.length === 1) {
    const allTokens = [friendActivity.partners, friendActivity.ropePartners]
      .filter(Boolean)
      .join(',')
      .split(',')
      .map((t: string) => t.trim())
      .filter(Boolean);
    if (allTokens.length === 1 && normalizeSearchString(allTokens[0]) === normalizeSearchString(clean)) {
      associatedEmail = normalizeEmail(friendActivity.partnerEmails[0]);
    }
  }

  // 2. Is this token the current user?
  if (associatedEmail && currentEmail && associatedEmail === currentEmail) {
    return null; // Exclude self
  }
  if (isCurrentUser(clean, currentUser, myPartnerEmailMap)) {
    return null; // Exclude self via alias/name
  }

  // 3. If it is NOT the current user:
  if (associatedEmail) {
    // If the importer has a custom name for this email in their own settings, use that name!
    if (myPartnerEmailMap) {
      for (const [name, mappedEmail] of Object.entries(myPartnerEmailMap)) {
        if (mappedEmail && normalizeEmail(mappedEmail) === associatedEmail) {
          return name.trim();
        }
      }
    }
    // If no custom name mapped in importer's settings, use the email
    return associatedEmail;
  }

  // 4. If no email is associated with this partner (e.g. "Guía Paco" without email), keep the original name!
  return clean;
}

/**
 * Builds the inverted and resolved partners and ropePartners lists for the current user.
 */
export function resolveInvertedPartnerLists(
  friendActivity: any,
  currentUser: { email?: string | null; displayName?: string | null },
  partnerEmailMap?: Record<string, string>
): {
  finalPartners: string;
  finalRopePartners: string;
  remainingPartnerEmails: string[];
} {
  const currentEmail = normalizeEmail(currentUser.email || '');
  const authorEmail = normalizeEmail(friendActivity.userEmail || '');
  const authorDisplay = getAuthorDisplayName(friendActivity, partnerEmailMap);
  const isRope = isRopeActivity(friendActivity.type);

  // 1. Extract raw rope partners list (resolving tokens to emails or names, excluding current user)
  const rawRopeList = (friendActivity.ropePartners || '')
    .split(',')
    .map((p: string) => resolvePartnerTokenForImporter(p, friendActivity, currentUser, partnerEmailMap))
    .filter((p: string | null): p is string => Boolean(p));

  // 2. Extract raw general partners list (resolving tokens to emails or names, excluding current user)
  const rawPartnersList = (friendActivity.partners || '')
    .split(',')
    .map((p: string) => resolvePartnerTokenForImporter(p, friendActivity, currentUser, partnerEmailMap))
    .filter((p: string | null): p is string => Boolean(p));

  let ropePartnersResult: string[] = [];
  let partnersResult: string[] = [];

  if (isRope) {
    // For rope activities, the author is part of the cordada (ropePartners)
    ropePartnersResult = [...rawRopeList];
    if (authorDisplay && !ropePartnersResult.some(p => normalizeSearchString(p) === normalizeSearchString(authorDisplay))) {
      ropePartnersResult.unshift(authorDisplay);
    }

    // General group partners (excluding anyone in rope partners)
    partnersResult = rawPartnersList.filter(
      p => !ropePartnersResult.some(rp => normalizeSearchString(rp) === normalizeSearchString(p))
    );
  } else {
    // For non-rope activities (e.g. senderismo, bouldering, ski), ropePartners is empty
    ropePartnersResult = [];
    const combined = [...rawPartnersList, ...rawRopeList];
    if (authorDisplay && !combined.some(p => normalizeSearchString(p) === normalizeSearchString(authorDisplay))) {
      combined.unshift(authorDisplay);
    }
    const seen = new Set<string>();
    combined.forEach(p => {
      const norm = normalizeSearchString(p);
      if (!seen.has(norm)) {
        seen.add(norm);
        partnersResult.push(p);
      }
    });
  }

  // 3. Compute remaining partner emails for Firebase query syncing
  const remainingPartnerEmails = Array.isArray(friendActivity.partnerEmails)
    ? friendActivity.partnerEmails.filter((e: string) => normalizeEmail(e) !== currentEmail)
    : [];
  if (authorEmail && !remainingPartnerEmails.includes(authorEmail)) {
    remainingPartnerEmails.push(authorEmail);
  }

  return {
    finalPartners: partnersResult.join(', '),
    finalRopePartners: ropePartnersResult.join(', '),
    remainingPartnerEmails
  };
}

/**
 * Extracts unique valid Google email addresses from partners strings
 * and from the saved partnerEmailMap dictionary.
 */
export function extractPartnerEmails(
  partners: string = '', 
  ropePartnersOrMap?: string | Record<string, string>, 
  partnerEmailMap?: Record<string, string>,
  activityType?: string
): string[] {
  let ropePartners = '';
  let emailMap: Record<string, string> = {};

  if (typeof ropePartnersOrMap === 'object' && ropePartnersOrMap !== null) {
    emailMap = ropePartnersOrMap;
  } else {
    ropePartners = typeof ropePartnersOrMap === 'string' ? ropePartnersOrMap : '';
    emailMap = partnerEmailMap || {};
  }

  const isRope = activityType ? isRopeActivity(activityType) : false;
  // For rope activities (Clásica, Multilargo, etc.), only link persons in cordada (ropePartners), ignoring "gente con la que has ido" (partners)
  const effectivePartners = isRope ? '' : partners;

  const emailSet = new Set<string>();
  const rawList = splitPartnerTokens(effectivePartners, ropePartners);

  rawList.forEach(rawToken => {
    // 1. Direct embedded email check (e.g. "carlos@gmail.com" or "Carlos <carlos@gmail.com>")
    const embeddedMatches = rawToken.match(EMBEDDED_EMAIL_REGEX);
    if (embeddedMatches && embeddedMatches.length > 0) {
      embeddedMatches.forEach(email => {
        const clean = normalizeEmail(email);
        if (clean) {
          emailSet.add(clean);
        }
      });
    } else {
      // 2. Lookup in partnerEmailMap dictionary
      const cleanName = rawToken.replace(/[<()[\]>]/g, '').trim();
      const normalizedName = normalizeSearchString(cleanName);
      for (const [savedName, savedEmail] of Object.entries(emailMap || {})) {
        if (savedEmail && normalizeSearchString(savedName) === normalizedName) {
          const mappedMatches = savedEmail.match(EMBEDDED_EMAIL_REGEX);
          if (mappedMatches && mappedMatches.length > 0) {
            mappedMatches.forEach(email => {
              const clean = normalizeEmail(email);
              if (clean) {
                emailSet.add(clean);
              }
            });
          }
        }
      }
    }
  });

  return Array.from(emailSet);
}

/**
 * Queries for activities where the current user's email is present in partnerEmails.
 * Uses secure authenticated backend endpoint with fallback to direct Firestore query.
 */
export async function fetchFriendActivities(
  userEmail: string, 
  friendEmailFilter?: string
): Promise<any[]> {
  const currentAuthEmail = auth.currentUser?.email;
  const rawEmail = currentAuthEmail || userEmail;
  if (!rawEmail) return [];

  // 1. Primary: Try secure authenticated backend endpoint with Firebase ID Token
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) {
        const url = new URL('/api/activities/companion/shared', window.location.origin);
        if (friendEmailFilter && friendEmailFilter.trim()) {
          url.searchParams.set('friendEmail', friendEmailFilter.trim());
        }
        const resp = await fetch(url.toString(), {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && Array.isArray(json.activities) && !json.fallbackRequired) {
            return json.activities;
          }
        }
      }
    } catch (backendErr) {
      console.warn("Backend friend activities fetch failed, falling back to Firestore direct:", backendErr);
    }
  }

  // 2. Direct Firestore fallback query with valid authenticated user tokens
  const resultsMap = new Map<string, any>();

  if (!auth.currentUser) {
    console.warn("fetchFriendActivities: No active Firebase Auth user session. Please sign in to sync with friends.");
    throw new Error("AUTH_REQUIRED");
  }

  const queriesToRun: any[] = [];
  const checkedEmails = new Set<string>();

  if (currentAuthEmail && currentAuthEmail.trim()) {
    const cleanAuth = currentAuthEmail.trim();
    checkedEmails.add(cleanAuth);
    queriesToRun.push(
      query(collection(db, 'activities'), where('partnerEmails', 'array-contains', cleanAuth))
    );

    const lowerAuth = cleanAuth.toLowerCase();
    if (lowerAuth !== cleanAuth) {
      checkedEmails.add(lowerAuth);
      queriesToRun.push(
        query(collection(db, 'activities'), where('partnerEmails', 'array-contains', lowerAuth))
      );
    }
  }

  // Also query by companion UID if available
  if (auth.currentUser.uid) {
    queriesToRun.push(
      query(collection(db, 'activities'), where('partnerUids', 'array-contains', auth.currentUser.uid))
    );
    queriesToRun.push(
      query(collection(db, 'activities'), where('sharedWith', 'array-contains', auth.currentUser.uid))
    );
  }

  try {
    for (const q of queriesToRun) {
      try {
        const snapshot = await getDocs(q);
        snapshot.forEach(docSnap => {
          const data = docSnap.data();
          if (!resultsMap.has(docSnap.id)) {
            resultsMap.set(docSnap.id, {
              id: docSnap.id,
              ...(data as Record<string, any>)
            });
          }
        });
      } catch (subErr: any) {
        // Silently log only if unexpected error
        if (subErr?.code !== 'permission-denied') {
          console.warn("Direct Firestore friend activities query note:", subErr?.message || subErr);
        }
      }
    }

    // Filter out user's own activities (only companion/friend activities)
    let results = Array.from(resultsMap.values()).filter(act => act.userId !== auth.currentUser?.uid);

    // Optional filter by a specific friend's email or name
    if (friendEmailFilter && friendEmailFilter.trim()) {
      const targetQuery = friendEmailFilter.trim().toLowerCase();
      const targetQueryNormalized = normalizeEmail(friendEmailFilter);
      
      // If the user typed their own email/alias in the search box, do not discard results
      const selfVariants = [rawEmail, userEmail, currentAuthEmail || ''];
      const isSelfFilter = selfVariants.some(e => e && (e.toLowerCase() === targetQuery || normalizeEmail(e) === targetQueryNormalized));

      if (!isSelfFilter) {
        results = results.filter(act => {
          const author = normalizeEmail(act.userEmail || act.originalAuthorEmail || '');
          const authorEmail = String(act.userEmail || act.originalAuthorEmail || '').trim().toLowerCase();
          const authorName = String(act.authorName || '').trim().toLowerCase();
          const partners = String(act.partners || act.ropePartners || '').trim().toLowerCase();

          return (
            author === targetQueryNormalized ||
            authorEmail.includes(targetQuery) ||
            targetQuery.includes(authorEmail) ||
            authorName.includes(targetQuery) ||
            partners.includes(targetQuery)
          );
        });
      }
    }

    // Sort descending by date
    results.sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    });

    return results;
  } catch (error) {
    console.error('Error fetching friend activities from Firestore:', error);
    throw error;
  }
}

/**
 * Fetches the GPS track points from the subcollection or backend of an activity if available.
 */
export async function fetchActivityTrack(activityId: string): Promise<any[] | null> {
  if (!activityId) return null;
  try {
    // 1. Direct document lookup at 'main'
    const mainDocRef = doc(db, 'activities', activityId, 'tracks', 'main');
    const mainSnap = await getDoc(mainDocRef);
    if (mainSnap.exists()) {
      const data = mainSnap.data();
      if (data?.points && Array.isArray(data.points) && data.points.length > 0) {
        return data.points;
      }
    }

    // 2. Direct subcollection query
    const trackCollectionRef = collection(db, 'activities', activityId, 'tracks');
    const trackSnap = await getDocs(trackCollectionRef);
    if (!trackSnap.empty) {
      const firstDoc = trackSnap.docs[0];
      const data = firstDoc.data();
      if (data?.points && Array.isArray(data.points) && data.points.length > 0) {
        return data.points;
      }
    }

    // 3. Fallback to authenticated backend endpoint
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) {
        const resp = await fetch(`/api/activities/${activityId}/track`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && Array.isArray(json.points) && json.points.length > 0) {
            return json.points;
          }
        }
      }
    }
  } catch (err) {
    console.warn(`Could not load tracks for friend activity ${activityId}:`, err);
  }
  return null;
}

/**
 * Inverts the pitches led (largos de primero) for a second climber.
 * If total pitches = 5 and author led 3, second led 2.
 * If author led "1, 3, 5", second led "2, 4".
 */
export function invertPitchesLed(
  pitchesTotal: string | number | undefined,
  pitchesLed: string | undefined
): string {
  if (!pitchesTotal) return '';
  const total = typeof pitchesTotal === 'number' ? pitchesTotal : parseInt(String(pitchesTotal).trim(), 10);
  if (isNaN(total) || total <= 1) return '';

  if (!pitchesLed || !pitchesLed.trim()) {
    return '';
  }

  const rawLed = pitchesLed.trim();

  // Case 1: Simple integer count, e.g. "3"
  if (/^\d+$/.test(rawLed)) {
    const ledNum = parseInt(rawLed, 10);
    if (!isNaN(ledNum) && ledNum <= total) {
      return String(Math.max(0, total - ledNum));
    }
  }

  // Case 2: List of pitches, e.g. "1, 3, 5" or "L1, L3, L5" or "1 3 5"
  const hasLPrefix = rawLed.toUpperCase().includes('L');
  const extractedNumbers = (rawLed.match(/\d+/g) || []).map(n => parseInt(n, 10));
  
  if (extractedNumbers.length > 0 && extractedNumbers.every(n => n >= 1 && n <= total)) {
    const ledSet = new Set(extractedNumbers);
    const companionPitches: number[] = [];
    for (let i = 1; i <= total; i++) {
      if (!ledSet.has(i)) {
        companionPitches.push(i);
      }
    }
    if (companionPitches.length > 0) {
      return hasLPrefix 
        ? companionPitches.map(p => `L${p}`).join(', ')
        : companionPitches.join(', ');
    }
  }

  return '';
}

/**
 * Prepares and inverts fields of a friend's activity for editing in LogActivity.
 */
export function prepareFriendActivityForEdit(
  friendActivity: any,
  currentUser: { uid: string; email?: string | null; displayName?: string | null },
  options?: {
    partnerEmailMap?: Record<string, string>;
    gpxTrack?: any[] | null;
  }
) {
  const authorEmail = normalizeEmail(friendActivity.userEmail || '');

  // Calculate inverted partner lists with friendly names
  const { finalPartners, finalRopePartners, remainingPartnerEmails } = resolveInvertedPartnerLists(
    friendActivity,
    currentUser,
    options?.partnerEmailMap
  );

  const rawPitches = friendActivity.technical?.pitches || friendActivity.pitches || '';
  const rawPitchesLed = friendActivity.technical?.pitchesLed || friendActivity.pitchesLed || '';
  const invertedPitchesLed = invertPitchesLed(rawPitches, rawPitchesLed);

  let dateVal = '';
  if (friendActivity.date) {
    if (typeof friendActivity.date === 'string') {
      dateVal = friendActivity.date.split('T')[0];
    } else if (typeof friendActivity.date.toDate === 'function') {
      dateVal = friendActivity.date.toDate().toISOString().split('T')[0];
    } else {
      dateVal = new Date(friendActivity.date).toISOString().split('T')[0];
    }
  } else {
    dateVal = new Date().toISOString().split('T')[0];
  }

  let endDateVal = '';
  if (friendActivity.endDate) {
    if (typeof friendActivity.endDate === 'string') {
      endDateVal = friendActivity.endDate.split('T')[0];
    } else if (typeof friendActivity.endDate.toDate === 'function') {
      endDateVal = friendActivity.endDate.toDate().toISOString().split('T')[0];
    } else {
      endDateVal = new Date(friendActivity.endDate).toISOString().split('T')[0];
    }
  }

  return {
    name: friendActivity.name || 'Actividad Compartida',
    type: friendActivity.type || 'Deportiva',
    customType: friendActivity.customType || '',
    status: 'Logged',
    date: dateVal,
    endDate: endDateVal,
    partners: finalPartners,
    ropePartners: finalRopePartners,
    partnerEmails: remainingPartnerEmails,
    sector: friendActivity.location?.sector || '',
    area: friendActivity.location?.area || '',
    town: friendActivity.location?.town || '',
    range: friendActivity.location?.range || '',
    country: friendActivity.location?.country || '',
    lat: friendActivity.location?.lat ?? null,
    lng: friendActivity.location?.lng ?? null,
    grade: friendActivity.technical?.grade || friendActivity.grade || '',
    sent: '-', // Reset climbing style to unselected so user can review and set their own
    attempts: '', // Reset personal attempts count
    pitches: rawPitches ? String(rawPitches) : '',
    pitchesLed: invertedPitchesLed, // Inverted leads
    distanceKm: friendActivity.performance?.distanceKm ? String(friendActivity.performance.distanceKm) : '',
    elevationGainM: friendActivity.performance?.elevationGainM ? String(friendActivity.performance.elevationGainM) : '',
    averageSpeedKmh: friendActivity.performance?.averageSpeedKmh ? String(friendActivity.performance.averageSpeedKmh) : '',
    comment: '', // Clear original comment so user can write their own
    imageUrl: sanitizeFriendImageUrl(
      friendActivity.imageUrl || 
      friendActivity.photo || 
      (Array.isArray(friendActivity.photos) && friendActivity.photos.length > 0 ? friendActivity.photos[0] : '')
    ),
    croquisUrl: sanitizeFriendImageUrl(friendActivity.croquisUrl || friendActivity.croquis || ''),
    gearIds: [], // Reset gear inventory to empty so user can select their own items
    gpxTrack: options?.gpxTrack || null,
    hasGpx: !!friendActivity.hasGpx,
    isManualLocation: !!friendActivity.isManualLocation,
    isManualGpx: !!friendActivity.isManualGpx,
    friendActivityId: friendActivity.id,
    referenceUrl: `friend://${friendActivity.id}`,
    originalAuthorEmail: authorEmail
  };
}

/**
 * Imports a friend's activity directly into the current user's logbook.
 */
export async function importFriendActivity(
  friendActivity: any,
  currentUser: { uid: string; email?: string | null; displayName?: string | null },
  options?: {
    partnerEmailMap?: Record<string, string>;
    existingActivities?: any[];
  }
): Promise<{ success: boolean; alreadyImported?: boolean; newActivityId: string; activityData: any }> {
  if (!currentUser?.uid) {
    throw new Error('User must be authenticated to import activities');
  }

  const sourceActivityId = String(friendActivity.id || '');
  const sourceReference = sourceActivityId ? `friend://${sourceActivityId}` : '';
  let knownActivities = options?.existingActivities || [];

  // Guard against duplicate imports even when the caller has stale local state.
  if (knownActivities.length === 0 && sourceActivityId) {
    try {
      const duplicateQuery = query(
        collection(db, 'activities'),
        where('userId', '==', currentUser.uid),
        where('friendActivityId', '==', sourceActivityId)
      );
      const duplicateSnapshot = await getDocs(duplicateQuery);
      knownActivities = duplicateSnapshot.docs.map(snapshot => ({ id: snapshot.id, ...snapshot.data() }));
    } catch (duplicateCheckError) {
      console.warn('Could not verify previous email import; continuing safely:', duplicateCheckError);
    }
  }

  const currentEmail = normalizeEmail(currentUser.email || '');
  const authorEmail = normalizeEmail(friendActivity.userEmail || '');
  const incomingDate = String(friendActivity.date || '').split('T')[0];
  const duplicate = knownActivities.find((activity: any) =>
    (sourceActivityId && (String(activity.friendActivityId || '') === sourceActivityId || activity.referenceUrl === sourceReference)) ||
    (authorEmail && normalizeEmail(activity.originalAuthorEmail || '') === authorEmail &&
      String(activity.name || '').trim() === String(friendActivity.name || '').trim() &&
      String(activity.date || '').split('T')[0] === incomingDate)
  );

  if (duplicate) {
    return {
      success: true,
      alreadyImported: true,
      newActivityId: duplicate.id,
      activityData: duplicate
    };
  }

  const newDocRef = doc(collection(db, 'activities'));
  const newActivityId = newDocRef.id;

  // Calculate inverted partner lists with friendly names
  const { finalPartners, finalRopePartners, remainingPartnerEmails } = resolveInvertedPartnerLists(
    friendActivity,
    currentUser,
    options?.partnerEmailMap
  );

  const activityData: any = {
    userId: currentUser.uid,
    name: friendActivity.name || 'Actividad Compartida',
    type: friendActivity.type || 'Deportiva',
    customType: friendActivity.customType || '',
    status: 'Logged',
    date: friendActivity.date || new Date().toISOString(),
    endDate: friendActivity.endDate || null,
    location: friendActivity.location || {},
    isManualLocation: !!friendActivity.isManualLocation,
    isManualGpx: !!friendActivity.isManualGpx,
    technical: {
      ...(friendActivity.technical || {}),
      sent: '-',
      attempts: '',
      pitchesLed: invertPitchesLed(
        friendActivity.technical?.pitches || friendActivity.pitches,
        friendActivity.technical?.pitchesLed || friendActivity.pitchesLed
      )
    },
    performance: friendActivity.performance || {
      distanceKm: 0,
      elevationGainM: 0,
      averageSpeedKmh: 0
    },
    partners: finalPartners,
    ropePartners: finalRopePartners,
    partnerEmails: remainingPartnerEmails,
    userEmail: currentEmail,
    comment: '', // Clear original comment so user has a clean log
    imageUrl: sanitizeFriendImageUrl(
      friendActivity.imageUrl || 
      friendActivity.photo || 
      (Array.isArray(friendActivity.photos) && friendActivity.photos.length > 0 ? friendActivity.photos[0] : '')
    ),
    croquisUrl: sanitizeFriendImageUrl(friendActivity.croquisUrl || friendActivity.croquis || ''),
    hasGpx: !!friendActivity.hasGpx,
    friendActivityId: friendActivity.id,
    originalAuthorEmail: authorEmail,
    referenceUrl: `friend://${friendActivity.id}`,
    gearIds: [],
    partnerEmailMap: extractPartnerEmailMapping(finalPartners, finalRopePartners, options?.partnerEmailMap || {}),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const batch = writeBatch(db);
  // If activity has GPX track, load points and copy to new activity track subcollection and Cloudinary
  if (friendActivity.hasGpx) {
    try {
      const trackPoints = await fetchActivityTrack(friendActivity.id);
      if (trackPoints && Array.isArray(trackPoints) && trackPoints.length > 0) {
        try {
          const gpxUrl = await uploadGpxToCloudinary(trackPoints, newActivityId);
          if (gpxUrl) {
            activityData.gpxUrl = gpxUrl;
          }
        } catch (cErr) {
          console.warn("Could not upload friend activity track to Cloudinary:", cErr);
        }

        const newTrackRef = doc(collection(db, 'activities', newActivityId, 'tracks'));
        batch.set(newTrackRef, {
          points: trackPoints,
          createdAt: new Date().toISOString()
        });
      }
    } catch (trackErr) {
      console.warn("Could not copy track subcollection:", trackErr);
    }
  }

  batch.set(newDocRef, sanitizeForFirestore(activityData));

  // Commit batch write
  await batch.commit();

  // Update user stats for current year
  try {
    if (activityData.date) {
      const year = parseInt(activityData.date.split('-')[0], 10);
      const allPartners = [activityData.partners, activityData.ropePartners].filter(Boolean).join(', ');
      await updateUserStats(
        currentUser.uid,
        year,
        activityData.performance?.distanceKm || 0,
        activityData.performance?.elevationGainM || 0,
        1,
        activityData.type,
        allPartners
      );
    }
  } catch (statErr) {
    console.warn("Could not update user stats after friend activity import:", statErr);
  }

  return {
    success: true,
    newActivityId,
    activityData
  };
}

/**
 * Updates a companion's linked Google email in settings,
 * and optionally updates past activities with that companion to include the email.
 */
export async function savePartnerEmailMapping(
  userId: string,
  partnerName: string,
  email: string,
  existingSettings: any,
  syncPastActivities: boolean = false,
  userActivities: any[] = []
): Promise<{ updatedCount: number }> {
  if (!userId || !partnerName) return { updatedCount: 0 };

  const cleanName = partnerName.trim();
  const cleanEmail = normalizeEmail(email);

  const currentMap = { ...(existingSettings?.partnerEmailMap || {}) };
  currentMap[cleanName] = cleanEmail || '';

  // 1. Save to settings doc independently to guarantee persistence
  try {
    const settingsRef = doc(db, 'settings', userId);
    await setDoc(settingsRef, {
      userId,
      partnerEmailMap: currentMap,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (settingsErr) {
    console.error("Failed to save partnerEmailMap to settings doc:", settingsErr);
    throw settingsErr;
  }

  let updatedCount = 0;

  // 2. Optionally update past activities that mention this partner wrapped in independent try/catch
  if (syncPastActivities && userActivities && userActivities.length > 0 && cleanEmail) {
    try {
      const normalizedTargetName = normalizeSearchString(cleanName);
      const batch = writeBatch(db);
      let batchCount = 0;

      for (const act of userActivities) {
        if (act.userId !== userId) continue;
        const isRope = isRopeActivity(act.type);
        // For rope activities (e.g. Clásica, Multilargo), only link activities where the partner is in cordada (ropePartners),
        // not in "gente con la que has ido" (partners)
        const targetPartnersStr = isRope ? (act.ropePartners || '') : [act.partners, act.ropePartners].filter(Boolean).join(',');
        if (!targetPartnersStr) continue;
        
        const pList = targetPartnersStr.split(',').map((p: string) => normalizeSearchString(p));
        if (pList.includes(normalizedTargetName)) {
          const currentEmails: string[] = Array.isArray(act.partnerEmails) ? [...act.partnerEmails] : [];
          if (!currentEmails.map(normalizeEmail).includes(cleanEmail)) {
            currentEmails.push(cleanEmail);
            const actRef = doc(db, 'activities', act.id);
            batch.update(actRef, {
              partnerEmails: currentEmails,
              updatedAt: new Date().toISOString()
            });
            batchCount++;
            updatedCount++;
          }
        }
      }

      if (batchCount > 0) {
        await batch.commit();
      }
    } catch (batchErr) {
      console.warn("Could not batch update partner activities with mapped email:", batchErr);
    }
  }

  return { updatedCount };
}
