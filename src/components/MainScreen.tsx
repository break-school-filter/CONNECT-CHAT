import React, { useState, useEffect } from "react";
import { auth, db } from "../firebase";
import { collection, query, onSnapshot, addDoc, setDoc, doc, updateDoc, orderBy, where, serverTimestamp } from "firebase/firestore";
import { PRESET_AVATARS, getAvatarById } from "../constants";
import { UserProfile, ChatRoom } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { 
  Users, MessageSquare, Settings as SettingsIcon, LogOut, Plus, 
  MessageCircle, Search, Edit2, Check, X, ShieldAlert, ChevronRight, UserMinus, HelpCircle
} from "lucide-react";
import ChatRoomView from "./ChatRoomView";
import AdminDashboard from "./AdminDashboard";

interface MainScreenProps {
  currentUserProfile: UserProfile;
  onLogout: () => void;
}

type TabType = "friends" | "chats" | "settings";

export default function MainScreen({ currentUserProfile, onLogout }: MainScreenProps) {
  const [activeTab, setActiveTab] = useState<TabType>("chats");
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  
  // 検索用クエリ
  const [searchQuery, setSearchQuery] = useState("");

  // 新規ルーム作成モーダル
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDesc, setNewRoomDesc] = useState("");
  const [newRoomIcon, setNewRoomIcon] = useState("💬");

  // プロフィール編集
  const [editName, setEditName] = useState(currentUserProfile.displayName);
  const [editStatus, setEditStatus] = useState(currentUserProfile.statusMessage);
  const [editAvatarId, setEditAvatarId] = useState(currentUserProfile.photoURL);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // 友だち詳細モーダル
  const [selectedFriend, setSelectedFriend] = useState<UserProfile | null>(null);

  // 1. 全ユーザーのリアルタイム取得
  useEffect(() => {
    const q = query(collection(db, "users"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const userList: UserProfile[] = [];
      snapshot.forEach((doc) => {
        const u = doc.data() as UserProfile;
        if (u.uid !== currentUserProfile.uid) {
          userList.push(u);
        }
      });
      setUsers(userList);
    });
    return () => unsubscribe();
  }, [currentUserProfile.uid]);

  // 2. トークルームのリアルタイム取得
  useEffect(() => {
    const q = query(collection(db, "rooms"), orderBy("lastMessageTime", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const roomList: ChatRoom[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        const room = { id: doc.id, ...data } as ChatRoom;
        
        // 個人トーク(DM)の場合は自分が入っているかフィルター
        if (room.isDM) {
          if (room.dmUsers && room.dmUsers.includes(currentUserProfile.uid)) {
            roomList.push(room);
          }
        } else {
          roomList.push(room);
        }
      });
      
      // デフォルト部屋が存在しない場合は自動作成
      if (roomList.length === 0 && snapshot.empty) {
        createDefaultRooms();
      }
      
      setRooms(roomList);
    });
    return () => unsubscribe();
  }, [currentUserProfile.uid]);

  // デフォルト部屋の作成
  const createDefaultRooms = async () => {
    try {
      await addDoc(collection(db, "rooms"), {
        name: "みんなの雑談室 🟢",
        description: "誰でも自由に会話できるメインルームです！",
        icon: "🍵",
        createdAt: new Date(),
        createdBy: "system",
        isDM: false,
        lastMessage: "トークルームが作成されました。会話を始めましょう！",
        lastMessageTime: new Date()
      });
      await addDoc(collection(db, "rooms"), {
        name: "趣味・ゲーム部屋 🎮",
        description: "ゲームや趣味の話題で盛り上がる部屋です。",
        icon: "🎮",
        createdAt: new Date(),
        createdBy: "system",
        isDM: false,
        lastMessage: "トークルームが作成されました。",
        lastMessageTime: new Date()
      });
    } catch (e) {
      console.error("デフォルト部屋の作成失敗: ", e);
    }
  };

  // 3. 自分で新しいグループルームを作成
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;

    try {
      const docRef = await addDoc(collection(db, "rooms"), {
        name: newRoomName.trim(),
        description: newRoomDesc.trim() || "説明はありません。",
        icon: newRoomIcon,
        createdAt: serverTimestamp(),
        createdBy: currentUserProfile.uid,
        isDM: false,
        lastMessage: "新しいトークルームが作成されました！",
        lastMessageTime: serverTimestamp()
      });

      setNewRoomName("");
      setNewRoomDesc("");
      setNewRoomIcon("💬");
      setShowCreateRoom(false);
      
      // 自動で新しく作った部屋に入る
      setSelectedRoom({
        id: docRef.id,
        name: newRoomName.trim(),
        description: newRoomDesc.trim(),
        icon: newRoomIcon,
        createdAt: new Date(),
        createdBy: currentUserProfile.uid,
        isDM: false
      });
    } catch (err) {
      console.error("部屋の作成に失敗しました:", err);
    }
  };

  // 4. 1対1トーク(DM)の開始・取得
  const handleStartDM = async (targetUser: UserProfile) => {
    setSelectedFriend(null); // モーダルを閉じる
    
    // DM用のユニークキー (小さいuid_大きいuid)
    const sortedUids = [currentUserProfile.uid, targetUser.uid].sort();
    const dmRoomId = `dm_${sortedUids[0]}_${sortedUids[1]}`;

    // 既にDM部屋が存在するか確認
    const existingRoom = rooms.find((r) => r.isDM && r.id === dmRoomId);
    
    if (existingRoom) {
      setSelectedRoom(existingRoom);
      return;
    }

    // 新しくDM部屋を作成
    try {
      const roomsRef = collection(db, "rooms");
      // ドキュメントIDを指定して作成するために、直接ドキュメントに書き込むことも可能ですが、
      // 既存のコレクションにカスタムIDでセットします
      await setDoc(doc(db, "rooms", dmRoomId), {
        name: targetUser.displayName, // 相手の名前（表示の際は適宜出し分け）
        description: `1対1のトーク (${currentUserProfile.displayName} と ${targetUser.displayName})`,
        icon: "🔒",
        createdAt: serverTimestamp(),
        createdBy: currentUserProfile.uid,
        isDM: true,
        dmUsers: [currentUserProfile.uid, targetUser.uid],
        lastMessage: "トークを開始しました",
        lastMessageTime: serverTimestamp()
      });

      const newDM: ChatRoom = {
        id: dmRoomId,
        name: targetUser.displayName,
        description: `1対1のトーク`,
        icon: "🔒",
        createdAt: new Date(),
        createdBy: currentUserProfile.uid,
        isDM: true,
        dmUsers: [currentUserProfile.uid, targetUser.uid]
      };

      setSelectedRoom(newDM);
    } catch (err) {
      console.error("DM開始失敗:", err);
    }
  };

  // 5. プロフィールの更新
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;

    try {
      const userRef = doc(db, "users", currentUserProfile.uid);
      await updateDoc(userRef, {
        displayName: editName.trim(),
        statusMessage: editStatus.trim(),
        photoURL: editAvatarId
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      setIsEditingProfile(false);
    } catch (err) {
      console.error("プロフィール更新失敗:", err);
    }
  };

  // アバター情報取得
  const myAvatar = getAvatarById(currentUserProfile.photoURL);

  // ユーザー・ルームの検索フィルタ
  const filteredUsers = users.filter((u) => 
    u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.statusMessage.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredRooms = rooms.filter((r) => {
    if (r.isDM) {
      // DMの場合は相手のユーザー名を表示名に合わせる
      const otherUid = r.dmUsers?.find((id) => id !== currentUserProfile.uid);
      const otherUser = users.find((u) => u.uid === otherUid);
      const nameToSearch = otherUser ? otherUser.displayName : r.name;
      return nameToSearch.toLowerCase().includes(searchQuery.toLowerCase());
    }
    return r.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <div className="h-screen w-full bg-[#0F172A] flex justify-center overflow-hidden font-sans">
      {/* メインのコンテナ（スマホ風のアスペクト） */}
      <div className="w-full max-w-md bg-slate-950 flex flex-col relative shadow-2xl h-full border-x border-slate-900">
        
        {/* チャット画面表示時はオーバーレイで表示 */}
        <AnimatePresence>
          {selectedRoom && (
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute inset-0 z-50 bg-[#0B1224]"
            >
              <ChatRoomView 
                room={selectedRoom} 
                currentUser={currentUserProfile}
                otherUsers={users}
                onBack={() => setSelectedRoom(null)} 
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* 管理者ダッシュボードオーバーレイ */}
        <AnimatePresence>
          {showAdminDashboard && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute inset-0 z-50 bg-[#0B1224]"
            >
              <AdminDashboard 
                onClose={() => setShowAdminDashboard(false)} 
                currentUserEmail={currentUserProfile.email || null} 
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- ヘッダー --- */}
        <div className="bg-slate-950 border-b border-slate-900 text-white pt-6 pb-4 px-5 flex flex-col gap-4 shrink-0">
          <div className="flex justify-between items-center">
            <h1 className="text-2xl font-black tracking-tight uppercase font-sans">
              {activeTab === "friends" && "FRIENDS"}
              {activeTab === "chats" && "CHATS"}
              {activeTab === "settings" && "SETTINGS"}
            </h1>
            
            <div className="flex items-center gap-2">
              {activeTab === "chats" && (
                <button 
                  onClick={() => setShowCreateRoom(true)}
                  className="p-2 bg-emerald-500 text-black hover:bg-emerald-400 rounded-none transition-colors cursor-pointer flex items-center justify-center"
                  title="新しいグループルーム"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
              <button 
                onClick={onLogout}
                className="p-2 border border-slate-800 hover:bg-rose-950/20 hover:border-rose-800 hover:text-rose-400 rounded-none transition-colors cursor-pointer text-slate-400"
                title="ログアウト"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 検索バー (友だち/トークタブのみ) */}
          {activeTab !== "settings" && (
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder={activeTab === "friends" ? "メンバーを検索" : "トークを検索"}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-900 border border-slate-850 focus:border-emerald-500 rounded-none pl-10 pr-8 py-2 text-xs text-white placeholder-slate-700 focus:outline-none transition-colors font-sans"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")} 
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* --- コンテンツエリア --- */}
        <div className="flex-grow overflow-y-auto bg-[#0A0F1D] relative">
          
          {/* --- 1. 友だちタブ --- */}
          {activeTab === "friends" && (
            <div className="space-y-4 p-4">
              {/* マイプロフィール */}
              <div className="p-4 flex items-center gap-4 bg-slate-900 border border-slate-850">
                <div className={`w-14 h-14 rounded-none flex items-center justify-center text-3xl border border-slate-800 ${myAvatar.bgColor}`}>
                  {myAvatar.emoji}
                </div>
                <div className="flex-grow min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-base truncate">{currentUserProfile.displayName}</span>
                    <span className="bg-emerald-500/10 text-emerald-400 font-mono font-bold text-[9px] px-1.5 py-0.5 border border-emerald-500/20 uppercase tracking-wider">ME</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-1">{currentUserProfile.statusMessage}</p>
                </div>
                <button 
                  onClick={() => setActiveTab("settings")}
                  className="text-xs text-emerald-400 font-bold hover:underline"
                >
                  編集
                </button>
              </div>

              {/* 友だちリスト */}
              <div className="space-y-2">
                <div className="px-1 text-[10px] font-black text-slate-600 uppercase tracking-widest font-mono">
                  ONLINE USERS ({filteredUsers.length})
                </div>

                {filteredUsers.length === 0 ? (
                  <div className="p-12 text-center text-slate-600 text-xs border border-dashed border-slate-850">
                    メンバーが見つかりません
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredUsers.map((user) => {
                      const av = getAvatarById(user.photoURL);
                      return (
                        <div 
                          key={user.uid}
                          onClick={() => setSelectedFriend(user)}
                          className="p-4 flex items-center gap-4 bg-slate-900 border border-slate-850 hover:border-slate-700 transition-colors cursor-pointer"
                        >
                          <div className={`w-12 h-12 rounded-none flex items-center justify-center text-2xl border border-slate-800 shrink-0 ${av.bgColor}`}>
                            {av.emoji}
                          </div>
                          <div className="flex-grow min-w-0">
                            <span className="font-bold text-white text-sm truncate block">{user.displayName}</span>
                            <p className="text-xs text-slate-500 truncate mt-1">{user.statusMessage || "メッセージはありません"}</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-600" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* --- 2. トークタブ --- */}
          {activeTab === "chats" && (
            <div className="p-4 space-y-2">
              <div className="px-1 text-[10px] font-black text-slate-600 uppercase tracking-widest font-mono mb-2">
                ACTIVE GRIDS
              </div>

              {filteredRooms.length === 0 ? (
                <div className="p-12 text-center text-slate-600 text-xs flex flex-col items-center justify-center gap-3 border border-dashed border-slate-850">
                  <MessageCircle className="w-8 h-8 text-slate-700" />
                  <span>トークルームがありません。<br />新しいトークルームを作成するか、友だちからDMを開始しましょう！</span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredRooms.map((room) => {
                    let displayName = room.name;
                    let emoji = room.icon;
                    let bgStyle = "bg-emerald-500/10 border-emerald-500/20";
                    
                    // DM(1対1)の場合は相手のアバターと名前を表示
                    if (room.isDM) {
                      const otherUid = room.dmUsers?.find((id) => id !== currentUserProfile.uid);
                      const otherUser = users.find((u) => u.uid === otherUid);
                      if (otherUser) {
                        displayName = otherUser.displayName;
                        const av = getAvatarById(otherUser.photoURL);
                        emoji = av.emoji;
                        bgStyle = av.bgColor;
                      } else {
                        displayName = "退会したユーザー";
                        emoji = "👤";
                        bgStyle = "bg-slate-900 border-slate-850";
                      }
                    }

                    // 時刻フォーマット
                    let timeStr = "";
                    if (room.lastMessageTime) {
                      const t = room.lastMessageTime.toDate ? room.lastMessageTime.toDate() : new Date(room.lastMessageTime);
                      timeStr = t.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
                    }

                    return (
                      <div
                        key={room.id}
                        onClick={() => setSelectedRoom(room)}
                        className="p-4 flex items-center gap-4 bg-slate-900 border border-slate-850 hover:border-slate-700 transition-colors cursor-pointer"
                      >
                        <div className={`w-12 h-12 rounded-none flex items-center justify-center text-2xl border border-slate-850 shrink-0 ${bgStyle}`}>
                          {emoji}
                        </div>
                        <div className="flex-grow min-w-0">
                          <div className="flex justify-between items-baseline">
                            <span className="font-bold text-white text-sm truncate mr-2">{displayName}</span>
                            <span className="text-[10px] text-slate-500 font-mono">{timeStr}</span>
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <p className="text-xs text-slate-400 truncate pr-4">
                              {room.lastMessage || "メッセージはありません"}
                            </p>
                            {room.isDM && (
                              <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono font-bold px-1 py-0.5 tracking-wider">1:1</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* --- 3. 設定タブ --- */}
          {activeTab === "settings" && (
            <div className="p-4 space-y-4">
              {/* プロフィールプレビューと編集 */}
              <div className="bg-slate-900 border border-slate-850 p-4">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-850">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest font-mono">PROFILE PRESETS</h3>
                  {!isEditingProfile && (
                    <button 
                      onClick={() => {
                        setEditName(currentUserProfile.displayName);
                        setEditStatus(currentUserProfile.statusMessage);
                        setEditAvatarId(currentUserProfile.photoURL);
                        setIsEditingProfile(true);
                      }}
                      className="text-xs text-emerald-400 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> EDIT
                    </button>
                  )}
                </div>

                {saveSuccess && (
                  <div className="bg-emerald-950/40 border border-emerald-800 text-emerald-400 px-3 py-2 text-xs font-mono mb-4 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" /> PROFILE UPDATED SUCCESSFULLY.
                  </div>
                )}

                {isEditingProfile ? (
                  <form onSubmit={handleUpdateProfile} className="space-y-4">
                    {/* アバター選択 */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest">AVATAR PRESET</span>
                      <div className="grid grid-cols-5 gap-1.5 max-h-32 overflow-y-auto p-2 border border-slate-800 bg-slate-950">
                        {PRESET_AVATARS.map((avatar) => (
                          <button
                            key={avatar.id}
                            type="button"
                            onClick={() => setEditAvatarId(avatar.id)}
                            className={`aspect-square flex flex-col items-center justify-center border transition-all cursor-pointer ${
                              editAvatarId === avatar.id
                                ? "border-emerald-500 bg-emerald-500/10"
                                : "border-slate-900 bg-slate-950 hover:border-slate-800"
                            }`}
                          >
                            <span className="text-2xl">{avatar.emoji}</span>
                            <span className="text-[8px] text-slate-500 mt-1 truncate w-full text-center tracking-tighter">{avatar.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 名前 */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest">USER NAME</span>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={15}
                        className="w-full bg-slate-950 border border-slate-850 focus:border-emerald-500 px-3 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>

                    {/* ステータスメッセージ */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest">STATUS MESSAGE</span>
                      <input
                        type="text"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                        maxLength={30}
                        className="w-full bg-slate-950 border border-slate-850 focus:border-emerald-500 px-3 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingProfile(false)}
                        className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-900 border border-slate-850 text-slate-400 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        CANCEL
                      </button>
                      <button
                        type="submit"
                        className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        SAVE CHANGES
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center gap-4">
                    <div className={`w-16 h-16 rounded-none flex items-center justify-center text-4xl border border-slate-800 ${myAvatar.bgColor}`}>
                      {myAvatar.emoji}
                    </div>
                    <div>
                      <span className="font-bold text-white text-base block">{currentUserProfile.displayName}</span>
                      <p className="text-xs text-slate-500 mt-1.5">{currentUserProfile.statusMessage || "ひとことが設定されていません"}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* 管理者ダッシュボード */}
              {currentUserProfile.role === "admin" && (
                <div className="bg-slate-900 border border-emerald-500/30 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-emerald-400" />
                    <h3 className="font-black text-emerald-400 uppercase tracking-widest text-[10px] font-mono">ADMIN SYSTEM CONTROL</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    管理者特権アクセスが有効です。ユーザーのBAN・解除、管理者の新規追加、グループトークルームの強制解散が行えます。
                  </p>
                  <button
                    onClick={() => setShowAdminDashboard(true)}
                    className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    OPEN ADMIN DASHBOARD
                  </button>
                </div>
              )}

              {/* アプリ情報 */}
              <div className="bg-slate-900 border border-slate-850 p-4 text-xs space-y-3">
                <h3 className="font-black text-slate-500 uppercase tracking-widest text-[10px] font-mono">INFRASTRUCTURE</h3>
                <div className="flex items-start gap-2 text-slate-400 leading-relaxed">
                  <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    このアプリは、セキュアな分散インフラストラクチャの上に構築された、LINE風のリアルタイム対話インターフェイスです。Firestoreによる低遅延同期が、安全なチャットのやり取りを保証します。
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-850 flex justify-between text-slate-500 text-[10px] font-mono">
                  <span>ENVIRONMENT</span>
                  <span className="text-emerald-400">FIRESTORE SECURITY_V1</span>
                </div>
              </div>

              {/* ログアウト */}
              <button 
                onClick={onLogout}
                className="w-full py-3 bg-rose-950/20 hover:bg-rose-950/40 text-rose-400 border border-rose-900/40 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-4 h-4" /> DISCONNECT ACCOUNT
              </button>
            </div>
          )}

        </div>

        {/* --- 下部ナビゲーションバー --- */}
        <div className="bg-slate-950 border-t border-slate-900 px-6 py-4 flex justify-between items-center shrink-0">
          <button 
            onClick={() => setActiveTab("friends")}
            className={`flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${activeTab === "friends" ? "text-emerald-400" : "text-slate-600 hover:text-slate-400"}`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[9px] font-black uppercase tracking-widest">FRIENDS</span>
          </button>

          <button 
            onClick={() => setActiveTab("chats")}
            className={`flex flex-col items-center gap-1.5 cursor-pointer transition-colors relative ${activeTab === "chats" ? "text-emerald-400" : "text-slate-600 hover:text-slate-400"}`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[9px] font-black uppercase tracking-widest">CHATS</span>
          </button>

          <button 
            onClick={() => setActiveTab("settings")}
            className={`flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${activeTab === "settings" ? "text-emerald-400" : "text-slate-600 hover:text-slate-400"}`}
          >
            <SettingsIcon className="w-5 h-5" />
            <span className="text-[9px] font-black uppercase tracking-widest">SETTINGS</span>
          </button>
        </div>

        {/* --- 新規グループトーク作成モーダル --- */}
        <AnimatePresence>
          {showCreateRoom && (
            <div className="absolute inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-sm bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden"
              >
                <div className="bg-slate-950 px-4 py-3.5 text-white flex justify-between items-center border-b border-slate-850">
                  <span className="font-bold text-xs uppercase tracking-widest font-mono">CREATE GRID ROOM</span>
                  <button onClick={() => setShowCreateRoom(false)} className="hover:bg-slate-800 p-1 cursor-pointer">
                    <X className="w-4 h-4 text-slate-500 hover:text-white" />
                  </button>
                </div>

                <form onSubmit={handleCreateRoom} className="p-4 space-y-4">
                  {/* アイコン（絵文字） */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">AVATAR LOGO</label>
                    <div className="grid grid-cols-6 gap-1.5">
                      {["💬", "🍵", "🎮", "🍔", "⚽", "🎶", "🎉", "🔥", "🐱", "🚀", "📢", "🎒"].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => setNewRoomIcon(emoji)}
                          className={`py-2 text-lg border transition-all cursor-pointer ${
                            newRoomIcon === emoji ? "border-emerald-500 bg-emerald-500/10" : "border-slate-800 bg-slate-950 hover:border-slate-700 text-white"
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* トーク名 */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">ROOM TITLE</label>
                    <input
                      type="text"
                      placeholder="例: サッカー雑談部屋 ⚽"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      maxLength={20}
                      className="w-full bg-slate-950 border border-slate-850 focus:border-emerald-500 px-3 py-2 text-xs text-white placeholder-slate-700 focus:outline-none"
                    />
                  </div>

                  {/* 説明 */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">DESCRIPTION (OPTIONAL)</label>
                    <textarea
                      placeholder="ルームの簡単な説明"
                      value={newRoomDesc}
                      onChange={(e) => setNewRoomDesc(e.target.value)}
                      maxLength={60}
                      className="w-full bg-slate-950 border border-slate-850 focus:border-emerald-500 px-3 py-2 text-xs text-white placeholder-slate-700 focus:outline-none h-16 resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-500 text-black font-black text-xs uppercase tracking-widest transition-colors cursor-pointer"
                  >
                    DEPLOY ROOM & CHAT
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* --- 友だち詳細モーダル --- */}
        <AnimatePresence>
          {selectedFriend && (
            <div className="absolute inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="w-full max-w-xs bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-center relative"
              >
                <button 
                  onClick={() => setSelectedFriend(null)} 
                  className="absolute right-3.5 top-3.5 text-slate-500 hover:text-white bg-slate-950/55 p-1 cursor-pointer z-10 border border-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* 友だちカードヘッダー (ダークな雰囲気) */}
                <div className="bg-gradient-to-b from-emerald-950/40 to-[#0A0F1D] h-20 relative">
                </div>

                {/* プロフィール詳細 */}
                <div className="px-5 pb-6 pt-0 -mt-10 relative flex flex-col items-center">
                  <div className={`w-20 h-20 rounded-none flex items-center justify-center text-5xl border-2 border-slate-800 bg-slate-900 shadow-md ${getAvatarById(selectedFriend.photoURL).bgColor}`}>
                    {getAvatarById(selectedFriend.photoURL).emoji}
                  </div>
                  
                  <h3 className="font-bold text-white text-base mt-3">{selectedFriend.displayName}</h3>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                    <span className="text-[10px] text-emerald-400 font-mono tracking-wider">ONLINE</span>
                  </div>
                  
                  <div className="w-full bg-slate-950 border border-slate-850 rounded-none p-3.5 my-4 text-xs text-slate-400">
                    <span className="block text-[9px] font-bold text-slate-600 text-left uppercase mb-1.5 tracking-wider font-mono">STATUS MESSAGE</span>
                    <p className="text-left leading-relaxed text-slate-300">
                      {selectedFriend.statusMessage || "ひとことは設定されていません。"}
                    </p>
                  </div>

                  <button
                    onClick={() => handleStartDM(selectedFriend)}
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-black" /> START DIRECT LINK
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
