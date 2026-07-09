import React, { useState, useEffect, useRef } from "react";
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where, 
  serverTimestamp, 
  deleteDoc,
  getDocs
} from "firebase/firestore";
import { db } from "../firebase";
import { UserProfile, CallSession } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { 
  Phone, 
  PhoneOff, 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Camera, 
  Radio, 
  User, 
  ShieldAlert 
} from "lucide-react";
import { getAvatarById } from "../constants";

interface CallOverlayProps {
  currentUser: UserProfile;
}

export default function CallOverlay({ currentUser }: CallOverlayProps) {
  const [currentCall, setCurrentCall] = useState<CallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [audioError, setAudioError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timerRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const synthIntervalRef = useRef<any>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // --- 1. Firestoreでのリアルタイム通話監視 ---
  useEffect(() => {
    // 自分が発信者、または受信者であるアクティブな通話を監視
    const q1 = query(
      collection(db, "calls"), 
      where("receiverId", "==", currentUser.uid)
    );
    const q2 = query(
      collection(db, "calls"), 
      where("callerId", "==", currentUser.uid)
    );

    const activeCallsMap = new Map<string, CallSession>();

    const updateCalls = () => {
      const activeCalls = Array.from(activeCallsMap.values()).filter(
        c => c.status !== "ended" && c.status !== "rejected" && c.status !== "busy"
      );
      if (activeCalls.length > 0) {
        // 最も新しいアクティブなコールを対象とする
        const sorted = activeCalls.sort((a, b) => {
          const tA = a.createdAt?.seconds || 0;
          const tB = b.createdAt?.seconds || 0;
          return tB - tA;
        });
        setCurrentCall(sorted[0]);
      } else {
        setCurrentCall(null);
      }
    };

    const unsub1 = onSnapshot(q1, (snap) => {
      snap.docs.forEach(doc => {
        activeCallsMap.set(doc.id, { ...doc.data(), id: doc.id } as CallSession);
      });
      // 削除されたドキュメントのクリーンアップ
      snap.docChanges().forEach(change => {
        if (change.type === "removed") {
          activeCallsMap.delete(change.doc.id);
        }
      });
      updateCalls();
    });

    const unsub2 = onSnapshot(q2, (snap) => {
      snap.docs.forEach(doc => {
        activeCallsMap.set(doc.id, { ...doc.data(), id: doc.id } as CallSession);
      });
      snap.docChanges().forEach(change => {
        if (change.type === "removed") {
          activeCallsMap.delete(change.doc.id);
        }
      });
      updateCalls();
    });

    return () => {
      unsub1();
      unsub2();
    };
  }, [currentUser.uid]);

  // --- 2. 通話中のタイマー & メディア制御 ---
  useEffect(() => {
    if (currentCall && currentCall.status === "connected") {
      // タイマースタート
      setCallDuration(0);
      timerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);

      // マイク・カメラの取得
      initMedia(currentCall.type === "video");
    } else {
      // 終了時のクリーンアップ
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopMedia();
      setCallDuration(0);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopMedia();
    };
  }, [currentCall?.status]);

  // --- 3. 着信音・発信音のリアルタイムシンセサイザー (Web Audio API) ---
  useEffect(() => {
    if (!currentCall) {
      stopSynthesizer();
      return;
    }

    if (currentCall.status === "ringing") {
      // 音声コンテキストの初期化
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const isCaller = currentCall.callerId === currentUser.uid;
      startSynthesizer(isCaller);
    } else {
      stopSynthesizer();
    }

    return () => {
      stopSynthesizer();
    };
  }, [currentCall?.status, currentCall?.id]);

  // Web Audio API による音響合成
  const startSynthesizer = (isCaller: boolean) => {
    stopSynthesizer();
    if (!audioCtxRef.current) return;

    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    if (isCaller) {
      // プルルル、という発信音のシミュレーション (400Hz + 15Hz AM)
      synthIntervalRef.current = setInterval(() => {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          
          osc.frequency.setValueAtTime(400, ctx.currentTime);
          gain.gain.setValueAtTime(0, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.1);
          gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 1.2);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
          
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.start();
          osc.stop(ctx.currentTime + 1.5);
        } catch (e) {
          console.error("Synthesizer error:", e);
        }
      }, 3000);
    } else {
      // ピピピ、という心地よい電子着信音 (880Hz / 440Hz メロディック)
      let tick = 0;
      synthIntervalRef.current = setInterval(() => {
        try {
          const notes = [660, 880, 660, 880];
          notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.15);
            gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.15);
            gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + i * 0.15 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.15 + 0.14);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.start(ctx.currentTime + i * 0.15);
            osc.stop(ctx.currentTime + i * 0.15 + 0.15);
          });
        } catch (e) {
          console.error("Synthesizer error:", e);
        }
      }, 1500);
    }
  };

  const stopSynthesizer = () => {
    if (synthIntervalRef.current) {
      clearInterval(synthIntervalRef.current);
      synthIntervalRef.current = null;
    }
  };

  // --- 4. マイク & カメラの実装 (WebRTC模擬 & 実デバイスマウント) ---
  const initMedia = async (needVideo: boolean) => {
    try {
      const constraints: MediaStreamConstraints = {
        audio: true,
        video: needVideo ? { width: 320, height: 240, facingMode: "user" } : false
      };
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);

      // ビデオタグへのストリーム設定
      if (needVideo && videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // マイクの音声振幅ビジュアライザ (Web Audio API Analyser)
      if (stream.getAudioTracks().length > 0) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        const ctx = audioCtxRef.current;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;

        drawWaveform();
      }
    } catch (err: any) {
      console.warn("メディアデバイスへのアクセスに失敗しました。ダミー通話に移ります:", err);
      setAudioError("マイク・カメラの検出に失敗しました。シミュレーションモードで開始します。");
      // カメラ無効・マイク波形ダミー
      drawDummyWaveform();
    }
  };

  const stopMedia = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    analyserRef.current = null;
  };

  // --- 5. 音声ビジュアライザーの描画 ---
  const drawWaveform = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      if (!canvasRef.current || !analyserRef.current) return;
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(16, 185, 129, 0.1)"; // 背景
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 1.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;

        const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, "#10B981"); // グリーン
        grad.addColorStop(1, "#3B82F6"); // ブルー

        ctx.fillStyle = grad;
        // 左右対称に描画
        ctx.fillRect(canvas.width / 2 + x, canvas.height - barHeight, barWidth - 2, barHeight);
        ctx.fillRect(canvas.width / 2 - x - barWidth, canvas.height - barHeight, barWidth - 2, barHeight);

        x += barWidth;
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();
  };

  // デバイスエラー時のダミー波形
  const drawDummyWaveform = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let offset = 0;
    const render = () => {
      if (!canvasRef.current) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(16, 185, 129, 0.05)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 3;
      ctx.beginPath();

      for (let i = 0; i < canvas.width; i++) {
        const amplitude = micMuted ? 0 : 25 + Math.sin(offset * 0.05) * 15;
        const y = canvas.height / 2 + Math.sin(i * 0.08 + offset) * amplitude * Math.sin(i * 0.01);
        if (i === 0) ctx.moveTo(i, y);
        else ctx.lineTo(i, y);
      }

      ctx.stroke();
      offset += 0.15;
      animationFrameRef.current = requestAnimationFrame(render);
    };
    render();
  };

  // --- 6. 通話アクション ---
  // 通話に応答する
  const handleAccept = async () => {
    if (!currentCall) return;
    try {
      // Web Audio APIのアクティブ化
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      await updateDoc(doc(db, "calls", currentCall.id), {
        status: "connected",
        connectedAt: serverTimestamp()
      });
    } catch (err) {
      console.error("通話接続エラー:", err);
    }
  };

  // 通話を拒否する
  const handleReject = async () => {
    if (!currentCall) return;
    try {
      await updateDoc(doc(db, "calls", currentCall.id), {
        status: "rejected"
      });
    } catch (err) {
      console.error("通話拒否エラー:", err);
    }
  };

  // 通話を切断する
  const handleHangUp = async () => {
    if (!currentCall) return;
    try {
      await updateDoc(doc(db, "calls", currentCall.id), {
        status: "ended",
        endedAt: serverTimestamp()
      });
    } catch (err) {
      console.error("通話切断エラー:", err);
    }
  };

  // マイクのミュート切り替え
  const toggleMic = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = micMuted; // 以前がmutedなら今は有効
      }
    }
    setMicMuted(!micMuted);
  };

  // ビデオの有効・無効切り替え
  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoEnabled;
      }
    }
    setVideoEnabled(!videoEnabled);
  };

  // タイマー表示のフォーマット
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  if (!currentCall) return null;

  const isIncoming = currentCall.receiverId === currentUser.uid && currentCall.status === "ringing";
  const isOutgoing = currentCall.callerId === currentUser.uid && currentCall.status === "ringing";
  const isConnected = currentCall.status === "connected";

  // 相手の情報を決定
  const targetName = currentCall.callerId === currentUser.uid ? currentCall.receiverName : currentCall.callerName;
  const targetPhoto = currentCall.callerId === currentUser.uid ? currentCall.receiverPhoto : currentCall.callerPhoto;
  const av = getAvatarById(targetPhoto);

  return (
    <div className="absolute inset-0 bg-slate-950/98 z-[60] flex flex-col justify-between items-center p-6 text-white font-sans overflow-hidden">
      {/* --- 背景デザイン：サイバーネット風グリッド --- */}
      <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none" />

      {/* --- ヘッダー --- */}
      <div className="w-full flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span className="text-[10px] font-bold font-mono tracking-widest text-emerald-400">
            SECURE {currentCall.type.toUpperCase()} TRANSMISSION
          </span>
        </div>
        <div className="bg-slate-900/80 px-2 py-1 text-[9px] font-mono border border-slate-800 text-slate-400">
          ID: {currentCall.id.slice(0, 8)}
        </div>
      </div>

      {/* --- メインコンテンツ領域 --- */}
      <div className="w-full max-w-sm flex-grow flex flex-col justify-center items-center gap-6 z-10">
        
        {/* プロフィールアバター & 接続状態 */}
        <div className="relative flex flex-col items-center">
          {/* 通話中のきらびやかな波紋エフェクト */}
          <AnimatePresence>
            {(isIncoming || isOutgoing || isConnected) && (
              <motion.div 
                className="absolute inset-0 rounded-full bg-emerald-500/10"
                animate={{ scale: [1, 2.2, 1], opacity: [0.1, 0.4, 0.1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            {isConnected && (
              <motion.div 
                className="absolute inset-0 rounded-full bg-blue-500/5"
                animate={{ scale: [1, 1.8, 1], opacity: [0.1, 0.3, 0.1] }}
                transition={{ duration: 2.5, delay: 1, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
          </AnimatePresence>

          <div className={`w-28 h-28 rounded-none flex items-center justify-center text-5xl border-2 relative z-10 shadow-2xl ${av.bgColor}`}>
            {av.emoji}
          </div>

          <div className="mt-4 text-center z-10">
            <h3 className="font-black text-xl tracking-wide">{targetName}</h3>
            <p className="text-[10px] text-slate-400 mt-1 uppercase font-mono tracking-widest">
              {isIncoming && "Incoming Call..."}
              {isOutgoing && "Ringing..."}
              {isConnected && `Connected // ${currentCall.type.toUpperCase()}`}
            </p>
          </div>
        </div>

        {/* --- ビデオ通話時のローカルカメラ画面 or 音声波形 --- */}
        <div className="w-full aspect-video bg-slate-900 border border-slate-800 relative flex items-center justify-center overflow-hidden">
          {currentCall.type === "video" ? (
            <>
              {/* リモート模擬画面 (相手の映像 - 動くスタイリッシュなグラフィックス) */}
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950">
                <motion.div 
                  className="w-16 h-16 border border-emerald-500/20 flex items-center justify-center text-slate-500 text-xs font-mono rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                >
                  📡
                </motion.div>
                <span className="text-[9px] text-slate-500 font-mono mt-2 tracking-widest">RECEIVING VISUAL FIELD</span>
              </div>

              {/* 自分自身のカメラフィード (Picture-in-Picture) */}
              {videoEnabled ? (
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  muted
                  className="absolute right-2 bottom-2 w-24 aspect-video bg-black border border-slate-700 object-cover z-20"
                />
              ) : (
                <div className="absolute right-2 bottom-2 w-24 aspect-video bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] text-slate-500 font-mono font-bold">
                  MUTED
                </div>
              )}
            </>
          ) : (
            // 音声通話時の波形表示
            <canvas 
              ref={canvasRef} 
              width={320} 
              height={140} 
              className="w-full h-full object-cover"
            />
          )}

          {/* デバイスエラー時の通知 */}
          {audioError && (
            <div className="absolute top-2 left-2 right-2 bg-slate-950/80 border border-amber-500/30 p-1.5 text-[8px] font-mono text-amber-400 flex items-center gap-1.5 z-30">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{audioError}</span>
            </div>
          )}

          {/* 右上の通話時間 */}
          {isConnected && (
            <div className="absolute top-2 right-2 bg-slate-950/80 border border-slate-800 px-2 py-0.5 rounded-none font-mono text-xs text-emerald-400 font-bold z-10">
              {formatTime(callDuration)}
            </div>
          )}
        </div>

      </div>

      {/* --- コントロール・ボタン類 --- */}
      <div className="w-full max-w-sm flex flex-col gap-4 items-center z-10">
        
        {/* 通話中のミュート等の操作ボタン */}
        {isConnected && (
          <div className="flex gap-4 items-center justify-center">
            {/* マイクミュート */}
            <button
              onClick={toggleMic}
              className={`p-3.5 border transition-all cursor-pointer ${
                micMuted 
                  ? "bg-rose-500/20 border-rose-500 text-rose-400 hover:bg-rose-500/30" 
                  : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {/* ビデオオンオフ (ビデオ通話時のみ) */}
            {currentCall.type === "video" && (
              <button
                onClick={toggleVideo}
                className={`p-3.5 border transition-all cursor-pointer ${
                  !videoEnabled 
                    ? "bg-rose-500/20 border-rose-500 text-rose-400 hover:bg-rose-500/30" 
                    : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {videoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>
            )}
          </div>
        )}

        {/* 受信・発信・切断のアクションボタン */}
        <div className="w-full flex justify-center gap-8 py-4">
          
          {/* 着信中の場合：拒否 or 応答 */}
          {isIncoming && (
            <>
              {/* 拒否ボタン */}
              <button
                onClick={handleReject}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <div className="w-14 h-14 bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all group-hover:scale-105 active:scale-95 shadow-lg shadow-rose-600/30">
                  <PhoneOff className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-bold font-mono tracking-widest text-slate-400 uppercase">DECLINE</span>
              </button>

              {/* 応答ボタン */}
              <button
                onClick={handleAccept}
                className="flex flex-col items-center gap-1.5 group cursor-pointer animate-bounce"
              >
                <div className="w-14 h-14 bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition-all group-hover:scale-105 active:scale-95 shadow-lg shadow-emerald-500/30">
                  <Phone className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-bold font-mono tracking-widest text-emerald-400 uppercase">ACCEPT</span>
              </button>
            </>
          )}

          {/* 発信中の場合：キャンセルのみ */}
          {isOutgoing && (
            <button
              onClick={handleHangUp}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-14 h-14 bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all group-hover:scale-105 active:scale-95 shadow-lg shadow-rose-600/30">
                <PhoneOff className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold font-mono tracking-widest text-slate-400 uppercase">CANCEL</span>
            </button>
          )}

          {/* 接続済みの場合：切断のみ */}
          {isConnected && (
            <button
              onClick={handleHangUp}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-16 h-16 bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all group-hover:scale-105 active:scale-95 shadow-lg shadow-rose-600/30">
                <PhoneOff className="w-7 h-7" />
              </div>
              <span className="text-[10px] font-bold font-mono tracking-widest text-slate-400 uppercase">HANG UP</span>
            </button>
          )}

        </div>
      </div>
    </div>
  );
}
