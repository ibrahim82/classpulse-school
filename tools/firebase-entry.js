// The parts of the Firebase web SDK that ClassPulse uses. Bundled into
// public/vendor/firebase.js by `npm run build:firebase`, so the site does not
// depend on a CDN at run time.
export { initializeApp } from "firebase/app";
export {
  getAuth,
  connectAuthEmulator,
  onAuthStateChanged,
  signInAnonymously,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from "firebase/auth";
export {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
