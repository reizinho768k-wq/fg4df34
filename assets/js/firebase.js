// ============================================================
// SubNess — inicialização do Firebase
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
  push,
  onValue,
  runTransaction,
  query,
  orderByKey,
  orderByChild,
  limitToLast,
  equalTo
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyA-fxEIyjozSPF-NDC_UwTraK5ZRc5GIB8",
  authDomain: "subness-75974.firebaseapp.com",
  databaseURL: "https://subness-75974-default-rtdb.firebaseio.com",
  projectId: "subness-75974",
  storageBucket: "subness-75974.firebasestorage.app",
  messagingSenderId: "102211193206",
  appId: "1:102211193206:web:18a50dfc15c9230f495257",
  measurementId: "G-53TTTGERXS"
};

export const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);

export {
  ref,
  get,
  set,
  update,
  remove,
  push,
  onValue,
  runTransaction,
  query,
  orderByKey,
  orderByChild,
  limitToLast,
  equalTo
};
