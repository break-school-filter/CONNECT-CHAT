import { PresetAvatar, PresetStamp } from "./types";

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: "avatar_bear", emoji: "🐻", bgColor: "bg-amber-100 border-amber-300", label: "くま" },
  { id: "avatar_rabbit", emoji: "🐰", bgColor: "bg-pink-100 border-pink-300", label: "うさぎ" },
  { id: "avatar_cat", emoji: "🐱", bgColor: "bg-slate-100 border-slate-300", label: "ねこ" },
  { id: "avatar_dog", emoji: "🐶", bgColor: "bg-orange-100 border-orange-300", label: "いぬ" },
  { id: "avatar_panda", emoji: "🐼", bgColor: "bg-zinc-100 border-zinc-300", label: "ぱんだ" },
  { id: "avatar_chick", emoji: "🐥", bgColor: "bg-yellow-100 border-yellow-300", label: "ひよこ" },
  { id: "avatar_frog", emoji: "🐸", bgColor: "bg-green-100 border-green-300", label: "かえる" },
  { id: "avatar_fox", emoji: "🦊", bgColor: "bg-orange-50 border-orange-200", label: "きつね" },
  { id: "avatar_koala", emoji: "🐨", bgColor: "bg-neutral-200 border-neutral-300", label: "こあら" },
  { id: "avatar_unicorn", emoji: "🦄", bgColor: "bg-purple-100 border-purple-300", label: "ゆにこーん" }
];

export const PRESET_STAMPS: PresetStamp[] = [
  { id: "stamp_ok", emoji: "🙆‍♂️", text: "了解！", bgColor: "bg-emerald-500", textColor: "text-white" },
  { id: "stamp_thank_you", emoji: "🙏", text: "ありがとう！", bgColor: "bg-amber-400", textColor: "text-amber-950" },
  { id: "stamp_good_job", emoji: "🍻", text: "おつかれさま！", bgColor: "bg-sky-500", textColor: "text-white" },
  { id: "stamp_sorry", emoji: "🙇‍♂️", text: "ごめんね", bgColor: "bg-slate-500", textColor: "text-white" },
  { id: "stamp_surprised", emoji: "😲", text: "な、なんだってー！", bgColor: "bg-rose-500", textColor: "text-white" },
  { id: "stamp_sleepy", emoji: "😴", text: "おやすみ...", bgColor: "bg-indigo-600", textColor: "text-white" },
  { id: "stamp_like", emoji: "👍", text: "いいね！", bgColor: "bg-blue-500", textColor: "text-white" },
  { id: "stamp_cry", emoji: "🥺", text: "ぴえん", bgColor: "bg-pink-400", textColor: "text-white" },
  { id: "stamp_congrats", emoji: "🎉", text: "おめでとう！", bgColor: "bg-violet-500", textColor: "text-white" },
  { id: "stamp_love", emoji: "❤️", text: "すき！", bgColor: "bg-red-500", textColor: "text-white" },
  { id: "stamp_laugh", emoji: "🤣", text: "ウケるw", bgColor: "bg-yellow-400", textColor: "text-yellow-950" },
  { id: "stamp_sweat", emoji: "💦", text: "あせあせ", bgColor: "bg-cyan-500", textColor: "text-white" }
];

export const getAvatarById = (id: string): PresetAvatar => {
  return PRESET_AVATARS.find((av) => av.id === id) || PRESET_AVATARS[0];
};

export const getStampById = (id: string): PresetStamp | undefined => {
  return PRESET_STAMPS.find((st) => st.id === id);
};
