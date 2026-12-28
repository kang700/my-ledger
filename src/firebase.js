import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
// Firebase 콘솔에서 발급받은 my-ledger-60d30 프로젝트 설정
const firebaseConfig = {
  apiKey: "AIzaSyBZOVfuSgh-JmAe6Ki0v-rT82UWmTy8eUU",
  authDomain: "my-ledger-60d30.firebaseapp.com",
  projectId: "my-ledger-60d30",
  storageBucket: "my-ledger-60d30.firebasestorage.app",
  messagingSenderId: "583662999316",
  appId: "1:583662999316:web:eba3821e90788d0c135401"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export default app;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
