// TODO(deployer): replace the placeholders below with the Firebase web app config and the Web Push (VAPID) key
// from the Firebase console (Project settings). While they start with "REPLACE", push is disabled and the app still works.
export const firebaseConfig = {
  apiKey: 'REPLACE_API_KEY',
  authDomain: 'REPLACE.firebaseapp.com',
  projectId: 'REPLACE',
  messagingSenderId: 'REPLACE',
  appId: 'REPLACE',
};
export const VAPID_KEY = 'REPLACE_VAPID_KEY';
export const firebaseReady = () => !JSON.stringify(firebaseConfig).includes('REPLACE') && !VAPID_KEY.includes('REPLACE');
