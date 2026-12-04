"use client";

import { useEffect, useRef, useState } from "react";
import { publicUrl } from "@/lib/party/supabase";
import { duckMusic } from "@/lib/party/sound";
import { QuizPhone, QuizTv } from "./quiz";
import type { GameProps } from "./common";

/** Phones answer exactly like the quiz (payload {choice}). */
export function SongPhone(props: GameProps) {
  return <QuizPhone {...props} />;
}

/** TV: the clip plays in a little media player above the answer grid. */
export function SongTv(props: GameProps) {
  const { live } = props;
  const item = live.item;
  const ev = live.event;
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal";
  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Player key={`${item.id}:${ev.phase}`} youtube={item.content.youtube} audio={item.content.audio_url}
        start={item.content.start ?? 0} clip={item.content.clip ?? 20} big={reveal} />
      <QuizTv {...props} />
    </div>
  );
}

export function youtubeId(url: string | undefined): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : /^[\w-]{11}$/.test(url.trim()) ? url.trim() : null;
}

type YTPlayer = { playVideo(): void; pauseVideo(): void; destroy(): void; setVolume(v: number): void };
type YTNamespace = { Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer };
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let ytReady: Promise<YTNamespace> | null = null;
function loadYouTube(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  ytReady ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytReady;
}

/**
 * Plays [start, start+clip) once. YouTube: the official player, covered while
 * guessing (the title is on the video) and shown big at the reveal.
 * An uploaded audio file has no picture, so there is nothing to give away.
 */
function Player({ youtube, audio, start, clip, big }: { youtube?: string; audio?: string; start: number; clip: number; big: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const id = youtubeId(youtube);

  useEffect(() => {
    let player: YTPlayer | null = null;
    let stop: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const audioEl = audioRef.current;
    duckMusic(true);
    const end = () => { setPlaying(false); duckMusic(false); };
    if (id && host.current) {
      const el = document.createElement("div");
      host.current.replaceChildren(el);
      void loadYouTube().then((YT) => {
        if (cancelled) return;
        player = new YT.Player(el, {
          videoId: id, width: "100%", height: "100%",
          playerVars: { start: Math.floor(start), end: Math.floor(start + clip), autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1 },
          events: {
            onReady: (e: { target: YTPlayer }) => { e.target.setVolume(85); e.target.playVideo(); setPlaying(true); },
            onStateChange: (e: { data: number }) => { if (e.data === 0) end(); },
          },
        });
        stop = setTimeout(() => { player?.pauseVideo(); end(); }, (clip + 1.5) * 1000);
      });
    } else if (audio && audioEl) {
      const a = audioEl;
      a.currentTime = start;
      void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      stop = setTimeout(() => { a.pause(); end(); }, clip * 1000);
    }
    return () => {
      cancelled = true;
      if (stop) clearTimeout(stop);
      try { player?.destroy(); } catch { /* already gone */ }
      audioEl?.pause();
      duckMusic(false);
    };
  }, [id, audio, start, clip]);

  return (
    <div className="pg-media flex items-center gap-5">
      {id && (
        // While guessing the video is covered (its title would give the answer away;
        // the host chose this knowing YouTube's embed terms ask for an uncovered player).
        // It keeps playing underneath, so the sound is unaffected. Uncovered at the reveal.
        <div className="pg-sunken relative overflow-hidden transition-all duration-500" style={big ? { width: 560, height: 315 } : { width: 320, height: 180 }}>
          <div ref={host} className="absolute inset-0" />
          {!big && (
            <div className="pg-media-cover absolute inset-0 z-10 flex flex-col items-center justify-center gap-2" aria-hidden>
              <span className="text-5xl leading-none">📼</span>
              <span className="pg-num text-2xl">{playing ? "▶ PLAY" : "■ STOP"}</span>
            </div>
          )}
        </div>
      )}
      {!id && audio && <audio ref={audioRef} src={publicUrl(audio)} preload="auto" />}
      <Bars on={playing} />
    </div>
  );
}

/** The equaliser bars every 90s media player had. */
function Bars({ on }: { on: boolean }) {
  return (
    <div className="pg-eq flex h-24 items-end gap-1.5" data-on={on || undefined} aria-hidden>
      {Array.from({ length: 12 }, (_, i) => <span key={i} style={{ animationDelay: `${(i * 137) % 600}ms` }} />)}
    </div>
  );
}
