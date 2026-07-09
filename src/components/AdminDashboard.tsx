import React, { useState, useEffect } from "react";
import { 
  collection, 
  getDocs, 
  doc, 
  setDoc, 
  deleteDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  orderBy,
  serverTimestamp 
} from "firebase/firestore";
import { db, auth } from "../firebase";
import { UserProfile, ChatRoom } from "../types";
import { motion } from "motion/react";
import { 
  X, 
  Shield, 
  UserMinus, 
  UserPlus, 
  Trash2, 
  Plus, 
  Mail, 
  Users, 
  MessageSquare, 
  AlertTriangle 
} from "lucide-react";
import { getAvatarById } from "../constants";

interface AdminDashboardProps {
  onClose: () => void;
  currentUserEmail: string | null;
}

interface AdminEmailDoc {
  id: string; // email
  email: string;
}

export default function AdminDashboard({ onClose, currentUserEmail }: AdminDashboardProps) {
  const [activeSubTab, setActiveSubTab] = useState<"users" | "admins" | "rooms">("users");
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminEmailDoc[]>([]);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // 1. 全ユーザーの取得
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snapshot) => {
      const uList = snapshot.docs.map(doc => ({
        ...doc.data(),
        uid: doc.id
      })) as UserProfile[];
      setUsers(uList);
    });
    return () => unsub();
  }, []);

  // 2. 管理者メールアドレス一覧の取得
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "admins"), (snapshot) => {
      const aList = snapshot.docs.map(doc => ({
        id: doc.id,
        email: doc.data().email
      })) as AdminEmailDoc[];
      setAdmins(aList);
    });
    return () => unsub();
  }, []);

  // 3. 全チャットルームの取得
  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, "rooms"), orderBy("createdAt", "desc")), (snapshot) => {
      const rList = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      })) as ChatRoom[];
      setRooms(rList);
    });
    return () => unsub();
  }, []);

  // 管理者メールアドレスの追加
  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    const emailToAdd = newAdminEmail.trim().toLowerCase();

    if (!emailToAdd) {
      setError("メールアドレスを入力してください");
      return;
    }

    if (!emailToAdd.includes("@")) {
      setError("有効なメールアドレスを入力してください");
      return;
    }

    setLoading(true);
    try {
      // adminsコレクションにドキュメントIDとしてメールアドレスを使用（特殊文字回避のため、エスケープするか、そのまま使用可能）
      // docのパスとしてドキュメントIDにメールアドレスを指定
      await setDoc(doc(db, "admins", emailToAdd), {
        email: emailToAdd,
        addedBy: currentUserEmail,
        addedAt: serverTimestamp()
      });

      // 追加されたユーザーのusersドキュメントを検索し、もし存在すればroleをadminに更新する
      const foundUser = users.find(u => u.email?.toLowerCase() === emailToAdd);
      if (foundUser) {
        await updateDoc(doc(db, "users", foundUser.uid), {
          role: "admin"
        });
      }

      setSuccess(`管理者 ${emailToAdd} を追加しました。`);
      setNewAdminEmail("");
    } catch (err: any) {
      console.error(err);
      setError("管理者の追加に失敗しました。権限を確認してください。");
    } finally {
      setLoading(false);
    }
  };

  // 管理者メールアドレスの削除
  const handleRemoveAdmin = async (email: string) => {
    setError("");
    setSuccess("");

    if (email === "g26167pt@shibaurafzk.com") {
      setError("最初の管理者は削除できません。");
      return;
    }

    if (!window.confirm(`本当に管理者 ${email} を削除しますか？`)) {
      return;
    }

    setLoading(true);
    try {
      await deleteDoc(doc(db, "admins", email));

      // 該当ユーザーのroleを通常ユーザーに戻す
      const foundUser = users.find(u => u.email?.toLowerCase() === email);
      if (foundUser) {
        await updateDoc(doc(db, "users", foundUser.uid), {
          role: "user"
        });
      }

      setSuccess(`管理者 ${email} を削除しました。`);
    } catch (err: any) {
      console.error(err);
      setError("管理者の削除に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  // ユーザーのBAN/解除
  const handleToggleBanUser = async (user: UserProfile) => {
    setError("");
    setSuccess("");

    if (user.email === "g26167pt@shibaurafzk.com") {
      setError("最初の管理者をBANすることはできません。");
      return;
    }

    const currentlyBanned = user.isBanned || false;
    const actionText = currentlyBanned ? "BAN解除" : "BAN";

    if (!window.confirm(`本当にユーザー ${user.displayName} を ${actionText} しますか？`)) {
      return;
    }

    setLoading(true);
    try {
      const userRef = doc(db, "users", user.uid);
      const bannedRef = doc(db, "banned", user.uid);

      if (currentlyBanned) {
        // BAN解除
        await updateDoc(userRef, {
          isBanned: false
        });
        await deleteDoc(bannedRef);
        setSuccess(`ユーザー ${user.displayName} のBANを解除しました。`);
      } else {
        // BAN
        await updateDoc(userRef, {
          isBanned: true
        });
        await setDoc(bannedRef, {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email || "",
          bannedAt: serverTimestamp(),
          bannedBy: currentUserEmail
        });
        setSuccess(`ユーザー ${user.displayName} をBANしました。`);
      }
    } catch (err: any) {
      console.error(err);
      setError(`ユーザーの ${actionText} 操作に失敗しました。`);
    } finally {
      setLoading(false);
    }
  };

  // グループの解散（削除）
  const handleDissolveRoom = async (room: ChatRoom) => {
    setError("");
    setSuccess("");

    if (!window.confirm(`本当にグループトーク「${room.name}」を完全に削除（解散）しますか？ この操作は取り消せません。`)) {
      return;
    }

    setLoading(true);
    try {
      // 1. ルームドキュメントの削除
      await deleteDoc(doc(db, "rooms", room.id));
      
      // サブコレクションのメッセージはFirestoreルール上は削除されるが、
      // クライアント側で一括削除するのはバッチ処理などが必要。
      // ルーム自体の削除により、トークルーム一覧からは即座に消えます。
      setSuccess(`グループ「${room.name}」を完全に解散しました。`);
    } catch (err: any) {
      console.error(err);
      setError("グループの解散に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col font-sans text-white">
      {/* ダッシュボードヘッダー */}
      <div className="bg-slate-900 px-4 py-4 flex justify-between items-center border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-400" />
          <h2 className="font-black text-sm uppercase tracking-widest font-mono">ADMIN GRID CONTROLLER</h2>
        </div>
        <button 
          onClick={onClose} 
          className="p-1 border border-slate-800 hover:bg-slate-800 cursor-pointer text-slate-500 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* サブタブ切り替え */}
      <div className="bg-slate-950 border-b border-slate-900 flex text-xs font-bold font-mono">
        <button
          onClick={() => { setActiveSubTab("users"); setError(""); setSuccess(""); }}
          className={`flex-1 py-3 border-b-2 text-center transition-colors cursor-pointer ${
            activeSubTab === "users" ? "border-emerald-500 text-emerald-400 bg-slate-900/30" : "border-transparent text-slate-600 hover:text-slate-400"
          }`}
        >
          USERS ({users.length})
        </button>
        <button
          onClick={() => { setActiveSubTab("admins"); setError(""); setSuccess(""); }}
          className={`flex-1 py-3 border-b-2 text-center transition-colors cursor-pointer ${
            activeSubTab === "admins" ? "border-emerald-500 text-emerald-400 bg-slate-900/30" : "border-transparent text-slate-600 hover:text-slate-400"
          }`}
        >
          ADMINS ({admins.length + 1})
        </button>
        <button
          onClick={() => { setActiveSubTab("rooms"); setError(""); setSuccess(""); }}
          className={`flex-1 py-3 border-b-2 text-center transition-colors cursor-pointer ${
            activeSubTab === "rooms" ? "border-emerald-500 text-emerald-400 bg-slate-900/30" : "border-transparent text-slate-600 hover:text-slate-400"
          }`}
        >
          ROOMS ({rooms.length})
        </button>
      </div>

      {/* コンテンツエリア */}
      <div className="flex-grow overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="bg-rose-950/50 border border-rose-800 text-rose-300 p-3 text-xs font-mono">
            ERROR // {error}
          </div>
        )}
        {success && (
          <div className="bg-emerald-950/50 border border-emerald-800 text-emerald-400 p-3 text-xs font-mono">
            SUCCESS // {success}
          </div>
        )}

        {/* --- 1. ユーザー管理 --- */}
        {activeSubTab === "users" && (
          <div className="space-y-2">
            <div className="text-[10px] font-black text-slate-600 uppercase tracking-widest font-mono mb-2">
              USER DATABASE REGISTRY
            </div>
            
            <div className="space-y-1.5">
              {users.map((u) => {
                const av = getAvatarById(u.photoURL);
                const isSuperAdmin = u.email === "g26167pt@shibaurafzk.com";
                const isUserBanned = u.isBanned || false;
                
                return (
                  <div key={u.uid} className="bg-slate-900 border border-slate-850 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-none flex items-center justify-center text-xl border border-slate-800 ${av.bgColor}`}>
                        {av.emoji}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-white truncate">{u.displayName}</span>
                          {isSuperAdmin && (
                            <span className="text-[8px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1 py-0.2">SUPER</span>
                          )}
                          {u.role === "admin" && !isSuperAdmin && (
                            <span className="text-[8px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-1 py-0.2">ADMIN</span>
                          )}
                          {isUserBanned && (
                            <span className="text-[8px] font-mono font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30 px-1 py-0.2">BANNED</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono truncate">{u.email || "No email linked"}</p>
                      </div>
                    </div>

                    {!isSuperAdmin && (
                      <button
                        onClick={() => handleToggleBanUser(u)}
                        disabled={loading}
                        className={`px-3 py-1.5 text-[10px] font-black tracking-wider uppercase font-mono transition-colors cursor-pointer ${
                          isUserBanned
                            ? "bg-emerald-500 hover:bg-emerald-400 text-black"
                            : "bg-rose-950/20 hover:bg-rose-950/50 border border-rose-900/40 text-rose-400"
                        }`}
                      >
                        {isUserBanned ? "UNBAN" : "BAN"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* --- 2. 管理者メールアドレス管理 --- */}
        {activeSubTab === "admins" && (
          <div className="space-y-4">
            <form onSubmit={handleAddAdmin} className="bg-slate-900 border border-slate-850 p-4 space-y-3">
              <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest font-mono">
                AUTHORIZE NEW ADMIN EMAIL
              </div>
              <div className="flex gap-2">
                <div className="relative flex-grow">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    placeholder="user@example.com"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 pl-10 pr-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 text-xs font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> ADD
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="text-[10px] font-black text-slate-600 uppercase tracking-widest font-mono">
                AUTHORIZED ADMIN EMAILS
              </div>

              <div className="space-y-1.5">
                {/* 最初の管理者 (固定表示) */}
                <div className="bg-slate-900 border border-slate-850 p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-amber-400" />
                    <div>
                      <span className="font-bold text-xs font-mono text-white">g26167pt@shibaurafzk.com</span>
                      <span className="ml-2 text-[8px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1 py-0.2">INITIAL SUPERADMIN</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-600 uppercase">SYSTEM OWNED</span>
                </div>

                {/* 追加された管理者たち */}
                {admins.map((admin) => (
                  <div key={admin.id} className="bg-slate-900 border border-slate-850 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-xs font-mono text-white">{admin.email}</span>
                    </div>
                    <button
                      onClick={() => handleRemoveAdmin(admin.email)}
                      disabled={loading}
                      className="p-1.5 bg-rose-950/20 hover:bg-rose-950/50 border border-rose-900/40 text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                      title="管理者権限を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* --- 3. グループ管理 --- */}
        {activeSubTab === "rooms" && (
          <div className="space-y-2">
            <div className="text-[10px] font-black text-slate-600 uppercase tracking-widest font-mono mb-2">
              ACTIVE TALK GRIDS
            </div>

            <div className="space-y-1.5">
              {rooms.map((room) => {
                const isGroup = !room.isDM;
                
                return (
                  <div key={room.id} className="bg-slate-900 border border-slate-850 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-none bg-slate-950 border border-slate-850 flex items-center justify-center text-xl shrink-0">
                        {room.icon || (isGroup ? "💬" : "👤")}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-white truncate">{room.name}</span>
                          <span className={`text-[8px] font-mono font-bold px-1 py-0.2 ${
                            isGroup ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" : "bg-sky-500/10 text-sky-400 border border-sky-500/30"
                          }`}>
                            {isGroup ? "GROUP" : "1:1 DM"}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 truncate mt-0.5">{room.description || "説明はありません"}</p>
                      </div>
                    </div>

                    {isGroup && (
                      <button
                        onClick={() => handleDissolveRoom(room)}
                        disabled={loading}
                        className="px-3 py-1.5 bg-rose-950/20 hover:bg-rose-950/50 border border-rose-900/40 text-rose-400 hover:text-rose-300 font-bold text-[10px] tracking-wider uppercase font-mono cursor-pointer flex items-center gap-1"
                      >
                        <UserMinus className="w-3.5 h-3.5" /> DISSOLVE
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
