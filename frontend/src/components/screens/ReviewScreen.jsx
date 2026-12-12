import { useState } from "react";
import { hasMarks, topFix, verdictChips } from "../../utils/feedbackView.js";
import { MarkedText } from "../TranscriptSheet.jsx";
import { Chip, Icon, Modal } from "../ui.jsx";
import { Clara, CoachActions, Listen, Recording, Ribbons, useReviewAudio } from "../CoachLayout.jsx";

export function FixCard({ fix, onListen }) {
  if (fix?.label !== "Top fix") return null;
  return (
    <section className="fix panel" data-testid="top-fix">
      <div className="flex">
        <h2 className="eyebrow"><Icon name="target" /> Top fix</h2>
        <Listen text={fix.listen} onListen={onListen} label="the better phrase" />
      </div>
      {fix.to ? (
        <h3>
          {fix.from && <><del>{fix.from}</del><Icon name="arrow" size={22} /></>}
          <ins>{fix.to}</ins>
        </h3>
      ) : <p>{fix.sentence}</p>}
      {fix.reason && <p>{fix.reason}</p>}
    </section>
  );
}

export function ReviewBody({ turn, audio, clip, children }) {
  const { feedback, answer, source } = turn;
  const marks = hasMarks(feedback);
  const natural = feedback?.natural_version?.trim();
  const [tab, setTab] = useState(marks ? "Changes" : "Original");
  const tabs = ["Original", ...(marks ? ["Changes"] : []), ...(natural ? ["Natural"] : [])];
  const chips = verdictChips(feedback);
  const fix = topFix(feedback);
  const tip = feedback?.tip;
  return (
    <div className="reviewgrid">
      <section className="panel transcript" data-testid="transcript-sheet">
        <div className="flex">
          <h2>Your answer</h2>
          <span className="tag"><Icon name={source === "audio" ? "mic" : "keyboard"} size={15} />
            {source === "audio" ? "Spoken" : "Typed"}
          </span>
        </div>
        {tabs.length > 1 && (
          <div className="tabs" role="group" aria-label="Answer view">
            {tabs.map(name => (
              <button key={name} aria-pressed={name === tab} onClick={() => { audio?.stop(); setTab(name); }}>{name}</button>
            ))}
          </div>
        )}
        <p className="answer-copy">
          {tab === "Changes" ? <MarkedText answer={answer} feedback={feedback} /> : tab === "Natural" ? natural : answer}
        </p>
        {tab === "Changes" && (
          <div className="mark-key"><span>Original</span><span>Suggested</span><span>Filler</span></div>
        )}
        {audio && (tab === "Natural" ? (
          <div className="player flex">
            <small>Natural version</small>
            <Listen text={natural} onListen={audio.listen} label="the natural version" />
          </div>
        ) : clip && (
          <div className="player">
            <small>Your recording</small>
            <Recording clip={clip} duration={turn.duration} onPlay={audio.play} label="your recording" />
          </div>
        ))}
      </section>
      <aside className="coaching">
        {chips.length > 0 && (
          <div className="chip-row">{chips.map(chip => (
            <Chip key={chip.text} tone={chip.tone}>{chip.icon && chip.icon + " "}{chip.text}</Chip>
          ))}</div>
        )}
        {!feedback?.available ? (
          <p className="notice">Feedback isn’t available for this answer. Your answer was saved.</p>
        ) : !fix && !marks && !natural && <p className="notice">No specific correction was suggested for this answer.</p>}
        <FixCard fix={fix} onListen={audio?.listen} />
        {tip && (
          <section className={fix?.label === "Top fix" ? "suggestion" : "suggestion priority"}>
            <div className="byline"><Icon name="light" /> Next step</div>
            <p>{tip}</p>
          </section>
        )}
      </aside>
      {children}
    </div>
  );
}

export function ReviewScreen({ turn, controller, actions, continuation }) {
  const audio = useReviewAudio(controller);
  return (
    <>
      <section className="banner">
        <Ribbons />
        <div className="byline"><Clara /> Clara{continuation && " · Continued"}</div>
        <h1>{turn.question}</h1>
        <Listen text={turn.question} onListen={audio.listen} label="the question" />
      </section>
      <ReviewBody turn={turn} audio={audio} clip={controller.recordings.first}>
        <CoachActions {...actions} />
      </ReviewBody>
    </>
  );
}

export function ReadOnlyReviewSheet({ turns, index, part, onClose, swipe, step, inline = false }) {
  if (!turns?.length) return null;
  const content = (
    <section className={inline ? "history-review history-inline" : "bottom-sheet history-review"}
      data-testid="history-review" data-step={step} {...swipe}>
      <header className="sheet-bar history-review-head">
        <div>
          <span className="pill">{part} · Review · Q{index}</span>
          <h2 className="serif review-question">{turns[0].question}</h2>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Close review" data-testid="close-review">
          <Icon name="close" />
        </button>
      </header>
      <div className="paper-scroll history-review-scroll">
        {turns.map((turn, i) => (
          <section key={turn.id} data-testid="history-segment">
            {turns.length > 1 ? <h3 className="kicker">{i === 0 ? "Main answer" : "Continuation"}</h3> : null}
            {i > 0 && <h3 className="serif">{turn.question}</h3>}
            <div className="coach history-coach"><ReviewBody turn={turn} /></div>
          </section>
        ))}
      </div>
    </section>
  );
  return inline ? content : <Modal label={`Review question ${index}`} onClose={onClose}>{content}</Modal>;
}
