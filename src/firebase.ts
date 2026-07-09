import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// firebase-applet-config.jsonの内容を基にFirebaseを初期化します
const firebaseConfig = {
  apiKey: "AIzaSyDb8OO1mCLM0LnOCAxB4WlI7gBoGpZgMZA",
  authDomain: "gen-lang-client-0601166703.firebaseapp.com",
  projectId: "gen-lang-client-0601166703",
  storageBucket: "gen-lang-client-0601166703.firebasestorage.app",
  messagingSenderId: "842835153355",
  appId: "1:842835153355:web:741923b59030365af9e64e"
};

// 特定のfirestoreDatabaseIdを使用するために、getFirestoreに指定します
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, "ai-studio-linelikechat-9f30ee83-eef3-4b3b-ab62-c7fa127206fa");
