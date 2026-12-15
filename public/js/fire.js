"use strict";
// Optional Firebase connection (free Spark plan). When public/config.js has a
// "firebase" block, ClassPulse saves each teacher's workspace in Firestore and
// runs live sessions through Firestore, so no server is needed (GitHub Pages
// works). The Firebase web config values are public by design; the rules in
// firestore.rules protect the data.
(function () {
  const cfg = () => window.CLASSPULSE_CONFIG || {};
  const fbCfg = () => cfg().firebase || {};
  let ready = null;

  function configured() {
    const f = fbCfg();
    return !!(f.apiKey && f.projectId && f.appId);
  }

  // Loads the bundled SDK (public/vendor/firebase.js) once and connects.
  function load() {
    if (!configured()) return Promise.reject(new Error("Firebase is not set up"));
    if (ready) return ready;
    ready = (async () => {
      const sdk = window.__cpFirebaseSdk || (await import(new URL("vendor/firebase.js", document.baseURI).href));
      const f = fbCfg();
      const app = sdk.initializeApp({
        apiKey: f.apiKey,
        authDomain: f.authDomain || f.projectId + ".firebaseapp.com",
        projectId: f.projectId,
        appId: f.appId,
      });
      const auth = sdk.getAuth(app);
      const db = sdk.getFirestore(app);
      const emu = cfg().firebaseEmulator; // local testing only
      if (emu) {
        sdk.connectAuthEmulator(auth, emu.auth, { disableWarnings: true });
        sdk.connectFirestoreEmulator(db, emu.firestoreHost, emu.firestorePort);
      }
      // Resolves once Firebase has restored any saved sign-in.
      await new Promise((res) => {
        const stop = sdk.onAuthStateChanged(auth, () => {
          stop();
          res();
        });
      });
      return { sdk, app, auth, db };
    })();
    ready.catch(() => (ready = null));
    return ready;
  }

  // Students (and teachers who haven't signed in) use an anonymous account,
  // which Firebase needs before it lets anyone read or write.
  async function ensureUser() {
    const f = await load();
    if (!f.auth.currentUser) await f.sdk.signInAnonymously(f.auth);
    return f;
  }

  window.CPFire = { configured, load, ensureUser };
})();
