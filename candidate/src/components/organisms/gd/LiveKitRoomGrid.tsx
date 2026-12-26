'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { io, Socket } from 'socket.io-client';
import {
  Eye,
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GDSessionDTO, GDSessionStatus } from '@mock/types';
import { Badge, Button } from '@mock/ui';
import { cn } from '@mock/utils';
import { useAuth } from '@/hooks/useAuth';
import { getStoredTokens } from '@/services/apiClient';
import { gdService } from '@/services/gd.service';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';
const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 2,
};

interface PeerMediaState {
  userName?: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  speaking?: boolean;
}

interface PeerConnectionEntry {
  socketId: string;
  userId: string;
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingCandidates: RTCIceCandidateInit[];
}

function getReadableMediaError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permission denied — allow Camera & Mic in browser site settings and click Retry';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera/Mic is in use by another app or tab';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera or microphone device found';
  }
  return 'Allow camera & microphone permissions to broadcast';
}

const VideoTileStream: React.FC<{
  stream: MediaStream | null;
  muted: boolean;
  mirror?: boolean;
  cameraOn: boolean;
  initials: string;
}> = ({ stream, muted, mirror, cameraOn, initials }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoTrackCount, setVideoTrackCount] = useState(0);

  useEffect(() => {
    if (!stream) {
      setVideoTrackCount(0);
      return;
    }
    const syncCount = () => {
      const liveTracks = stream
        .getVideoTracks()
        .filter((t) => t.readyState !== 'ended');
      setVideoTrackCount(liveTracks.length);
    };
    syncCount();
    stream.addEventListener('addtrack', syncCount);
    stream.addEventListener('removetrack', syncCount);
    return () => {
      stream.removeEventListener('addtrack', syncCount);
      stream.removeEventListener('removetrack', syncCount);
    };
  }, [stream]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream && videoTrackCount > 0) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => undefined);
    } else if (!stream) {
      el.srcObject = null;
    }
  }, [stream, videoTrackCount, cameraOn]);

  const hasLiveVideo = Boolean(stream && cameraOn && videoTrackCount > 0);

  return (
    <>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={cn(
          'h-full w-full object-cover transition-opacity duration-200',
          mirror && '-scale-x-100',
          hasLiveVideo ? 'opacity-100' : 'opacity-0'
        )}
      />
      {!hasLiveVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-lg font-extrabold tracking-tight text-zinc-100 shadow-inner">
            {initials}
          </div>
          <span className="mt-2 text-[11px] font-medium text-zinc-500">Camera off</span>
        </div>
      )}
    </>
  );
};

const RemoteAudioPlayer: React.FC<{
  stream: MediaStream;
  unlockNonce: number;
  onAutoplayBlocked: () => void;
}> = ({ stream, unlockNonce, onAutoplayBlocked }) => {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const audioTracks = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
    if (audioTracks.length === 0) {
      el.srcObject = null;
      return;
    }
    const audioOnly = new MediaStream(audioTracks);
    el.srcObject = audioOnly;
    el.play().catch(() => {
      onAutoplayBlocked();
    });
  }, [stream, unlockNonce, onAutoplayBlocked]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
};

