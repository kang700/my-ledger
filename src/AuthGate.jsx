import { useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "./firebase";

// 본인 구글 계정 이메일로 변경하세요
const ALLOWED_EMAIL = "ziba0914@gmail.com";

export default function AuthGate({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        로그인 상태 확인 중...
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ padding: 60, textAlign: "center" }}>
        <h2 style={{ marginBottom: 16 }}>스마트 가계부</h2>
        <button
          onClick={() => signInWithPopup(auth, googleProvider)}
          style={{
            padding: "12px 24px",
            fontSize: 16,
            backgroundColor: "#2563eb",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            cursor: "pointer",
          }}
        >
          Google 계정으로 로그인
        </button>
      </div>
    );
  }

  if (user.email !== ALLOWED_EMAIL) {
    return (
      <div style={{ padding: 60, textAlign: "center" }}>
        <p style={{ marginBottom: 16 }}>
          접근 권한이 없는 계정입니다: {user.email}
        </p>
        <button onClick={() => signOut(auth)}>로그아웃</button>
      </div>
    );
  }

  return children;
}
