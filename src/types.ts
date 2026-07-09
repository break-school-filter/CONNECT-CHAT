export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string; // アバターのID (avatar_1, avatar_2, ...) もしくは画像URL
  statusMessage: string;
  role?: "admin" | "user";
  isBanned?: boolean;
  email?: string;
  createdAt?: any;
  lastSeen?: any;
}

export interface ChatRoom {
  id: string;
  name: string;
  description: string;
  icon: string; // ルームアイコン（絵文字など）
  createdAt: any;
  createdBy: string;
  isDM?: boolean;
  dmUsers?: string[]; // 1対1チャットの場合の相手と自分のUID
  lastMessage?: string;
  lastMessageTime?: any;
  lastSenderId?: string;
  isPublic?: boolean; // オープンチャットかどうか
}

export interface ChatMessage {
  id: string;
  text: string;
  stamp?: string; // スタンプID（stamp_thank_you, stamp_good_job, またはカスタムスタンプID）
  senderId: string;
  senderName: string;
  senderPhoto: string;
  createdAt: any;
  readBy: string[]; // 既読にしたユーザーのUIDリスト
  mediaType?: "image" | "video" | "voice"; // メディア送信対応
  mediaUrl?: string; // Base64やメディアのURL
}

export interface PresetAvatar {
  id: string;
  emoji: string;
  bgColor: string;
  label: string;
}

export interface PresetStamp {
  id: string;
  emoji: string;
  text: string;
  bgColor: string;
  textColor: string;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhoto: string;
  toUid: string;
  toName: string;
  toPhoto: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: any;
}

export interface FriendLink {
  id: string; // "uid1_uid2" (ソートされたUID)
  uids: string[];
  createdAt: any;
}

export interface CustomStamp {
  id: string;
  uid: string;
  emoji: string;
  text: string;
  bgColor: string;
  textColor: string;
  createdAt: any;
}

export interface CallSession {
  id: string; // 通話セッションID (通常は呼び出し先のUID、またはカスタムID)
  callerId: string;
  callerName: string;
  callerPhoto: string;
  receiverId: string;
  receiverName: string;
  receiverPhoto: string;
  status: "ringing" | "connected" | "rejected" | "ended" | "busy";
  type: "voice" | "video";
  createdAt: any;
  signalData?: string; // ダミー/本物のシグナリング用
}
