import React, { useState } from "react";
import { auth, db } from "../firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { setDoc, doc, getDoc } from "firebase/firestore";
import { PRESET_AVATARS } from "../constants";
import { motion } from "motion/react";
import { MessageSquare, User, Mail, Lock, Smile, ArrowRight } from "lucide-react";

interface AuthScreenProps {
  onAuthSuccess: () => void;
}

export default function AuthScreen({ onAuthSuccess }: AuthScreenProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [statusMessage, setStatusMessage] = useState("よろしくお願いします！");
  const [selectedAvatarId, setSelectedAvatarId] = useState(PRESET_AVATARS[0].id);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (!email || !password) {
      setError("メールアドレスとパスワードを入力してください。");
      setLoading(false);
      return;
    }

    if (isSignUp && !displayName.trim()) {
      setError("ユーザー名を入力してください。");
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        // 新規登録
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Firestoreにユーザープロフィールを保存
        await setDoc(doc(db, "users", user.uid), {
          uid: user.uid,
          displayName: displayName.trim(),
          photoURL: selectedAvatarId,
          statusMessage: statusMessage.trim() || "よろしくお願いします！",
          email: user.email?.toLowerCase(),
          createdAt: new Date(),
          lastSeen: new Date()
        });
      } else {
        // ログイン
        await signInWithEmailAndPassword(auth, email, password);
      }
      onAuthSuccess();
    } catch (err: any) {
      console.error(err);
      let errMsg = "エラーが発生しました。入力内容を確認してください。";
      if (err.code === "auth/email-already-in-use") {
        errMsg = "このメールアドレスは既に登録されています。";
      } else if (err.code === "auth/weak-password") {
        errMsg = "パスワードは6文字以上で入力してください。";
      } else if (err.code === "auth/invalid-email") {
        errMsg = "メールアドレスの形式が正しくありません。";
      } else if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        errMsg = "メールアドレスまたはパスワードが間違っています。";
      } else if (err.code === "auth/operation-not-allowed") {
        errMsg = "【設定エラー】Firebase Consoleで「メール/パスワード」認証プロバイダーが有効化されていません。FirebaseのAuthentication設定画面で「Email/Password」を有効化（Enable）にしてください。";
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError("");
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Firestoreにユーザープロフィールが存在するか確認
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (!userDoc.exists()) {
        const randomAvatar = PRESET_AVATARS[Math.floor(Math.random() * PRESET_AVATARS.length)];
        await setDoc(doc(db, "users", user.uid), {
          uid: user.uid,
          displayName: user.displayName || `ユーザー_${user.uid.slice(0, 5)}`,
          photoURL: randomAvatar.id,
          statusMessage: "よろしくお願いします！ (Googleログイン)",
          email: user.email?.toLowerCase(),
          createdAt: new Date(),
          lastSeen: new Date()
        });
      }
      onAuthSuccess();
    } catch (err: any) {
      console.error(err);
      setError("Googleログインに失敗しました。詳細: " + (err.message || err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-white flex md:flex-row flex-col overflow-y-auto md:overflow-hidden font-sans relative">
      {/* 縦型のブランディングレール（装飾） */}
      <div className="hidden lg:block absolute left-6 bottom-32 z-10 select-none">
        <div className="[writing-mode:vertical-rl] rotate-180 text-[10px] tracking-[0.5em] font-mono font-bold text-slate-600 opacity-50">
          VER 1.0.0-STABLE / BUILT FOR PRIVACY
        </div>
      </div>

      {/* 左セクション: マーケティング & ブランディング (デスクトップで表示) */}
      <div className="w-full md:w-1/2 p-8 md:p-16 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-800 bg-[#0F172A] shrink-0">
        <div>
          <div className="text-xs tracking-[0.3em] font-bold text-emerald-400 mb-6 md:mb-12 uppercase font-mono">
            Next Generation Messenger
          </div>
          <h1 className="text-5xl md:text-[90px] lg:text-[110px] leading-[0.85] font-black tracking-tighter mb-6">
            CONNECT<br/>
            <span className="text-slate-700">ANYWHERE.</span>
          </h1>
          <p className="text-slate-400 text-base md:text-lg max-w-sm leading-relaxed font-light">
            プライバシーを最優先に考えた、<br/>
            全く新しいコミュニケーション体験。
          </p>
        </div>

        <div className="mt-8 md:mt-0 space-y-4">
          <div className="flex items-center gap-4 text-sm font-medium text-slate-500">
            <span className="h-px w-8 bg-slate-700"></span>
            <span>SECURE GROUP & 1:1 CHAT ENGINE</span>
          </div>
          <div className="flex gap-2">
            <div className="px-3 py-1 bg-slate-800 border border-slate-700 text-[10px] font-mono tracking-wider text-slate-400">FIRESTORE</div>
            <div className="px-3 py-1 bg-slate-800 border border-slate-700 text-[10px] font-mono tracking-wider text-slate-400">REALTIME</div>
            <div className="px-3 py-1 bg-[#06C755]/10 border border-[#06C755]/30 text-[10px] font-mono tracking-wider text-emerald-400">SECURE</div>
          </div>
        </div>
      </div>

      {/* 右セクション: アカウント登録 & ログイン */}
      <div className="w-full md:w-1/2 bg-slate-950 flex flex-col items-center justify-center relative p-6 md:p-12 min-h-screen md:min-h-0 overflow-y-auto">
        {/* 背景のグラデーションの丸 */}
        <div className="absolute top-[-10%] right-[-10%] w-[300px] h-[300px] md:w-[400px] md:h-[400px] bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none"></div>

        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-sm z-10"
        >
          <div className="mb-8">
            <h2 className="text-3xl md:text-4xl font-black mb-1.5 tracking-tight uppercase">
              {isSignUp ? "CREATE ACCOUNT" : "SIGN IN"}
            </h2>
            <p className="text-emerald-400 text-xs italic font-serif tracking-wide">
              {isSignUp ? "Join the most secure network today." : "Welcome back to the next-gen grid."}
            </p>
          </div>

          <form onSubmit={handleAuth} className="space-y-5">
            {error && (
              <div className="bg-rose-950/50 border border-rose-800 text-rose-300 px-4 py-3 text-xs font-mono tracking-tight">
                ERROR // {error}
              </div>
            )}

            {isSignUp && (
              <div className="space-y-4">
                {/* ユーザー名 */}
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 ml-1">ユーザー名</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="例: たろう"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={15}
                      className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-none pl-11 pr-4 py-3 text-sm text-white placeholder-slate-700 focus:outline-none transition-colors font-sans"
                    />
                  </div>
                </div>

                {/* ステータスメッセージ */}
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 ml-1">ひとこと (ステータス)</label>
                  <div className="relative">
                    <Smile className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="例: よろしくおねがいします！"
                      value={statusMessage}
                      onChange={(e) => setStatusMessage(e.target.value)}
                      maxLength={30}
                      className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-none pl-11 pr-4 py-3 text-sm text-white placeholder-slate-700 focus:outline-none transition-colors font-sans"
                    />
                  </div>
                </div>

                {/* アバター選択 */}
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 ml-1">プロフィールアイコン</label>
                  <div className="grid grid-cols-5 gap-1.5 max-h-36 overflow-y-auto p-2 border border-slate-800 bg-slate-900/50">
                    {PRESET_AVATARS.map((avatar) => (
                      <button
                        key={avatar.id}
                        type="button"
                        onClick={() => setSelectedAvatarId(avatar.id)}
                        className={`aspect-square flex flex-col items-center justify-center border transition-all cursor-pointer p-1.5 ${
                          selectedAvatarId === avatar.id
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-slate-800 bg-slate-900 hover:border-slate-700"
                        }`}
                      >
                        <span className="text-2xl">{avatar.emoji}</span>
                        <span className="text-[9px] text-slate-500 mt-1 truncate w-full text-center tracking-tighter">{avatar.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* メールアドレス */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 ml-1">メールアドレス</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-none pl-11 pr-4 py-3 text-sm text-white placeholder-slate-700 focus:outline-none transition-colors font-sans"
                />
              </div>
            </div>

            {/* パスワード */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 ml-1">パスワード</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-none pl-11 pr-4 py-3 text-sm text-white placeholder-slate-700 focus:outline-none transition-colors font-sans"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-black font-black py-4 text-sm uppercase tracking-[0.2em] transition-all cursor-pointer flex items-center justify-center gap-2 rounded-none disabled:opacity-50"
            >
              {loading ? "PROCESSING..." : isSignUp ? "START CHATTING NOW" : "ENTER THE GRID"}
              {!loading && <ArrowRight className="w-4 h-4 text-black" />}
            </button>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="flex-shrink mx-3 text-[9px] text-slate-500 uppercase tracking-widest font-mono font-bold">OR</span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-3.5 bg-[#0F172A] hover:bg-slate-900 border border-slate-800 text-white rounded-none font-bold text-xs uppercase tracking-[0.15em] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <svg className="w-4 h-4 fill-white" viewBox="0 0 24 24">
                <path d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-5.136 4.114-3.41 0-6.17-2.76-6.17-6.17s2.76-6.17 6.17-6.17c1.493 0 2.857.533 3.931 1.413l3.051-3.051C18.997 2.67 15.82 1.5 12.24 1.5 6.364 1.5 1.5 6.364 1.5 12.24S6.364 22.98 12.24 22.98c5.803 0 10.669-4.22 10.669-10.695 0-.685-.069-1.349-.2-2H12.24z" />
              </svg>
              SIGN IN WITH GOOGLE
            </button>
          </form>

          {/* モード切り替え */}
          <div className="mt-8 pt-6 border-t border-slate-900 flex flex-col gap-4 text-center">
            <button
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError("");
              }}
              className="text-xs text-slate-400 hover:text-emerald-400 font-medium transition-colors cursor-pointer underline decoration-1 underline-offset-4"
            >
              {isSignUp ? "すでにアカウントをお持ちですか？ ログインへ" : "アカウントをお持ちでないですか？ 新規登録へ"}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