export const LiveKitRoomGrid: React.FC<{
  session: GDSessionDTO;
  isObserver: boolean;
  onOnlineParticipantsChange?: (onlineIds: string[]) => void;
}> = ({ session, isObserver, onOnlineParticipantsChange }) => {
  const { user } = useAuth();
  const [transport, setTransport] = useState<'connecting' | 'livekit' | 'webrtc'>('connecting');
  const [connectionNote, setConnectionNote] = useState<string>('Initializing Meet room...');
  const [muted, setMuted] = useState<boolean>(session.status === GDSessionStatus.PREP);
  const [cameraOn, setCameraOn] = useState<boolean>(!isObserver);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioUnlockNonce, setAudioUnlockNonce] = useState(0);
  const [micLevel, setMicLevel] = useState(0);

  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [remoteVadSpeakers, setRemoteVadSpeakers] = useState<Record<string, boolean>>({});
  const [liveKitSpeakers, setLiveKitSpeakers] = useState<string[]>([]);
  const [socketSpeakers, setSocketSpeakers] = useState<Record<string, boolean>>({});
  const [spotlightId, setSpotlightId] = useState<string | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStates, setPeerStates] = useState<Record<string, PeerMediaState>>({});
  const [onlinePeerIds, setOnlinePeerIds] = useState<string[]>([]);

  const localStreamRef = useRef<MediaStream | null>(null);
  const acquiringRef = useRef<Promise<MediaStream | null> | null>(null);
  const mountedRef = useRef(true);
  const roomRef = useRef<Room | null>(null);
  const rtcSocketRef = useRef<Socket | null>(null);
  const peersRef = useRef<Map<string, PeerConnectionEntry>>(new Map());
  const prevStatusRef = useRef<GDSessionStatus>(session.status);
  const hadVoiceActivityRef = useRef(false);

  const mutedRef = useRef(muted);
  const cameraOnRef = useRef(cameraOn);
  const localSpeakingRef = useRef(localSpeaking);
  mutedRef.current = muted;
  cameraOnRef.current = cameraOn;
  localSpeakingRef.current = localSpeaking;

  const syncLocalTracksToPeer = useCallback(
    async (pc: RTCPeerConnection, stream: MediaStream) => {
      if (isObserver) return;
      const transceivers = pc.getTransceivers();

      for (const track of stream.getTracks()) {
        const existingTransceiver = transceivers.find(
          (t) => t.sender.track?.kind === track.kind || t.receiver.track?.kind === track.kind
        );

        if (existingTransceiver) {
          await existingTransceiver.sender.replaceTrack(track).catch(() => undefined);
          if (
            existingTransceiver.direction === 'recvonly' ||
            existingTransceiver.direction === 'inactive'
          ) {
            existingTransceiver.direction = 'sendrecv';
          }
        } else {
          pc.addTrack(track, stream);
        }
      }
    },
    [isObserver]
  );

  const acquireLocalMedia = useCallback(async () => {
    if (isObserver) return null;
    if (acquiringRef.current) return acquiringRef.current;

    const promise = (async (): Promise<MediaStream | null> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (mountedRef.current) {
          setMediaError('Camera/Mic API unavailable in this browser');
          setCameraOn(false);
          setMuted(true);
        }
        return null;
      }

      let finalStream: MediaStream | null = null;
      let partialNote: string | null = null;

      try {
        finalStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (combinedErr) {
        const [vidRes, audRes] = await Promise.allSettled([
          navigator.mediaDevices.getUserMedia({ video: true, audio: false }),
          navigator.mediaDevices.getUserMedia({
            video: false,
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          }),
        ]);

        const combinedTracks: MediaStreamTrack[] = [];
        if (vidRes.status === 'fulfilled') {
          combinedTracks.push(...vidRes.value.getVideoTracks());
        }
        if (audRes.status === 'fulfilled') {
          combinedTracks.push(...audRes.value.getAudioTracks());
        }

        if (combinedTracks.length > 0) {
          finalStream = new MediaStream(combinedTracks);
          if (vidRes.status === 'rejected') {
            partialNote = `${getReadableMediaError(vidRes.reason)} — Microphone active`;
          } else if (audRes.status === 'rejected') {
            partialNote = `${getReadableMediaError(audRes.reason)} — Camera active`;
          }
        } else {
          if (mountedRef.current) {
            setMediaError(getReadableMediaError(combinedErr));
            setCameraOn(false);
            setMuted(true);
          }
          return null;
        }
      }

      if (!mountedRef.current) {
        finalStream.getTracks().forEach((t) => t.stop());
        return null;
      }

      const hasVideo = finalStream.getVideoTracks().length > 0;
      const hasAudio = finalStream.getAudioTracks().length > 0;

      const nextCam = hasVideo;
      const nextMuted = !hasAudio || session.status === GDSessionStatus.PREP;

      finalStream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      finalStream.getVideoTracks().forEach((t) => {
        t.enabled = nextCam;
      });

      const oldStream = localStreamRef.current;
      localStreamRef.current = finalStream;
      oldStream?.getTracks().forEach((t) => t.stop());

      setCameraOn(nextCam);
      setMuted(nextMuted);
      setMediaError(partialNote);
      setLocalStream(finalStream);
      return finalStream;
    })().finally(() => {
      acquiringRef.current = null;
    });

    acquiringRef.current = promise;
    return promise;
  }, [isObserver, session.status]);

  // Acquire local media cleanly on mount and clean up on unmount
  useEffect(() => {
    mountedRef.current = true;
    if (!isObserver) {
      acquireLocalMedia();
    }
    return () => {
      mountedRef.current = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
  }, [isObserver, acquireLocalMedia]);

  // Auto-unlock audio playback on first user interaction if Chrome blocked autoplay
  useEffect(() => {
    if (!audioBlocked) return;
    const handleUnlock = () => {
      setAudioBlocked(false);
      setAudioUnlockNonce((n) => n + 1);
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    return () => window.removeEventListener('pointerdown', handleUnlock);
  }, [audioBlocked]);

  const cleanupWebRtc = useCallback(() => {
    for (const [, entry] of peersRef.current) {
      entry.pc.onnegotiationneeded = null;
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.close();
    }
    peersRef.current.clear();
    rtcSocketRef.current?.disconnect();
    rtcSocketRef.current = null;
  }, []);

  // Rock-solid Socket.IO WebRTC Mesh with Perfect Negotiation & ICE Candidate Queue
  const startWebRtcMesh = useCallback(async () => {
    cleanupWebRtc();
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setTransport('webrtc');
      setConnectionNote('Room ready (re-authenticate for live media sync)');
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    rtcSocketRef.current = socket;

    const refreshPeerRemoteStream = (pc: RTCPeerConnection, remoteUserId: string) => {
      const tracks = pc
        .getReceivers()
        .map((r) => r.track)
        .filter((t): t is MediaStreamTrack => Boolean(t && t.readyState !== 'ended'));

      setRemoteStreams((prev) => {
        if (tracks.length === 0) {
          if (!prev[remoteUserId]) return prev;
          const next = { ...prev };
          delete next[remoteUserId];
          return next;
        }
        return { ...prev, [remoteUserId]: new MediaStream(tracks) };
      });
    };

    const getOrCreatePeer = (
      remoteSocketId: string,
      remoteUserId: string,
      isInitiator: boolean
    ): PeerConnectionEntry => {
      const existing = peersRef.current.get(remoteSocketId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_CONFIG);
      const entry: PeerConnectionEntry = {
        socketId: remoteSocketId,
        userId: remoteUserId,
        pc,
        polite: (socket.id ?? '') < remoteSocketId,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        pendingCandidates: [],
      };
      peersRef.current.set(remoteSocketId, entry);

      // IMPORTANT: Only pre-add transceivers/tracks when we are the OFFER initiator.
      // When answering an incoming offer, setRemoteDescription() creates matching m-lines first!
      if (isInitiator) {
        const stream = localStreamRef.current;
        if (!isObserver) {
          const audioTrack = stream?.getAudioTracks().find((t) => t.readyState !== 'ended');
          const videoTrack = stream?.getVideoTracks().find((t) => t.readyState !== 'ended');

          if (audioTrack && stream) {
            pc.addTrack(audioTrack, stream);
          } else {
            pc.addTransceiver('audio', { direction: 'sendrecv' });
          }

          if (videoTrack && stream) {
            pc.addTrack(videoTrack, stream);
          } else {
            pc.addTransceiver('video', { direction: 'sendrecv' });
          }
        } else {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('gd:rtc-signal', {
            toSocketId: remoteSocketId,
            sessionId: session.id,
            signal: { type: 'candidate', candidate: ev.candidate.toJSON() },
          });
        }
      };

      pc.onnegotiationneeded = async () => {
        if (entry.makingOffer || pc.signalingState !== 'stable') return;
        try {
          entry.makingOffer = true;
          const offer = await pc.createOffer();
          if (pc.signalingState !== 'stable') return;
          await pc.setLocalDescription(offer);
          socket.emit('gd:rtc-signal', {
            toSocketId: remoteSocketId,
            sessionId: session.id,
            signal: { type: 'sdp', sdp: pc.localDescription ?? offer },
          });
        } catch {
          // Ignore transient negotiation interruption
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.ontrack = (ev) => {
        ev.track.onunmute = () => refreshPeerRemoteStream(pc, remoteUserId);
        ev.track.onended = () => refreshPeerRemoteStream(pc, remoteUserId);
        refreshPeerRemoteStream(pc, remoteUserId);
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
          pc.restartIce?.();
        }
      };

      return entry;
    };

    const announcePresence = () => {
      socket.emit('gd:rtc-announce', {
        sessionId: session.id,
        userName: user?.name,
        isObserver,
        audioEnabled: !mutedRef.current,
        videoEnabled: cameraOnRef.current,
        speaking: localSpeakingRef.current,
      });
    };

    socket.on('connect', () => {
      setTransport('webrtc');
      setConnectionNote(
        isObserver
          ? 'Connected as Silent Faculty Observer · Live Meet View'
          : 'Meet Video & Audio Live · WebRTC'
      );
      announcePresence();
    });

    socket.on(
      'gd:rtc-roster',
      (
        peers: Array<{
          socketId: string;
          userId: string;
          userName?: string;
          isObserver: boolean;
          audioEnabled: boolean;
          videoEnabled: boolean;
          speaking?: boolean;
        }>
      ) => {
        const nextOnline: string[] = [];
        const nextStates: Record<string, PeerMediaState> = {};
        const nextSpeaking: Record<string, boolean> = {};
        for (const p of peers) {
          if (!p.isObserver && p.userId) {
            nextOnline.push(p.userId);
            nextStates[p.userId] = {
              userName: p.userName,
              audioEnabled: p.audioEnabled,
              videoEnabled: p.videoEnabled,
              speaking: p.speaking,
            };
            if (p.speaking) nextSpeaking[p.userId] = true;
          }
        }
        setOnlinePeerIds(Array.from(new Set(nextOnline)));
        setPeerStates((prev) => ({ ...prev, ...nextStates }));
        setSocketSpeakers(nextSpeaking);
      }
    );

    socket.on(
      'gd:rtc-peer-joined',
      async (peer: {
        socketId: string;
        userId: string;
        userName?: string;
        isObserver: boolean;
        audioEnabled: boolean;
        videoEnabled: boolean;
        speaking?: boolean;
      }) => {
        if (!peer.socketId || peer.socketId === socket.id) return;
        if (!peer.isObserver) {
          setOnlinePeerIds((prev) =>
            prev.includes(peer.userId) ? prev : [...prev, peer.userId]
          );
          setPeerStates((prev) => ({
            ...prev,
            [peer.userId]: {
              userName: peer.userName,
              audioEnabled: peer.audioEnabled,
              videoEnabled: peer.videoEnabled,
              speaking: peer.speaking,
            },
          }));
        }

        const entry = getOrCreatePeer(peer.socketId, peer.userId, true);
        if (!entry.makingOffer && entry.pc.signalingState === 'stable') {
          try {
            entry.makingOffer = true;
            const offer = await entry.pc.createOffer();
            await entry.pc.setLocalDescription(offer);
            socket.emit('gd:rtc-signal', {
              toSocketId: peer.socketId,
              sessionId: session.id,
              signal: { type: 'sdp', sdp: entry.pc.localDescription ?? offer },
            });
          } catch {
            // Handled cleanly by Perfect Negotiation if collision occurs
          } finally {
            entry.makingOffer = false;
          }
        }
      }
    );

    socket.on(
      'gd:rtc-signal',
      async (payload: {
        fromSocketId: string;
        fromUserId: string;
        signal:
          | { type: 'sdp'; sdp: RTCSessionDescriptionInit }
          | { type: 'candidate'; candidate: RTCIceCandidateInit };
      }) => {
        if (!payload?.fromSocketId || !payload?.signal) return;
        const entry = getOrCreatePeer(payload.fromSocketId, payload.fromUserId, false);
        const { pc } = entry;

        try {
          if (payload.signal.type === 'sdp') {
            const desc = new RTCSessionDescription(payload.signal.sdp);
            const readyForOffer =
              !entry.makingOffer &&
              (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
            const offerCollision = desc.type === 'offer' && !readyForOffer;

            entry.ignoreOffer = !entry.polite && offerCollision;
            if (entry.ignoreOffer) return;

            entry.isSettingRemoteAnswerPending = desc.type === 'answer';
            try {
              if (offerCollision && entry.polite && pc.signalingState !== 'stable') {
                await Promise.all([
                  pc.setLocalDescription({ type: 'rollback' }),
                  pc.setRemoteDescription(desc),
                ]);
              } else {
                await pc.setRemoteDescription(desc);
              }
            } finally {
              entry.isSettingRemoteAnswerPending = false;
            }

            // Flush queued ICE candidates now that remoteDescription is set
            while (entry.pendingCandidates.length > 0) {
              const cand = entry.pendingCandidates.shift()!;
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
            }

            if (desc.type === 'offer') {
              if (!isObserver && localStreamRef.current) {
                await syncLocalTracksToPeer(pc, localStreamRef.current);
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socket.emit('gd:rtc-signal', {
                toSocketId: payload.fromSocketId,
                sessionId: session.id,
                signal: { type: 'sdp', sdp: pc.localDescription ?? answer },
              });
            }
          } else if (payload.signal.type === 'candidate') {
            if (entry.ignoreOffer) return;
            if (!pc.remoteDescription) {
              entry.pendingCandidates.push(payload.signal.candidate);
              return;
            }
            await pc.addIceCandidate(new RTCIceCandidate(payload.signal.candidate));
          }
        } catch {
          // Ignore transient race during disconnect/rollback
        }
      }
    );

    socket.on(
      'gd:rtc-media-state',
      (state: { userId: string; audioEnabled: boolean; videoEnabled: boolean }) => {
        if (!state?.userId) return;
        setPeerStates((prev) => ({
          ...prev,
          [state.userId]: {
            ...prev[state.userId],
            audioEnabled: state.audioEnabled,
            videoEnabled: state.videoEnabled,
          },
        }));
        if (!state.audioEnabled) {
          setSocketSpeakers((prev) => {
            if (!prev[state.userId]) return prev;
            const copy = { ...prev };
            delete copy[state.userId];
            return copy;
          });
        }
      }
    );

    socket.on('gd:rtc-speaking', (payload: { userId: string; speaking: boolean }) => {
      if (!payload?.userId) return;
      setSocketSpeakers((prev) => {
        const next = { ...prev };
        if (payload.speaking) {
          next[payload.userId] = true;
        } else {
          delete next[payload.userId];
        }
        return next;
      });
    });

    socket.on(
      'gd:rtc-peer-left',
      (info: { socketId: string; userId?: string; stillConnected?: boolean }) => {
        const peer = peersRef.current.get(info.socketId);
        if (peer) {
          peer.pc.close();
          peersRef.current.delete(info.socketId);
        }
        if (info.userId && !info.stillConnected) {
          setOnlinePeerIds((prev) => prev.filter((id) => id !== info.userId));
          setRemoteStreams((prev) => {
            if (!prev[info.userId!]) return prev;
            const copy = { ...prev };
            delete copy[info.userId!];
            return copy;
          });
          setSocketSpeakers((prev) => {
            if (!prev[info.userId!]) return prev;
            const copy = { ...prev };
            delete copy[info.userId!];
            return copy;
          });
        }
      }
    );
  }, [cleanupWebRtc, isObserver, session.id, syncLocalTracksToPeer, user?.name]);

  // Connect immediately to LiveKit (if backend confirms LiveKit is reachable) or WebRTC Mesh (0ms delay)
  useEffect(() => {
    let active = true;
    const room = new Room();
    roomRef.current = room;

    const rebuildLiveKitStreams = () => {
      if (!active) return;
      const nextStreams: Record<string, MediaStream> = {};
      const nextStates: Record<string, PeerMediaState> = {};
      const nextOnline: string[] = [];

      for (const participant of room.remoteParticipants.values()) {
        if (!session.participantIds.includes(participant.identity)) continue;
        nextOnline.push(participant.identity);
        const tracks: MediaStreamTrack[] = [];
        let hasAudio = false;
        let hasVideo = false;
        for (const pub of participant.trackPublications.values()) {
          if (pub.track?.mediaStreamTrack && !pub.isMuted) {
            tracks.push(pub.track.mediaStreamTrack);
            if (pub.kind === Track.Kind.Audio) hasAudio = true;
            if (pub.kind === Track.Kind.Video) hasVideo = true;
          }
        }
        if (tracks.length > 0) {
          nextStreams[participant.identity] = new MediaStream(tracks);
        }
        nextStates[participant.identity] = { audioEnabled: hasAudio, videoEnabled: hasVideo };
      }

      setOnlinePeerIds(nextOnline);
      setRemoteStreams(nextStreams);
      setPeerStates(nextStates);
    };

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      if (active) setLiveKitSpeakers(speakers.map((s) => s.identity));
    });
    room.on(RoomEvent.ParticipantConnected, rebuildLiveKitStreams);
    room.on(RoomEvent.TrackSubscribed, rebuildLiveKitStreams);
    room.on(RoomEvent.TrackUnsubscribed, rebuildLiveKitStreams);
    room.on(RoomEvent.TrackMuted, rebuildLiveKitStreams);
    room.on(RoomEvent.TrackUnmuted, rebuildLiveKitStreams);
    room.on(RoomEvent.ParticipantDisconnected, rebuildLiveKitStreams);

    gdService
      .getRoomToken(session.id)
      .then(async (tk) => {
        if (!active) return;
        if (tk.transport === 'webrtc') {
          await startWebRtcMesh();
          return;
        }
        try {
          await room.connect(tk.livekitUrl, tk.token);
          if (!active) return;
          setTransport('livekit');
          setConnectionNote(
            isObserver
              ? 'Connected as Silent Faculty Observer · Open-Source LiveKit SFU'
              : 'Meet Live · Open-Source LiveKit SFU'
          );
          rebuildLiveKitStreams();
        } catch {
          if (active) {
            await startWebRtcMesh();
          }
        }
      })
      .catch(async () => {
        if (active) {
          await startWebRtcMesh();
        }
      });

    return () => {
      active = false;
      if (!isObserver) {
        gdService.sendTelemetry(session.id, { action: 'LEAVE' }).catch(() => undefined);
      }
      room.disconnect().catch(() => undefined);
      cleanupWebRtc();
    };
  }, [session.id, isObserver, startWebRtcMesh, cleanupWebRtc]);

  // Attach newly acquired/refreshed local tracks onto LiveKit SFU or WebRTC mesh peers
  useEffect(() => {
    if (!localStream || isObserver || transport === 'connecting') return;
    (async () => {
      if (transport === 'livekit' && roomRef.current) {
        const localParticipant = roomRef.current.localParticipant;
        const alreadyPublished = new Set<MediaStreamTrack>();
        for (const pub of localParticipant.trackPublications.values()) {
          const mediaTrack = pub.track?.mediaStreamTrack;
          if (mediaTrack) alreadyPublished.add(mediaTrack);
        }
        for (const track of localStream.getTracks()) {
          if (!alreadyPublished.has(track)) {
            const pub = await localParticipant.publishTrack(track).catch(() => undefined);
            if (pub && !track.enabled) {
              await pub.mute().catch(() => undefined);
            }
          }
        }
      } else if (transport === 'webrtc') {
        for (const [, entry] of peersRef.current) {
          await syncLocalTracksToPeer(entry.pc, localStream);
        }
      }
      rtcSocketRef.current?.emit('gd:rtc-media-state', {
        sessionId: session.id,
        audioEnabled: !mutedRef.current,
        videoEnabled: cameraOnRef.current,
      });
    })();
  }, [localStream, isObserver, transport, session.id, syncLocalTracksToPeer]);

  // Smooth phase-aware Mic automation (without ever disabling manual unmute/testing!)
  useEffect(() => {
    if (isObserver) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = session.status;

    if (prev !== session.status) {
      if (session.status === GDSessionStatus.PREP) {
        setMuted(true);
        localStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        roomRef.current?.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
        rtcSocketRef.current?.emit('gd:rtc-media-state', {
          sessionId: session.id,
          audioEnabled: false,
          videoEnabled: cameraOnRef.current,
        });
      } else if (
        session.status === GDSessionStatus.DISCUSSION &&
        localStreamRef.current &&
        localStreamRef.current.getAudioTracks().length > 0
      ) {
        setMuted(false);
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
        roomRef.current?.localParticipant.setMicrophoneEnabled(true).catch(() => undefined);
        rtcSocketRef.current?.emit('gd:rtc-media-state', {
          sessionId: session.id,
          audioEnabled: true,
          videoEnabled: cameraOnRef.current,
        });
      }
    }
  }, [session.id, session.status, isObserver]);

  // Real client-side Web Audio API Voice Activity Detection on local microphone (non-AI)
  useEffect(() => {
    if (isObserver || !localStream || muted) {
      setMicLevel(0);
      if (localSpeakingRef.current) {
        setLocalSpeaking(false);
        rtcSocketRef.current?.emit('gd:rtc-speaking', {
          sessionId: session.id,
          speaking: false,
        });
      }
      return;
    }

    const audioTrack = localStream.getAudioTracks().find((t) => t.readyState === 'live');
    if (!audioTrack || typeof window === 'undefined' || !window.AudioContext) {
      return;
    }

    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    let lastVoiceTs = 0;
    const interval = setInterval(() => {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / data.length);
      const levelPct = Math.min(100, Math.round(rms * 420));
      setMicLevel(levelPct);

      const now = Date.now();
      if (rms > 0.02) {
        lastVoiceTs = now;
        hadVoiceActivityRef.current = true;
      }
      const speakingNow = now - lastVoiceTs < 1200;
      if (speakingNow !== localSpeakingRef.current) {
        setLocalSpeaking(speakingNow);
        rtcSocketRef.current?.emit('gd:rtc-speaking', {
          sessionId: session.id,
          speaking: speakingNow,
        });
      }
    }, 140);

    return () => {
      clearInterval(interval);
      source.disconnect();
      ctx.close().catch(() => undefined);
    };
  }, [localStream, muted, isObserver, session.id]);

  // Emit non-AI speaking telemetry during DISCUSSION when real mic voice activity occurs
  useEffect(() => {
    if (isObserver || session.status !== GDSessionStatus.DISCUSSION || muted) return;
    const interval = setInterval(() => {
      if (hadVoiceActivityRef.current || localSpeakingRef.current) {
        hadVoiceActivityRef.current = false;
        gdService
          .sendTelemetry(session.id, { action: 'SPEAKING_PULSE', secondsDelta: 3 })
          .catch(() => undefined);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [session.id, session.status, muted, isObserver]);

  // Remote Web Audio VAD for peers (helps Observer and classmates see instant voice ring)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.AudioContext) return;
    const entries = Object.entries(remoteStreams).filter(([, s]) => s.getAudioTracks().length > 0);
    if (entries.length === 0) {
      setRemoteVadSpeakers({});
      return;
    }

    const ctx = new AudioContext();
    const analysers: Array<{
      userId: string;
      source: MediaStreamAudioSourceNode;
      analyser: AnalyserNode;
      buf: Uint8Array<ArrayBuffer>;
      lastVoiceTs: number;
    }> = [];

    for (const [uid, stream] of entries) {
      try {
        const audioOnly = new MediaStream(stream.getAudioTracks());
        const source = ctx.createMediaStreamSource(audioOnly);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        analysers.push({
          userId: uid,
          source,
          analyser,
          buf: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
          lastVoiceTs: 0,
        });
      } catch {
        // Ignore invalid audio track
      }
    }

    const timer = setInterval(() => {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }
      const now = Date.now();
      const next: Record<string, boolean> = {};
      for (const item of analysers) {
        item.analyser.getByteTimeDomainData(item.buf);
        let sumSq = 0;
        for (let i = 0; i < item.buf.length; i++) {
          const norm = (item.buf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / item.buf.length);
        if (rms > 0.02) item.lastVoiceTs = now;
        if (now - item.lastVoiceTs < 1200) {
          next[item.userId] = true;
        }
      }
      setRemoteVadSpeakers(next);
    }, 180);

    return () => {
      clearInterval(timer);
      analysers.forEach((a) => a.source.disconnect());
      ctx.close().catch(() => undefined);
    };
  }, [remoteStreams]);

  const toggleMic = async () => {
    if (isObserver) return;
    let stream = localStreamRef.current;
    const nextMuted = !muted;

    if (!nextMuted && (!stream || stream.getAudioTracks().length === 0)) {
      stream = await acquireLocalMedia();
      if (!stream || stream.getAudioTracks().length === 0) {
        setMuted(true);
        return;
      }
    }

    setMuted(nextMuted);
    stream?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (transport === 'livekit' && roomRef.current) {
      for (const pub of roomRef.current.localParticipant.trackPublications.values()) {
        if (pub.kind === Track.Kind.Audio) {
          await (nextMuted ? pub.mute() : pub.unmute()).catch(() => undefined);
        }
      }
    }
    rtcSocketRef.current?.emit('gd:rtc-media-state', {
      sessionId: session.id,
      audioEnabled: !nextMuted,
      videoEnabled: cameraOn,
    });
    if (nextMuted) {
      setLocalSpeaking(false);
      rtcSocketRef.current?.emit('gd:rtc-speaking', { sessionId: session.id, speaking: false });
    }
  };

  const toggleCamera = async () => {
    if (isObserver) return;
    const nextCam = !cameraOn;
    let stream = localStreamRef.current;
    if (nextCam && (!stream || stream.getVideoTracks().length === 0)) {
      stream = await acquireLocalMedia();
      if (!stream || stream.getVideoTracks().length === 0) {
        setCameraOn(false);
        return;
      }
    }
    setCameraOn(nextCam);
    stream?.getVideoTracks().forEach((t) => {
      t.enabled = nextCam;
    });
    if (transport === 'livekit' && roomRef.current) {
      for (const pub of roomRef.current.localParticipant.trackPublications.values()) {
        if (pub.kind === Track.Kind.Video) {
          await (nextCam ? pub.unmute() : pub.mute()).catch(() => undefined);
        }
      }
    }
    rtcSocketRef.current?.emit('gd:rtc-media-state', {
      sessionId: session.id,
      audioEnabled: !muted,
      videoEnabled: nextCam,
    });
  };

  const metricMap = useMemo(
    () => new Map(session.participantMetrics.map((m) => [m.studentId, m])),
    [session.participantMetrics]
  );

  const onlineIdSet = useMemo(() => {
    const ids = new Set(onlinePeerIds);
    if (!isObserver && user?.id) {
      ids.add(user.id);
    }
    return ids;
  }, [onlinePeerIds, isObserver, user?.id]);

  useEffect(() => {
    onOnlineParticipantsChange?.(Array.from(onlineIdSet));
  }, [onlineIdSet, onOnlineParticipantsChange]);

  const activeParticipants = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>();
    for (const p of session.participants) {
      if (onlineIdSet.has(p.id)) map.set(p.id, p);
    }
    for (const id of onlineIdSet) {
      if (!map.has(id)) {
        map.set(id, {
          id,
          name:
            (id === user?.id ? user.name : undefined) ??
            peerStates[id]?.userName ??
            'Participant',
          email: '',
        });
      }
    }
    return Array.from(map.values());
  }, [session.participants, onlineIdSet, peerStates, user?.id, user?.name]);

  const visibleParticipants = useMemo(() => {
    if (spotlightId && activeParticipants.some((p) => p.id === spotlightId)) {
      const pinned = activeParticipants.find((p) => p.id === spotlightId)!;
      const others = activeParticipants.filter((p) => p.id !== spotlightId);
      return [pinned, ...others];
    }
    return activeParticipants;
  }, [activeParticipants, spotlightId]);

  const activeSpeakersSet = useMemo(() => {
    const s = new Set<string>(liveKitSpeakers);
    if (localSpeaking && !isObserver && user?.id) s.add(user.id);
    for (const [uid, on] of Object.entries(socketSpeakers)) {
      if (on) s.add(uid);
    }
    for (const [uid, on] of Object.entries(remoteVadSpeakers)) {
      if (on) s.add(uid);
    }
    return s;
  }, [liveKitSpeakers, localSpeaking, isObserver, user?.id, socketSpeakers, remoteVadSpeakers]);

  const gridColsClass = useMemo(() => {
    const count = visibleParticipants.length;
    if (spotlightId) return 'grid-cols-1 lg:grid-cols-3';
    if (count <= 1) return 'grid-cols-1 max-w-2xl mx-auto w-full';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
    if (count <= 6) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
  }, [visibleParticipants.length, spotlightId]);

  const handleAutoplayBlocked = useCallback(() => {
    setAudioBlocked(true);
  }, []);

  return (
    <div className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl">
      {/* Remote hidden audio elements for real-time WebRTC audio playback */}
      {Object.entries(remoteStreams).map(([peerUserId, stream]) => (
        <RemoteAudioPlayer
          key={peerUserId}
          stream={stream}
          unlockNonce={audioUnlockNonce}
          onAutoplayBlocked={handleAutoplayBlocked}
        />
      ))}

      {/* Top Meet Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-zinc-900/70 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'h-2.5 w-2.5 rounded-full',
              transport === 'connecting' ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'
            )}
          />
          <Radio className="h-4 w-4 text-zinc-400" />
          <span className="text-xs font-semibold text-zinc-200">{connectionNote}</span>
          {mediaError && !isObserver && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
              {mediaError}
            </span>
          )}
          {audioBlocked && Object.keys(remoteStreams).length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAudioBlocked(false);
                setAudioUnlockNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-zinc-950 shadow-sm hover:bg-amber-400"
            >
              <VolumeX className="h-3.5 w-3.5" />
              Click to Enable Room Audio
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300">
            <Users className="h-3.5 w-3.5 text-blue-400" />
            {activeParticipants.length} in call · {session.participants.length} /{' '}
            {session.maxParticipants ?? 8} assigned
          </span>
          {spotlightId && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSpotlightId(null)}
              className="text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Reset Grid
            </Button>
          )}
          {isObserver && (
            <Badge tone="info" className="gap-1">
              <Eye className="h-3.5 w-3.5" />
              Silent Observer (Hidden)
            </Badge>
          )}
        </div>
      </div>

      {/* Google Meet Camera Tile Grid */}
      <div className="p-4 sm:p-5">
        {visibleParticipants.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 py-16 text-center">
            <Video className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-semibold text-zinc-300">
              {session.status === GDSessionStatus.COMPLETED
                ? 'Session is COMPLETED — live camera/mic room is closed for students'
                : session.participants.length > 0
                  ? 'No assigned students have joined the Meet room yet'
                  : `Waiting for participants to join with code ${session.sessionCode}`}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {session.status === GDSessionStatus.COMPLETED ? (
                <>Click Reopen Lobby or Start Discussion above to bring students back live.</>
              ) : (
                <>
                  Only students actively connected to the live room appear here. Share Session Code{' '}
                  <span className="font-mono text-teal-400">{session.sessionCode}</span>.
                </>
              )}
            </p>
          </div>
        ) : (
          <div className={cn('grid gap-3.5', gridColsClass)}>
            {visibleParticipants.map((p, idx) => {
              const isMe = !isObserver && user?.id === p.id;
              const tileStream = isMe ? localStream : remoteStreams[p.id] ?? null;
              const peerMedia = peerStates[p.id];
              const hasRemoteVideoTrack = Boolean(
                tileStream && tileStream.getVideoTracks().some((t) => t.readyState !== 'ended')
              );
              const isTileCamOn = isMe
                ? cameraOn
                : (peerMedia?.videoEnabled ?? true) && hasRemoteVideoTrack;
              const isTileMicOn = isMe
                ? !muted
                : peerMedia?.audioEnabled ?? activeSpeakersSet.has(p.id);
              const isSpeaking = activeSpeakersSet.has(p.id);
              const metric = metricMap.get(p.id);
              const isPinned = spotlightId === p.id && idx === 0;
              const initials =
                p.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase())
                  .join('') || 'GD';

              return (
                <div
                  key={p.id}
                  className={cn(
                    'group relative aspect-video overflow-hidden rounded-2xl border bg-zinc-900 transition-all',
                    isPinned && 'lg:col-span-2 lg:row-span-2',
                    isSpeaking
                      ? 'border-emerald-400 ring-2 ring-emerald-500/40'
                      : 'border-zinc-800 hover:border-zinc-700'
                  )}
                >
                  <VideoTileStream
                    stream={tileStream}
                    muted={true}
                    mirror={isMe}
                    cameraOn={isTileCamOn}
                    initials={initials}
                  />

                  {/* Top-Right Pin + Speaking Pill */}
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    {isSpeaking && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        <Volume2 className="h-3 w-3" />
                        Speaking
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={spotlightId === p.id ? `Unpin ${p.name}` : `Pin ${p.name}`}
                      onClick={() => setSpotlightId(spotlightId === p.id ? null : p.id)}
                      title={spotlightId === p.id ? 'Unpin tile' : 'Pin tile'}
                      className="rounded-lg bg-zinc-950/70 p-1.5 text-zinc-300 opacity-0 backdrop-blur-sm transition-opacity hover:bg-zinc-900 hover:text-white group-hover:opacity-100"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Bottom Nameplate & Mic/Timer */}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-6">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                          isTileMicOn
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/25 text-rose-300'
                        )}
                      >
                        {isTileMicOn ? (
                          <Mic className="h-3.5 w-3.5" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="truncate text-xs font-semibold text-white">
                        {p.name}
                        {isMe ? ' (You)' : ''}
                      </span>
                    </div>

                    <span className="shrink-0 rounded-md bg-zinc-950/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-200 backdrop-blur-xs">
                      {metric?.speakingTimeSec ?? 0}s
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Google Meet Style Control Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/90 bg-zinc-900/80 px-5 py-3.5">
        <div className="font-mono text-xs text-zinc-400">
          Phase: <span className="font-bold text-zinc-200">{session.status}</span>
          {!isObserver && session.status === GDSessionStatus.PREP && (
            <span className="ml-2 text-amber-400">· Prep phase (auto-muted)</span>
          )}
          {!isObserver && session.status === GDSessionStatus.SCHEDULED && (
            <span className="ml-2 text-emerald-400">· Mic &amp; Camera ready for live test</span>
          )}
        </div>

        {isObserver ? (
          <div className="flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-800/80 px-4 py-1.5 text-xs font-semibold text-zinc-300">
            <Eye className="h-4 w-4 text-teal-400" />
            <span>Silent Observer Mode — Camera &amp; Mic Disabled</span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleMic}
              title={muted ? 'Unmute Microphone' : 'Mute Microphone'}
              className={cn(
                'inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-bold transition-all active:scale-95',
                muted
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-zinc-800 text-white ring-1 ring-emerald-500/60 hover:bg-zinc-700'
              )}
            >
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-400" />}
              <span>{muted ? 'Mic Off' : 'Mic On'}</span>
              {!muted && (
                <span className="ml-1 flex h-3 w-1.5 items-end overflow-hidden rounded-full bg-zinc-700">
                  <span
                    className="w-full rounded-full bg-emerald-400 transition-all duration-75"
                    style={{ height: `${Math.max(18, micLevel)}%` }}
                  />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              title={cameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
              className={cn(
                'inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-bold transition-all active:scale-95',
                !cameraOn
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-zinc-800 text-white ring-1 ring-zinc-700 hover:bg-zinc-700'
              )}
            >
              {cameraOn ? (
                <Video className="h-4 w-4 text-blue-400" />
              ) : (
                <VideoOff className="h-4 w-4" />
              )}
              <span>{cameraOn ? 'Camera On' : 'Camera Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => acquireLocalMedia()}
              title="Retry Camera & Mic Permissions"
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Retry Devices</span>
            </button>
          </div>
        )}

        <div className="hidden text-xs text-zinc-500 sm:block">
          {session.recordingEnabled ? 'Recording Enabled' : 'Non-AI Metrics Only'}
        </div>
      </div>
    </div>
  );
};
