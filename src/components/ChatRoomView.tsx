import React, { useState, useEffect, useRef } from "react";
import { db } from "../firebase";
import { 
  collection, query, onSnapshot, addDoc, doc, updateDoc, deleteDoc,
  orderBy, serverTimestamp, writeBatch, limit, getDocs, where 
} from "firebase/firestore";
import { UserProfile, ChatRoom, ChatMessage } from "../types";
import { PRESET_STAMPS, getAvatarById, getStampById } from "../constants";
import { 
  ChevronLeft, Send, Smile, Paperclip, Image as ImageIcon, Check, Info, Users, ShieldAlert, Sparkles, Trash2,
  Mic, Square, Play, Pause, Camera, Video as VideoIcon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

function VoicePlayer({ src, isMe }: { src: string; isMe: boolean }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;
    audio.onended = () => setPlaying(false);
    return () => {
      audio.pause();
    };
  }, [src]);

  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  };

  return (
    <div className="flex items-center gap-2.5 font-mono py-1">
      <button 
        type="button"
        onClick={toggle}
        className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
          isMe 
            ? "border-black bg-black text-emerald-400 hover:bg-zinc-900" 
            : "border-slate-800 bg-slate-950 text-emerald-400 hover:bg-slate-900"
        }`}
      >
        {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
      </button>
      <div className="flex flex-col">
        <span className={`text-[8px] uppercase tracking-widest font-black ${isMe ? "text-zinc-900" : "text-emerald-400"}`}>VOICE MEMO</span>
        <span className={`text-[7px] ${isMe ? "text-zinc-700" : "text-slate-500"}`}>CLICK TO PLAY</span>
      </div>
    </div>
  );
}

interface ChatRoomViewProps {
  room: ChatRoom;
  currentUser: UserProfile;
  otherUsers: UserProfile[]; // DMや送信者の名前を特定するために必要
  onBack: () => void;
}

export default function ChatRoomView({ room, currentUser, otherUsers, onBack }: ChatRoomViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [showStampPanel, setShowStampPanel] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // --- 音声録音用の状態 ---
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<any>(null);

  // --- カスタムスタンプ用の状態 ---
  const [customStamps, setCustomStamps] = useState<any[]>([]);
  const [stampTab, setStampTab] = useState<"preset" | "custom" | "create">("preset");
  const [customStampEmoji, setCustomStampEmoji] = useState("✨");
  const [customStampText, setCustomStampText] = useState("");
  const [customStampBg, setCustomStampBg] = useState("bg-purple-600");
  const [customStampTextColor, setCustomStampTextColor] = useState("text-white");
  const [customStampError, setCustomStampError] = useState("");
  const [uploadError, setUploadError] = useState("");

  // ファイル入力用の参照
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // リアルタイムにユーザーのカスタムスタンプをロード
  useEffect(() => {
    const q = query(collection(db, "customStamps"), where("uid", "==", currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const stamps: any[] = [];
      snapshot.forEach((docSnap) => {
        stamps.push({ id: docSnap.id, ...docSnap.data() });
      });
      setCustomStamps(stamps);
    });
    return () => unsubscribe();
  }, [currentUser.uid]);

  // 音声録音時間タイマー
  useEffect(() => {
    if (isRecording) {
      setRecordingTime(0);
      recordIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } else {
      if (recordIntervalRef.current) {
        clearInterval(recordIntervalRef.current);
        recordIntervalRef.current = null;
      }
    }
    return () => {
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    };
  }, [isRecording]);

  // 音声メッセージの録音開始
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        
        // BlobをBase64に変換
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64Audio = reader.result as string;
          
          try {
            // メッセージ送信
            const messagesRef = collection(db, "rooms", room.id, "messages");
            await addDoc(messagesRef, {
              text: "[音声メッセージ]",
              senderId: currentUser.uid,
              senderName: currentUser.displayName,
              senderPhoto: currentUser.photoURL,
              createdAt: serverTimestamp(),
              readBy: [currentUser.uid],
              mediaType: "voice",
              mediaUrl: base64Audio
            });

            // 部屋の最新ステータス更新
            const roomRef = doc(db, "rooms", room.id);
            await updateDoc(roomRef, {
              lastMessage: "🔊 音声メッセージを受信しました",
              lastMessageTime: serverTimestamp(),
              lastSenderId: currentUser.uid
            });
          } catch (err) {
            console.error("音声メッセージの保存失敗:", err);
          }
        };

        // トラックのクローズ
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("録音開始に失敗しました:", err);
      alert("マイクへのアクセス許可、またはマイクが接続されているか確認してください。");
    }
  };

  // 音声録音停止＆自動送信
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // 録音キャンセルの場合
  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      // 停止させて、ondataavailableの書き込みを防ぐためにrefをクリア
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      // トラック終了
      const stream = mediaRecorderRef.current.stream;
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
    }
  };

  // メディアファイル(画像・動画)の選択＆アップロード
  const handleMediaSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError("");

    // サイズチェック: Base64にエンコードするため、Firestore制限（1MB）を考慮して550KB以下を推奨
    if (file.size > 550 * 1024) {
      setUploadError("画像・動画ファイルサイズは最大550KB以下に制限されています。高解像度画像や長い動画は送信できません。");
      return;
    }

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    
    if (!isImage && !isVideo) {
      setUploadError("画像ファイルか動画ファイルを選択してください。");
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onloadend = async () => {
      const base64Data = reader.result as string;
      const mediaType = isImage ? "image" : "video";

      try {
        const messagesRef = collection(db, "rooms", room.id, "messages");
        await addDoc(messagesRef, {
          text: isImage ? "[画像]" : "[動画]",
          senderId: currentUser.uid,
          senderName: currentUser.displayName,
          senderPhoto: currentUser.photoURL,
          createdAt: serverTimestamp(),
          readBy: [currentUser.uid],
          mediaType: mediaType,
          mediaUrl: base64Data
        });

        // 最新ステータス更新
        const roomRef = doc(db, "rooms", room.id);
        await updateDoc(roomRef, {
          lastMessage: isImage ? "🖼️ 画像を送信しました" : "🎥 動画を送信しました",
          lastMessageTime: serverTimestamp(),
          lastSenderId: currentUser.uid
        });
      } catch (err) {
        console.error("メディア送信失敗:", err);
        setUploadError("アップロード中にエラーが発生しました。");
      }
    };
  };

  // カスタムスタンプの作成
  const handleCreateCustomStamp = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomStampError("");

    if (!customStampEmoji.trim()) {
      setCustomStampError("絵文字/アイコンを入力してください。");
      return;
    }
    if (!customStampText.trim()) {
      setCustomStampError("スタンプの文言を入力してください。");
      return;
    }

    try {
      await addDoc(collection(db, "customStamps"), {
        uid: currentUser.uid,
        emoji: customStampEmoji.trim(),
        text: customStampText.trim(),
        bgColor: customStampBg,
        textColor: customStampTextColor,
        createdAt: serverTimestamp()
      });

      // リセット
      setCustomStampEmoji("✨");
      setCustomStampText("");
      setStampTab("custom"); // カスタムスタンプ一覧に切り替え
    } catch (err) {
      console.error("スタンプ作成失敗:", err);
      setCustomStampError("スタンプの保存に失敗しました。");
    }
  };

  // カスタムスタンプ送信
  const handleSendCustomStamp = async (emoji: string, text: string, bg: string, textCol: string) => {
    setShowStampPanel(false);

    try {
      const messagesRef = collection(db, "rooms", room.id, "messages");
      await addDoc(messagesRef, {
        text: `[スタンプ] ${text}`,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderPhoto: currentUser.photoURL,
        createdAt: serverTimestamp(),
        readBy: [currentUser.uid],
        stamp: "custom_stamp_marker", // カスタムスタンプ用のダミーIDかフラグ
        // カスタムスタンプ情報を直接メッセージに持たせることで他のユーザーでも完璧に再現！
        stampEmoji: emoji,
        stampText: text,
        stampBgColor: bg,
        stampTextColor: textCol
      });

      // 部屋の最新ステータス更新
      const roomRef = doc(db, "rooms", room.id);
      await updateDoc(roomRef, {
        lastMessage: `スタンプを送信しました (${text})`,
        lastMessageTime: serverTimestamp(),
        lastSenderId: currentUser.uid
      });
    } catch (err) {
      console.error("カスタムスタンプ送信エラー:", err);
    }
  };

  // 管理者によるメッセージ削除
  const handleDeleteMessage = async (messageId: string) => {
    if (!window.confirm("このメッセージを通知なしで削除しますか？")) {
      return;
    }
    try {
      await deleteDoc(doc(db, "rooms", room.id, "messages", messageId));
    } catch (err) {
      console.error("メッセージの削除に失敗しました:", err);
    }
  };

  // トーク相手のプロフィール（1:1トークの場合）
  const [otherUser, setOtherUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (room.isDM) {
      const otherUid = room.dmUsers?.find((id) => id !== currentUser.uid);
      const user = otherUsers.find((u) => u.uid === otherUid);
      if (user) {
        setOtherUser(user);
      }
    }
  }, [room, otherUsers, currentUser.uid]);

  // 1. メッセージ一覧のリアルタイム購読
  useEffect(() => {
    const messagesRef = collection(db, "rooms", room.id, "messages");
    const q = query(messagesRef, orderBy("createdAt", "asc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgList: ChatMessage[] = [];
      snapshot.forEach((doc) => {
        msgList.push({ id: doc.id, ...doc.data() } as ChatMessage);
      });
      setMessages(msgList);

      // 自動で既読をつける
      markMessagesAsRead(msgList);
    });

    return () => unsubscribe();
  }, [room.id]);

  // 2. 自分が読んだメッセージを既読（readByに追加）にする
  const markMessagesAsRead = async (msgList: ChatMessage[]) => {
    const batch = writeBatch(db);
    let hasUpdates = false;

    msgList.forEach((msg) => {
      if (msg.senderId !== currentUser.uid && (!msg.readBy || !msg.readBy.includes(currentUser.uid))) {
        const msgDocRef = doc(db, "rooms", room.id, "messages", msg.id);
        const currentReadBy = msg.readBy || [];
        batch.update(msgDocRef, {
          readBy: [...currentReadBy, currentUser.uid]
        });
        hasUpdates = true;
      }
    });

    if (hasUpdates) {
      try {
        await batch.commit();
      } catch (err) {
        console.error("既読マークの更新失敗:", err);
      }
    }
  };

  // メッセージのスクロール追従
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 3. テキストメッセージ送信
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText.trim();
    setInputText("");
    setShowStampPanel(false);

    try {
      // メッセージの追加
      const messagesRef = collection(db, "rooms", room.id, "messages");
      await addDoc(messagesRef, {
        text: textToSend,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderPhoto: currentUser.photoURL,
        createdAt: serverTimestamp(),
        readBy: [currentUser.uid]
      });

      // 部屋の最新ステータス更新
      const roomRef = doc(db, "rooms", room.id);
      await updateDoc(roomRef, {
        lastMessage: textToSend,
        lastMessageTime: serverTimestamp(),
        lastSenderId: currentUser.uid
      });
    } catch (err) {
      console.error("メッセージ送信エラー:", err);
    }
  };

  // 4. スタンプ送信
  const handleSendStamp = async (stampId: string, stampText: string) => {
    setShowStampPanel(false);

    try {
      // メッセージにstamp属性をつけて追加
      const messagesRef = collection(db, "rooms", room.id, "messages");
      await addDoc(messagesRef, {
        text: `[スタンプ] ${stampText}`,
        stamp: stampId,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderPhoto: currentUser.photoURL,
        createdAt: serverTimestamp(),
        readBy: [currentUser.uid]
      });

      // 部屋の最新ステータス更新
      const roomRef = doc(db, "rooms", room.id);
      await updateDoc(roomRef, {
        lastMessage: `スタンプを送信しました (${stampText})`,
        lastMessageTime: serverTimestamp(),
        lastSenderId: currentUser.uid
      });
    } catch (err) {
      console.error("スタンプ送信エラー:", err);
    }
  };

  // チャット部屋のタイトル・アバター設定
  let roomName = room.name;
  let roomAvatar = room.icon;
  let avatarBg = "bg-green-100 border-green-200";

  if (room.isDM && otherUser) {
    roomName = otherUser.displayName;
    const av = getAvatarById(otherUser.photoURL);
    roomAvatar = av.emoji;
    avatarBg = av.bgColor;
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#0A0F1D] font-sans">
      
      {/* --- チャットヘッダー --- */}
      <div className="bg-slate-950 text-white border-b border-slate-900 shrink-0 px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button 
            onClick={onBack}
            className="p-1 border border-slate-900 hover:bg-slate-900 rounded-none transition-colors cursor-pointer text-slate-400 hover:text-white shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          
          <div className={`w-10 h-10 rounded-none flex items-center justify-center text-xl border border-slate-800 shrink-0 ${avatarBg}`}>
            {roomAvatar}
          </div>
 
          <div className="min-w-0">
            <h2 className="font-bold text-sm truncate text-white uppercase tracking-wider">{roomName}</h2>
            <p className="text-[9px] text-slate-500 truncate mt-0.5 tracking-widest font-mono">
              {room.isDM ? "1:1 SECURE DIRECT LINK" : (room.description || "GROUP CHAT GRID").toUpperCase()}
            </p>
          </div>
        </div>

        {!room.isDM && (
          <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-none text-[9px] font-bold uppercase tracking-wider font-mono shrink-0">
            <Users className="w-3.5 h-3.5" />
            <span>GLOBAL GRID</span>
          </div>
        )}
      </div>

      {/* --- メッセージ表示エリア --- */}
      <div className="flex-grow overflow-y-auto px-4 py-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs gap-3 pt-12">
            <Info className="w-8 h-8 text-slate-700" />
            <p className="text-center font-mono text-[10px] tracking-widest uppercase">
              NO MESSAGES DEPLOYED YET.<br />
              <span className="text-emerald-400/60 font-sans normal-case text-xs">最初のメッセージを送信しましょう！</span>
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === currentUser.uid;
            
            // アバターの設定
            const senderAv = getAvatarById(msg.senderPhoto);
 
            // 送信時刻の整形
            let timeStr = "";
            if (msg.createdAt) {
              const date = msg.createdAt.toDate ? msg.createdAt.toDate() : new Date(msg.createdAt);
              timeStr = date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
            }
 
            // 既読の表示（1対1DMの場合は、相手が読めば「既読」、グループチャットなら、送信者以外で既読にした機関数を割り出せるが、
            // LINEらしく「既読」とシンプルに表示する。もし他のユーザーが読めば `readBy` の数が2（自分と相手など）以上になる）
            let isRead = false;
            let readCount = 0;
            if (msg.readBy) {
              // 自分以外の人間が読んでいるか
              const readersExceptMe = msg.readBy.filter(uid => uid !== msg.senderId);
              isRead = readersExceptMe.length > 0;
              readCount = readersExceptMe.length;
            }
 
            // スタンプ情報がある場合
            const stamp = msg.stamp ? getStampById(msg.stamp) : undefined;
 
            return (
              <div 
                key={msg.id} 
                className={`flex items-start gap-3 ${isMe ? "flex-row-reverse" : "flex-row"}`}
              >
                {/* 相手からのメッセージのみアバターを表示 */}
                {!isMe && (
                  <div className={`w-10 h-10 rounded-none flex items-center justify-center text-xl border border-slate-800 shrink-0 ${senderAv.bgColor}`}>
                    {senderAv.emoji}
                  </div>
                )}
 
                <div className={`flex flex-col max-w-[75%] ${isMe ? "items-end" : "items-start"}`}>
                  {/* 相手からのメッセージのみ上に名前を表示 */}
                  {!isMe && (
                    <span className="text-[10px] text-slate-400 font-bold mb-1 ml-0.5 tracking-wide">
                      {msg.senderName}
                    </span>
                  )}
 
                  {/* メッセージ本体と時刻等のラッパー */}
                  <div className={`flex items-end gap-2 ${isMe ? "flex-row-reverse" : "flex-row"}`}>
                    
                    {/* メッセージ吹き出し もしくは スタンプカード */}
                    {msg.stamp === "custom_stamp_marker" ? (
                      <motion.div 
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className={`rounded-none p-4 flex flex-col items-center justify-center gap-2 min-w-36 ${msg.stampBgColor || "bg-purple-600"} border border-white/10`}
                      >
                        <span className="text-4xl filter drop-shadow-sm">{msg.stampEmoji || "✨"}</span>
                        <span className={`text-[9px] font-black tracking-widest uppercase ${msg.stampTextColor || "text-white"}`}>
                          {msg.stampText || "STAMP"}
                        </span>
                      </motion.div>
                    ) : stamp ? (
                      <motion.div 
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className={`rounded-none p-4 flex flex-col items-center justify-center gap-2 min-w-36 ${stamp.bgColor} border border-white/10`}
                      >
                        <span className="text-4xl filter drop-shadow-sm">{stamp.emoji}</span>
                        <span className={`text-[9px] font-black tracking-widest uppercase ${stamp.textColor}`}>
                          {stamp.text}
                        </span>
                      </motion.div>
                    ) : msg.mediaType === "image" ? (
                      <div className="relative border border-slate-800 bg-slate-950 overflow-hidden max-w-[200px] hover:border-slate-700 transition-all">
                        <img 
                          src={msg.mediaUrl} 
                          alt="Send Media" 
                          referrerPolicy="no-referrer"
                          className="max-h-48 w-full object-cover" 
                        />
                      </div>
                    ) : msg.mediaType === "video" ? (
                      <div className="relative border border-slate-800 bg-slate-950 overflow-hidden max-w-[200px]">
                        <video 
                          src={msg.mediaUrl} 
                          controls 
                          className="max-h-48 w-full object-cover" 
                        />
                      </div>
                    ) : msg.mediaType === "voice" ? (
                      <div className={`rounded-none px-4 py-2 text-xs border ${
                        isMe 
                          ? "bg-emerald-500 text-black border-emerald-600 font-medium" 
                          : "bg-slate-900 text-slate-100 border-slate-850"
                      }`}>
                        <VoicePlayer src={msg.mediaUrl!} isMe={isMe} />
                      </div>
                    ) : (
                      <div 
                        className={`rounded-none px-4 py-2.5 text-xs break-all leading-relaxed whitespace-pre-wrap border ${
                          isMe 
                            ? "bg-emerald-500 text-black border-emerald-600 font-medium" 
                            : "bg-slate-900 text-slate-100 border-slate-850"
                        }`}
                      >
                        {msg.text}
                      </div>
                    )}
 
                    {/* 時刻 ＋ 既読表示 */}
                    <div className="flex flex-col items-end gap-0.5 shrink-0 text-[9px] font-mono select-none">
                      {isMe && isRead && (
                        <span className="text-emerald-400 font-bold uppercase tracking-widest">
                          READ {readCount > 1 && `(${readCount})`}
                        </span>
                      )}
                      <span className="text-slate-600 scale-90">{timeStr}</span>
                    </div>

                    {/* 管理者専用：メッセージ削除ボタン */}
                    {currentUser.role === "admin" && (
                      <button
                        onClick={() => handleDeleteMessage(msg.id)}
                        className="p-1 text-slate-600 hover:text-rose-400 hover:bg-slate-900 border border-transparent hover:border-slate-850/50 rounded-none transition-all cursor-pointer shrink-0"
                        title="メッセージを削除"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
 
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>
      <AnimatePresence>
        {showStampPanel && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-slate-950 border-t border-slate-900 shrink-0"
          >
            <div className="p-4">
              {/* タブバー */}
              <div className="flex border-b border-slate-900 mb-3 text-xs font-mono font-bold tracking-wider">
                <button
                  type="button"
                  onClick={() => setStampTab("preset")}
                  className={`px-3 py-1.5 border-b-2 transition-all ${stampTab === "preset" ? "border-emerald-500 text-emerald-400 bg-slate-900" : "border-transparent text-slate-500 hover:text-white"}`}
                >
                  PRESET
                </button>
                <button
                  type="button"
                  onClick={() => setStampTab("custom")}
                  className={`px-3 py-1.5 border-b-2 transition-all flex items-center gap-1.5 ${stampTab === "custom" ? "border-emerald-500 text-emerald-400 bg-slate-900" : "border-transparent text-slate-500 hover:text-white"}`}
                >
                  MY STAMPS ({customStamps.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStampTab("create")}
                  className={`px-3 py-1.5 border-b-2 transition-all flex items-center gap-1 ${stampTab === "create" ? "border-emerald-500 text-emerald-400 bg-slate-900" : "border-transparent text-slate-500 hover:text-white"}`}
                >
                  ➕ CREATE
                </button>
                <div className="flex-grow" />
                <button 
                  type="button"
                  onClick={() => setShowStampPanel(false)}
                  className="text-slate-500 hover:text-white text-xs px-2"
                >
                  CLOSE
                </button>
              </div>

              {/* 1. プリセットスタンプリスト */}
              {stampTab === "preset" && (
                <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1.5 bg-slate-900/50 border border-slate-900">
                  {PRESET_STAMPS.map((stamp) => (
                    <button
                      key={stamp.id}
                      type="button"
                      onClick={() => handleSendStamp(stamp.id, stamp.text)}
                      className={`p-2 rounded-none flex flex-col items-center justify-center border border-white/5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${stamp.bgColor}`}
                    >
                      <span className="text-3xl">{stamp.emoji}</span>
                      <span className={`text-[8px] font-black truncate w-full text-center mt-1 uppercase tracking-wider ${stamp.textColor}`}>
                        {stamp.text}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* 2. マイスタンプリスト */}
              {stampTab === "custom" && (
                <>
                  {customStamps.length === 0 ? (
                    <div className="p-8 text-center text-slate-600 text-xs border border-dashed border-slate-900 font-mono">
                      CUSTOM STAMPS NOT FOUND.<br />
                      <button 
                        type="button"
                        onClick={() => setStampTab("create")} 
                        className="text-emerald-400 hover:underline mt-2 font-sans text-xs font-bold"
                      >
                        新しいスタンプを作る
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1.5 bg-slate-900/50 border border-slate-900">
                      {customStamps.map((stamp) => (
                        <button
                          key={stamp.id}
                          type="button"
                          onClick={() => handleSendCustomStamp(stamp.emoji, stamp.text, stamp.bgColor, stamp.textColor)}
                          className={`p-2 rounded-none flex flex-col items-center justify-center border border-white/5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${stamp.bgColor}`}
                        >
                          <span className="text-3xl">{stamp.emoji}</span>
                          <span className={`text-[8px] font-black truncate w-full text-center mt-1 uppercase tracking-wider ${stamp.textColor}`}>
                            {stamp.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* 3. カスタムスタンプ作成フォーム */}
              {stampTab === "create" && (
                <form onSubmit={handleCreateCustomStamp} className="bg-slate-900 p-3.5 border border-slate-850 space-y-3.5 text-xs text-white">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest font-mono">EMOJI / SYMBOL</label>
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="例: 🔥"
                        value={customStampEmoji}
                        onChange={(e) => setCustomStampEmoji(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 px-2.5 py-1.5 focus:border-emerald-500 text-white font-sans text-xs focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest font-mono">STAMP LABELS</label>
                      <input
                        type="text"
                        maxLength={12}
                        placeholder="例: ファイト！"
                        value={customStampText}
                        onChange={(e) => setCustomStampText(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 px-2.5 py-1.5 focus:border-emerald-500 text-white font-sans text-xs focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 背景色パレット */}
                  <div className="space-y-1.5">
                    <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest font-mono">PALETTE THEME</label>
                    <div className="flex gap-2">
                      {[
                        { bg: "bg-purple-600", text: "text-white" },
                        { bg: "bg-emerald-600", text: "text-white" },
                        { bg: "bg-rose-600", text: "text-white" },
                        { bg: "bg-amber-500", text: "text-amber-950" },
                        { bg: "bg-sky-500", text: "text-white" },
                        { bg: "bg-pink-500", text: "text-white" },
                        { bg: "bg-yellow-400", text: "text-yellow-950" },
                        { bg: "bg-slate-800", text: "text-slate-100" }
                      ].map((theme, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setCustomStampBg(theme.bg);
                            setCustomStampTextColor(theme.text);
                          }}
                          className={`w-6 h-6 border transition-all ${theme.bg} ${customStampBg === theme.bg ? "border-white scale-110" : "border-transparent"}`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* プレビュー */}
                  <div className="flex items-center gap-4 pt-1 border-t border-slate-850">
                    <div className="flex-grow">
                      <span className="block text-[8px] font-bold text-slate-500 uppercase tracking-widest font-mono mb-1">PREVIEW</span>
                      <div className={`p-2 w-32 border border-white/10 flex flex-col items-center justify-center ${customStampBg}`}>
                        <span className="text-2xl">{customStampEmoji || "✨"}</span>
                        <span className={`text-[8px] font-black truncate w-full text-center mt-1 uppercase tracking-wider ${customStampTextColor}`}>
                          {customStampText || "ラベル"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 justify-end h-full">
                      {customStampError && (
                        <p className="text-[10px] text-rose-400 font-mono text-right">{customStampError}</p>
                      )}
                      <button
                        type="submit"
                        className="px-4 py-2 bg-emerald-500 text-black font-bold uppercase tracking-wider hover:bg-emerald-400 text-xs transition-colors"
                      >
                        CREATE STAMP
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* エラーアラート表示 */}
      {(uploadError || customStampError) && (
        <div className="bg-rose-950/80 text-rose-400 border-t border-b border-rose-900/50 px-4 py-2.5 text-[10px] font-mono flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <div className="flex-grow">
            <span>{uploadError || customStampError}</span>
          </div>
          <button onClick={() => { setUploadError(""); setCustomStampError(""); }} className="text-slate-500 hover:text-white text-xs">OK</button>
        </div>
      )}

      {/* --- チャット入力欄 --- */}
      <div className="bg-slate-950 p-4 shrink-0 border-t border-slate-900 relative">
        {/* 音声録音時オーバーレイ */}
        <AnimatePresence>
          {isRecording && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#0F172A] px-4 flex items-center justify-between z-30 border-t border-emerald-500/20"
            >
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
                <span className="text-[11px] font-bold font-mono text-slate-300">VOICE RECORDING...</span>
                <span className="text-xs font-mono font-black text-emerald-400 bg-slate-900 border border-slate-800 px-2 py-0.5">
                  {Math.floor(recordingTime / 60).toString().padStart(2, "0")}:{(recordingTime % 60).toString().padStart(2, "0")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelRecording}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white font-bold text-[10px] uppercase font-mono tracking-wider transition-colors cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[10px] uppercase font-mono tracking-widest transition-all cursor-pointer shadow-md shadow-emerald-500/20"
                >
                  SEND VOICE
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 隠しファイルインプット */}
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleMediaSelect} 
          accept="image/*,video/*" 
          className="hidden" 
        />

        <form 
          onSubmit={handleSendMessage} 
          className="flex items-center gap-2"
        >
          {/* スタンプ */}
          <button 
            type="button"
            onClick={() => setShowStampPanel(!showStampPanel)}
            className={`p-2.5 rounded-none transition-colors cursor-pointer border shrink-0 ${showStampPanel ? "bg-emerald-500 text-black border-emerald-600" : "text-slate-500 hover:text-white border-slate-900 bg-slate-900/50"}`}
            title="スタンプ"
          >
            <Smile className="w-5 h-5" />
          </button>

          {/* 画像・動画添付 */}
          <button 
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-none text-slate-500 hover:text-white border border-slate-900 bg-slate-900/50 transition-colors cursor-pointer shrink-0"
            title="画像・動画の送信"
          >
            <ImageIcon className="w-5 h-5" />
          </button>

          {/* 音声録音マイク */}
          <button 
            type="button"
            onClick={startRecording}
            className="p-2.5 rounded-none text-slate-500 hover:text-white border border-slate-900 bg-slate-900/50 transition-colors cursor-pointer shrink-0"
            title="ボイスメッセージの録音"
          >
            <Mic className="w-5 h-5" />
          </button>

          <input
            type="text"
            placeholder="メッセージを送信..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="flex-grow bg-slate-900 border border-slate-850 text-white rounded-none px-4 py-3 text-xs focus:outline-none focus:border-emerald-500 placeholder:text-slate-600 font-sans"
          />

          <button 
            type="submit"
            disabled={!inputText.trim()}
            className="p-3 bg-emerald-500 disabled:bg-slate-900 text-black disabled:text-slate-700 rounded-none transition-all cursor-pointer shadow-sm hover:bg-emerald-400 font-bold shrink-0 border border-emerald-600 disabled:border-slate-850"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

    </div>
  );
}
