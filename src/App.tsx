/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, onSnapshot, getDoc, updateDoc } from "firebase/firestore";
import { UserProfile } from "./types";
import AuthScreen from "./components/AuthScreen";
import MainScreen from "./components/MainScreen";
import CallOverlay from "./components/CallOverlay";
import { MessageSquare, Loader2 } from "lucide-react";
import { motion } from "motion/react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  // 1. Firebase Auth の監視
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      setUser(authUser);
      if (!authUser) {
        setProfile(null);
        setAuthChecking(false);
      } else {
        // ログイン中の場合、ユーザープロフィールの取得を監視
        setProfileLoading(true);
        const userRef = doc(db, "users", authUser.uid);
        
        // リアルタイムでプロフィールを監視
        const unsubProfile = onSnapshot(userRef, async (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            setProfile(data);

            // 自動補正処理
            try {
              const updates: any = {};
              if (!data.email && authUser.email) {
                updates.email = authUser.email.toLowerCase();
              }

              const emailLower = authUser.email?.toLowerCase();
              const isInitialAdmin = emailLower === "g26167pt@shibaurafzk.com";

              let isConfiguredAdmin = false;
              if (emailLower) {
                const adminDoc = await getDoc(doc(db, "admins", emailLower));
                if (adminDoc.exists()) {
                  isConfiguredAdmin = true;
                }
              }

              const shouldBeAdmin = isInitialAdmin || isConfiguredAdmin;
              if (shouldBeAdmin && data.role !== "admin") {
                updates.role = "admin";
              } else if (!shouldBeAdmin && data.role === "admin") {
                updates.role = "user";
              }

              if (Object.keys(updates).length > 0) {
                await updateDoc(userRef, updates);
              }
            } catch (err) {
              console.error("プロフィール補正失敗 (読み取り専用アカウント、またはルール未適用など):", err);
            }
          } else {
            console.warn("ユーザープロフィールドキュメントが存在しません。");
          }
          setProfileLoading(false);
          setAuthChecking(false);
        }, (err) => {
          console.error("プロフィール購読エラー:", err);
          setProfileLoading(false);
          setAuthChecking(false);
        });

        return () => unsubProfile();
      }
    });

    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("ログアウト失敗:", err);
    }
  };

  // 認証チェック中またはプロフィール読み込み中の表示
  if (authChecking || (user && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center items-center p-4">
        <div className="text-center space-y-4">
          <motion.div 
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
            className="inline-flex items-center justify-center w-16 h-16 bg-emerald-500 rounded-none shadow-md text-black mb-2"
          >
            <MessageSquare className="w-9 h-9" fill="currentColor" />
          </motion.div>
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-2 text-slate-400 font-bold text-xs uppercase tracking-widest font-mono">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>INITIALIZING SECURE LINK...</span>
            </div>
            <span className="text-[10px] text-slate-600 font-mono">BUILT FOR PRIVACY</span>
          </div>
        </div>
      </div>
    );
  }

  // ログインしていない場合
  if (!user || !profile) {
    return <AuthScreen onAuthSuccess={() => {}} />;
  }

  // ログインしている場合
  if (profile.isBanned) {
    return (
      <div className="min-h-screen bg-rose-950/95 flex flex-col justify-center items-center p-4 font-sans text-white text-center">
        <div className="max-w-md space-y-5 border border-rose-800 p-8 bg-black/60 shadow-2xl">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-rose-600 text-white rounded-none mb-2">
            <span className="text-3xl font-black">!</span>
          </div>
          <h2 className="text-lg font-black tracking-widest font-mono uppercase text-rose-400">ACCESS RESTRICTED</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            あなたのアカウントは管理者により停止されました。<br />
            コミュニティガイドラインに違反する行為が確認されたか、その他の理由によりアクセスが制限されています。
          </p>
          <div className="pt-4">
            <button 
              onClick={handleLogout}
              className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              LOGOUT FROM GRID
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <MainScreen 
        currentUserProfile={profile} 
        onLogout={handleLogout} 
      />
      <CallOverlay currentUser={profile} />
    </>
  );
}

