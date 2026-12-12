import { useEffect, useRef, useState } from "react";
import logo from "../assets/logo.svg";
import { formatClock, progressFor } from "../utils/sessionView.js";
import { recordingPreview } from "../utils/audioSilence.js";
import { Icon } from "./ui.jsx";

export function Logo() {
  return <span className="logo"><img width="38" height="38" src={logo} alt="" />Say It Again</span>;
}

export function Ribbons() {
  return (
    <svg className="ribbons" aria-hidden="true" viewBox="0 0 580 260" preserveAspectRatio="none" fill="none">
      {Array.from({ length: 34 }, (_, i) => (
        <path key={i} stroke="currentColor" opacity={0.22 + i * 0.012}
          d={`M0 ${180 + i*2} C150 ${292 - i*7} 235 ${-130 + 9*i} 349 ${110 + i*2} S520 ${208 - i*7} 610 ${25 + i*5}`} />
      ))}
    </svg>
  );
}

export function Clara() {
  return <span className="clara" aria-hidden="true">C</span>;
}

export function MicLabel({ children }) {
  return <><span className="ember"><Icon name="mic" size={17} /></span>{children}</>;
}

export function CoachLayout({ session, question, turn, busy, onEnd, children, comparing }) {
  const { label, total } = progressFor({ ...session, phase: turn.phase });
  const current = question?.index || 1;
  const topic = turn.phase === "part1" && session.part1_topic;
  const title = useRef(null);
  useEffect(() => {
    title.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [turn.id, comparing]);
  return (
    <div className="coach" data-testid={comparing ? "retake-screen" : "review-screen"}>
      <header className="mast mast-session">
        <div className="shell">
          <Logo />
          <div className="progress">
            <b>{label}</b>
            {topic && <><span className="dot" /><span className="topic-label">{topic}</span></>}
            <span className="vline" />
            <span className="numbers">Question {current} of {total}</span>
            <span className="steps" role="img" aria-label={`Question ${current} of ${total}`}>
              {Array.from({ length: total }, (_, i) => (
                <i key={i} className={i + 1 === current ? "now" : i < current ? "past" : ""} />
              ))}
            </span>
          </div>
          <button className="end" onClick={onEnd} disabled={Boolean(busy)} data-testid="review-end">End<span> session</span></button>
        </div>
      </header>
      <main className={"shell " + (comparing ? "retry" : "review")} ref={title} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

export function Listen({ text, onListen, label }) {
  if (!text || !onListen) return null;
  return (
    <button className="sound round" type="button" onClick={() => onListen(text)} aria-label={"Listen to " + label}>
      <Icon name="speaker" />
    </button>
  );
}

export function CoachActions({ comparing, complete, disabled, onNext, onRetake, onBack }) {
  return (
    <footer className="dock actions">
      {comparing && <button className="link" onClick={onBack} aria-label="Back to review"><Icon name="back" /> Review</button>}
      <button className="primary" disabled={disabled} onClick={onRetake} data-testid={comparing ? "try-again-button" : "retake-button"}>
        <MicLabel>{comparing ? "Try again" : "Say it again"}</MicLabel>
      </button>
      <button className="secondary" disabled={disabled} onClick={onNext} data-testid={comparing ? "retake-next-button" : "next-button"}>
        {complete ? "See recap" : <>Next<span> question</span></>}<Icon name="arrow" size={17} />
      </button>
    </footer>
  );
}

// One player per screen. An answer clip and Clara must never talk over one another.
export function useReviewAudio(controller) {
  const current = useRef(null);
  function stop() { current.current?.pause(); }
  useEffect(() => () => current.current?.pause(), []);
  return {
    stop() {
      stop();
      controller.stopSpeech();
    },
    listen(text) {
      stop();
      controller.listen(text);
    },
    play(player) {
      stop();
      controller.stopSpeech();
      controller.dismissVoiceIssue();
      current.current = player;
      return player.play();
    },
  };
}

export function Recording({ clip, duration, label, onPlay }) {
  const player = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!clip) return;
    const audio = player.current;
    const url = URL.createObjectURL(clip);
    audio.src = url;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [clip]);
  if (!clip) return null;
  const levels = recordingPreview(clip);
  return (
    <>
      <audio ref={player} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={event => setTime(event.currentTarget.currentTime)} onEnded={() => setTime(0)} />
      <button type="button" className="with-wave" aria-label={(playing ? "Pause " : "Play ") + label}
        onClick={() => {
          if (playing) player.current.pause();
          else onPlay(player.current).catch(error => { if (error.name !== "AbortError") setFailed(true); });
        }}>
        <span className="glyph"><Icon name={playing ? "pause" : "play"} /></span>
        {levels && duration > 0 ? (
          <span className="sound-wave" aria-hidden="true">
            {levels.map((height, i) => (
              <i key={i} className={i / levels.length < time / duration ? "played" : ""} style={{ height }} />
            ))}
          </span>
        ) : <progress className="clip-progress" value={time} max={duration || 1} aria-label={label} />}
        <span className="time">{formatClock(Math.round(playing ? time : duration))}</span>
      </button>
      {failed && <p role="status">This recording couldn’t play. Please try again.</p>}
    </>
  );
}
