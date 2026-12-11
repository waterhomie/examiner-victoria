import { Icon } from "../ui.jsx";
import { TranscriptSheet } from "../TranscriptSheet.jsx";

export function MarkingScreen({ marking }) {
  if (!marking) return null;
  return (
    <main className="screen paper marking" data-testid="marking-screen">
      <header className="bar"><span className="pill">Checking your answer</span></header>
      <div className="paper-scroll">
        <p className="kicker">QUESTION</p>
        <h2 className="serif review-question">{marking.question}</h2>
        <ol className="steps" aria-label="Progress">
          <li className="step step-done">
            <span className="step-dot" aria-hidden="true"><Icon name="check" size={12} strokeWidth={3} /></span>
            {marking.source === "audio" ? "Transcribed" : "Typed"}
          </li>
          <li className="step step-now"><span className="step-dot" aria-hidden="true" />Marking</li>
        </ol>
        <TranscriptSheet answer={marking.transcript} source={marking.source} pending />
      </div>
    </main>
  );
}
