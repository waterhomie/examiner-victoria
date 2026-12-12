import { compareRetake, phraseRange } from "../../utils/feedbackView.js";
import { Icon } from "../ui.jsx";
import { Clara, CoachActions, Listen, Recording, Ribbons, useReviewAudio } from "../CoachLayout.jsx";

function Attempt({ number, text, phrase, meta, duration, clip, audio }) {
  const first = number === 1;
  const range = phraseRange(text, phrase);
  const label = first ? "First answer" : number === 2 ? "Second answer" : "Latest answer";
  return (
    <article className={"panel attempt" + (first ? "" : " second")}>
      <div className="flex">
        <h2><span className="counter">{number}</span>{label}</h2>
        <span className="meta">{meta}</span>
      </div>
      <p>{range ? (
        <>{text.slice(0, range[0])}<mark className={first ? "old" : ""}>{text.slice(...range)}</mark>{text.slice(range[1])}</>
      ) : text}</p>
      <Recording clip={clip} duration={duration} label={label} onPlay={audio.play} />
    </article>
  );
}

export function RetakeScreen({ turn, retake, controller, actions }) {
  const audio = useReviewAudio(controller);
  const { headline, rows } = compareRetake(turn, retake);
  const fix = rows.find(item => item.key === "fix");
  const length = rows.find(item => item.key === "length");
  const pauses = rows.find(item => item.key === "hesitations");
  const number = (turn.attemptCount || turn.retakes?.length || 1) + 1;
  return (
    <>
      <section className={"result" + (fix?.improved ? "" : " neutral-result")}>
        <Ribbons />
        <div className="seal"><Icon name={fix?.improved ? "check" : "chat"} size={34} /></div>
        <div>
          <div className="eyebrow">Attempt {number}</div>
          <h1>{headline}.</h1>
          {fix?.improved ? <p>You said <strong>“{fix.second}”</strong>.</p> : <p>Compare both versions at your own pace.</p>}
        </div>
      </section>
      <div className="comparetitle">
        <h3>{turn.question}</h3>
        <Listen text={turn.question} onListen={audio.listen} label="the question" />
      </div>
      <div className="attempt-grid">
        <Attempt number={1} text={turn.answer} phrase={turn.feedback?.correction?.quote} meta={length.first}
          duration={turn.duration} clip={controller.recordings.first} audio={audio} />
        <Attempt number={number} text={retake.text} phrase={fix?.improved ? fix.second : null} meta={length.second}
          duration={retake.duration} clip={controller.recordings.second} audio={audio} />
      </div>
      <div className="insight">
        <div className="byline"><Clara />This is practice only. Your first answer stays in the recap.</div>
        {pauses && <span className="meta">Hesitations · {pauses.first} → {pauses.second}</span>}
      </div>
      <CoachActions {...actions} comparing onBack={controller.cancelRetake} />
    </>
  );
}
