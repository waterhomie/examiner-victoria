import { useMemo } from "react";
import { topFix } from "../../utils/feedbackView.js";
import { parseReport } from "../../utils/reportView.js";
import { countWords, questionsFor } from "../../utils/sessionView.js";
import { Icon } from "../ui.jsx";

function SessionTrend({ turns, evidence }) {
  const questions = questionsFor(turns);
  if (!questions.length) return null;
  const hasContinuation = questions.some((question) => question.turns.length > 1);
  const summary = hasContinuation
    ? (evidence || "").replace(/^(\d+) scored answers,/, `${questions.length} ${questions.length === 1 ? "question" : "questions"}, $1 submissions,`)
    : evidence;
  const groups = new Map();
  let max = 1;
  for (const { part, index, turns: segments } of questions) {
    const words = segments.reduce((sum, turn) => sum + (turn.feedback?.word_count ?? countWords(turn.answer)), 0);
    if (!groups.has(part)) groups.set(part, []);
    groups.get(part).push({ index, words });
    max = Math.max(max, words);
  }
  return (
    <section className="recap-block session-trend" aria-label="This session">
      <p className="kicker">THIS SESSION</p>
      {summary ? <p className="hint">{summary}</p> : null}
      {questions.length > 1 || !evidence ? (
        <div className="trend-groups">
          {[...groups].map(([part, items]) => (
            <div className="trend-group" key={part}>
              <b className="hint">{part} · Words per question</b>
              <div className="trend">
                {items.map(({ index, words }) => (
                  <div className="trend-col" key={index}>
                    <span className="trend-bar" style={{ height: `${Math.max(8, (words / max) * 64)}px` }} />
                    <b>Q{index}</b>
                    <small>{words}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {hasContinuation ? (
        <p className="hint">Part 2 Q1 includes your continuation.</p>
      ) : null}
    </section>
  );
}

export function RecapScreen({ state, voiceNotice, desktop = false, onRetry, onHome, onDownload, onListen }) {
  const { report, reportStatus, turns } = state;
  const parsed = useMemo(() => parseReport(report), [report]);
  const phrases = useMemo(() => {
    const fromTurns = turns.map((turn) => topFix(turn.feedback)).filter((fix) => fix?.to).map((fix) => fix.to);
    const examples = new Set(parsed.examples.map((example) => example.better));
    return [...new Set(fromTurns)].filter((phrase) => !examples.has(phrase)).slice(0, 6);
  }, [parsed.examples, turns]);

  const layout = desktop ? " recap-desktop" : "";

  if (reportStatus === "loading" || (reportStatus === "idle" && !report)) {
    return (
      <main className={"screen ink recap-loading" + layout} data-testid="recap-loading">
        <div className="call-body">
          <div className="spinner" aria-hidden="true" />
          <h1 className="serif call-name">Writing your recap…</h1>
          <p className="call-sub">This takes about 20 seconds.</p>
        </div>
      </main>
    );
  }

  if (reportStatus === "failed" && !report) {
    return (
      <main className={"screen paper recap" + layout} data-testid="recap-failed">
        <div className="paper-scroll">
          <h2 className="serif review-question">We couldn't make your recap.</h2>
          <p className="hint">Your answers are still saved on this device.</p>
        </div>
        <footer className="cta">
          <button className="btn ghost" type="button" onClick={onHome}>Home</button>
          <button className="btn main" type="button" onClick={onRetry}>Try again</button>
        </footer>
      </main>
    );
  }

  return (
    <main className={"screen paper recap" + layout} data-testid="recap-screen">
      <div className="paper-scroll recap-scroll">
        {voiceNotice}
        <section className="recap-hero ink">
          <p className="kicker">{state.trainingMode === "mock" ? "MOCK REPORT" : "PRACTICE RECAP"} · ONE THING TO FIX TODAY</p>
          <h1 className="serif">{parsed.oneThing || "Keep practising full answers with a reason and an example."}</h1>
        </section>

        {parsed.ok ? (
          <>
            <section className="criteria" aria-label="Four criteria">
              {parsed.criteria.map((criterion) => (
                <article key={criterion.key} className={`criterion${criterion.muted ? " is-muted" : ""}`}>
                  <b>{criterion.title}</b>
                  <p>{criterion.comment || "Not enough evidence yet."}</p>
                </article>
              ))}
            </section>

            <SessionTrend turns={turns} evidence={parsed.evidence} />

            {parsed.problems.length ? (
              <section className="recap-block" aria-label="Recurring issues">
                <p className="kicker">RECURRING ISSUES</p>
                <ol className="tasks">
                  {parsed.problems.map((problem, i) => <li key={i}>{problem}</li>)}
                </ol>
              </section>
            ) : null}

            {parsed.examples.length ? (
              <section className="recap-block" aria-label="Corrected examples">
                <p className="kicker">CORRECTED EXAMPLES</p>
                {parsed.examples.map(({ original, better }, i) => (
                  <div className="recap-example" key={i}>
                    <p className="hint">Original</p>
                    <p className="serif">{original}</p>
                    <p className="hint">Natural version</p>
                    <div className="more-row">
                      <p className="serif">{better}</p>
                      <button className="spk" type="button" onClick={() => onListen(better)} aria-label={`Listen to example ${i + 1}`}>
                        <Icon name="speaker" size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            ) : null}

            {phrases.length ? (
              <section className="recap-block" aria-label="Phrases to keep">
                <p className="kicker">PHRASES TO KEEP</p>
                <ul className="phrases">
                  {phrases.map((phrase) => (
                    <li key={phrase}>
                      <span className="serif">{phrase}</span>
                      <button className="spk" type="button" onClick={() => onListen(phrase)} aria-label={`Listen: ${phrase}`}>
                        <Icon name="speaker" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {parsed.tasks.length ? (
              <section className="recap-block" aria-label="Next time">
                <p className="kicker">NEXT TIME</p>
                <ol className="tasks">
                  {parsed.tasks.map((task, i) => <li key={i}>{task}</li>)}
                </ol>
              </section>
            ) : null}

            {parsed.band ? (
              <section className="recap-block band" aria-label="Band estimate">
                <p className="kicker">ROUGH BAND ESTIMATE</p>
                <p>{parsed.band}</p>
              </section>
            ) : null}
          </>
        ) : (
          <pre className="raw-report">{report}</pre>
        )}

        <p className="disclaimer">Practice feedback only. Not an official IELTS score.</p>
      </div>

      <footer className="cta">
        <button className="btn ghost" type="button" onClick={onDownload} aria-label="Download record">
          <Icon name="download" size={16} />
          Save
        </button>
        <button className="btn main" type="button" onClick={onHome} data-testid="practise-again">
          Practise again
        </button>
      </footer>
    </main>
  );
}
