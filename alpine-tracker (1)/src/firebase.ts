import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut,
  getRedirectResult,
  signInWithCredential
} from 'firebase/auth';
import { 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  persistentSingleTabManager, 
  setLogLevel,
  CACHE_SIZE_UNLIMITED 
} from 'firebase/firestore';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { Capacitor } from '@capacitor/core';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Silence internal Firestore logging during quota limitations
setLogLevel('silent');

// Enable Firestore persistence with unlimited cache size for robust offline use
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: Capacitor.isNativePlatform()
      ? persistentSingleTabManager({ forceOwnership: true })
      : persistentMultipleTabManager(),
    cacheSizeBytes: CACHE_SIZE_UNLIMITED
  }),
  experimentalForceLongPolling: true // Force HTTP long-polling to bypass gRPC port 443 and WebSocket blocks
}, firebaseConfig.firestoreDatabaseId);

export const auth = getAuth(app);

export const signInWithGoogle = async () => {
  if (Capacitor.isNativePlatform()) {
    try {
      try {
        GoogleAuth.initialize({
          clientId: '491308593467-3k8ogv1ntlkpio56j01l4196867tigns.apps.googleusercontent.com',
          scopes: ['profile', 'email'],
          grantOfflineAccess: true,
        });
      } catch (e) {
        // Safe check if already initialized
      }
      const nativeUser = await GoogleAuth.signIn();
      if (!nativeUser?.authentication?.idToken) {
        throw new Error("No idToken returned from Capacitor Google login");
      }
      const credential = GoogleAuthProvider.credential(nativeUser.authentication.idToken);
      await signInWithCredential(auth, credential);
      return;
    } catch (nativeError: any) {
      console.error("Native Google login failed", nativeError);
      
      // If user cancelled, don't show a big error
      if (nativeError?.message?.includes('Sign in canceled') || nativeError?.type === 'cancel' || nativeError === 'cancel') {
        throw new Error('cancelled');
      }

      const errorDetail = typeof nativeError === 'object' ? JSON.stringify(nativeError, Object.getOwnPropertyNames(nativeError)) : String(nativeError);
      throw new Error(`native-auth-error:${errorDetail}`);
    }
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account'
  });

  try {
    await signInWithPopup(auth, provider);
  } catch (error: any) {
    if (error.code === 'auth/cancelled-popup-request' || error.code === 'auth/popup-closed-by-user') {
      console.warn("Popup cancelled or closed by user");
      // Don't throw this one as it's a common user action
      throw new Error('cancelled');
    }
    
    if (error.code === 'auth/unauthorized-domain') {
      console.error(`Unauthorized domain. Add this to Firebase console: ${window.location.hostname}`);
      throw new Error('unauthorized-domain');
    }

    if (error.code === 'auth/popup-blocked') {
      console.error("Popup blocked by browser");
      throw new Error('popup-blocked');
    }

    console.error("Error signing in with Google", error);
    // Don't attempt signInWithRedirect in AI Studio iframes, it breaks cross-origin restrictions
    // and causes infinite loading or immediate failures without popup
    throw error;
  }
};

export { getRedirectResult };

export const logOut = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out of Firebase", error);
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await GoogleAuth.signOut();
    } catch (e) {
      console.warn("Native GoogleAuth signout failed", e);
    }
  }
};
