import { useLayoutEffect, useState } from "react";
import { PRACTICE_TYPES, TRAINING_MODES } from "../../config/appConfig.js";
import { greeting, isSessionComplete, progressFor, questionsFor } from "../../utils/sessionView.js";
import { Icon } from "../ui.jsx";
import { Sheet } from "../Sheets.jsx";
import { Clara, Logo, MicLabel, Ribbons } from "../CoachLayout.jsx";
import record from "../../assets/record.svg";
import underline from "../../assets/underline.svg";

function TopicBrowser({ options, selected, showPreview, title, onSelect, onClose }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = [...new Set(options.map(item => item.category).filter(Boolean))];
  const filtered = options.filter(item => (!category || item.category === category)
    && item.label.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Sheet title={title} onClose={onClose} testId="topic-browser">
      <div className="browser-tools">
        <input type="search" aria-label="Search" placeholder="Search…" value={query} onChange={e => setQuery(e.target.value)} />
        {categories.length > 0 && (
          <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map(name => <option key={name}>{name}</option>)}
          </select>
        )}
      </div>
      <div className="bank-options">
        <button aria-pressed={!selected} onClick={() => onSelect("")}>Any</button>
        {filtered.map(item => (
          <div key={item.label}>
            <button aria-pressed={item.label === selected} onClick={() => onSelect(item.label)}>
              {item.label}{item.label === selected && <Icon name="check" />}
            </button>
            {showPreview && item.preview && <details><summary>Preview</summary><p>{item.preview}</p></details>}
          </div>
        ))}
        {!filtered.length && <p role="status">No matches. Try another keyword or category.</p>}
      </div>
    </Sheet>
  );
}

function ContinueCard({ resume, onResume, mock, type, selected }) {
  const session = resume?.session;
  const recap = resume && (resume.atRecap || resume.report || (!resume.reviewTurnId && isSessionComplete(session)));
  const reviewing = resume && questionsFor(resume.turns || []).find(q => q.turns.some(t => t.id === resume.reviewTurnId));
  const progress = progressFor(reviewing ? { ...session, phase: reviewing.turns[0].phase } : session);
  const title = resume ? (recap ? "Your recap" : progress.label === "Part 1" && session.part1_topic || progress.label)
    : selected || (mock ? type.mockTitle : "") || type.title;
  const mode = (resume ? resume.trainingMode === "mock" : mock) ? "Mock" : "Practice";
  const position = reviewing?.index || progress.current;
  return (
    <aside className="ongoing">
      <Ribbons />
      {/music|singing/i.test(title) ? <img className="album" src={record} alt="" /> :
        <div className="mic-art" aria-hidden="true"><Icon name="mic" size={64} strokeWidth={1.6} /></div>}
      <div className="inprogress"><i />{resume ? recap ? "Last session" : "In progress" : mode + " with Clara"}</div>
      <h2 title={title}>{title}</h2>
      <p>{resume ? recap ? mode : [progress.label !== title && progress.label, position && `Question ${position} of ${progress.total}`].filter(Boolean).join(" · ") || mode
        : type.meta || "Short questions about everyday life"}</p>
      {resume && <button onClick={onResume} data-testid="resume-session">
        {recap ? resume.report ? "Open recap" : "Retry recap" : "Resume"} <Icon name="arrow" />
      </button>}
    </aside>
  );
}

export function HomeScreen({ state, memo, resume, onChange, onStart, onResume, onRetryBank, onOpenSettings }) {
  const [sheet, setSheet] = useState("");
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const { trainingMode, practiceType, part1Topic, cueCardTitle, practiceOptions, questionBankSeason } = state;
  const seasons = practiceOptions.seasons || [];
  const season = seasons.find(option => option.id === (questionBankSeason || practiceOptions.default_season));
  const topics = season?.part1_topics || (practiceOptions.part1_topics || []).map(name => ({ name }));
  const cards = season?.cue_cards || practiceOptions.cue_cards || [];
  const interview = practiceType === "part1";
  const full = practiceType === "full";
  const selected = full ? "" : interview ? part1Topic : cueCardTitle;
  const options = (interview ? topics : cards).map(item => ({ ...item, label: item.name || item.title }));
  const mock = trainingMode === "mock";
  const type = PRACTICE_TYPES.find(item => item.value === practiceType);
  const close = () => setSheet("");
  const ready = state.bankStatus === "ready";
  const chooseSeason = id => {
    if (id !== season?.id) onChange({ questionBankSeason: id, part1Topic: "", cueCardTitle: "" });
    close();
  };
  return (
    <>
      <div className="coach" data-testid="home-screen">
        <header className="mast"><div className="shell">
          <Logo /><span className="product">IELTS Speaking</span><div className="grow" />
          {(resume || memo?.text) && <button className="link" aria-label="History" onClick={() => setSheet("history")}>
            <Icon name="history" /><span>History</span>
          </button>}
          <button className="round" aria-label="Settings" data-testid="open-settings" onClick={onOpenSettings}><Icon name="settings" size={21} /></button>
        </div></header>
        <main className="shell home">
          <div className="intro">
            <div className="eyebrow"><Icon name="sun" />{greeting()}</div>
            <h1>Ready to speak <em>again?<img className="swash" src={underline} alt="" /></em></h1>
          </div>
          <ContinueCard {...{ resume, onResume, mock, type, selected }} />
          <section className="setup">
            <div className="flex">
              <h2>New session</h2>
              <div className="tabs" role="group" aria-label="Mode">
                {TRAINING_MODES.map(mode => (
                  <button key={mode.value} aria-pressed={trainingMode === mode.value} onClick={() => onChange({ trainingMode: mode.value })}
                    data-testid={"mode-" + mode.value}>{mode.label}</button>
                ))}
              </div>
            </div>
            <p className="hint">{TRAINING_MODES.find(mode => mode.value === trainingMode)?.hint}</p>
            <div className="parts" role="group" aria-label="What to practise">
              {PRACTICE_TYPES.map((part, i) => (
                <button key={part.value} aria-pressed={type === part} onClick={() => onChange({ practiceType: part.value })}
                  data-testid={"part-" + part.value}>
                  <span className="particon"><Icon name={["chat","card","discuss","bars"][i]} size={24} /></span>
                  <span><small>{part.value === "full" ? "All parts" : part.label}</small>
                    <strong>{mock && part.mockTitle ? "Full mock" : part.title}</strong></span>
                  <span className="dur">{part.minutes}</span>
                </button>
              ))}
            </div>
            <div className="rows">
              {ready ? (
                <>
                  <button className="row" data-testid="question-bank-season" onClick={() => setSheet("season")}>
                    <Icon name="book" />Question bank<b>{season?.label.split(" · ")[0] || practiceOptions.question_bank_label}</b><Icon name="chevron" />
                  </button>
                  {!full && <button className="row" data-testid="topic-select" onClick={() => setSheet("topics")}>
                    <Icon name={interview ? "note" : "card"} />{interview ? "Topic" : "Cue card"}
                    <b className="topic-label">{selected || "Any"}</b><Icon name="chevron" />
                  </button>}
                </>
              ) : state.bankStatus === "failed" ? (
                <button className="row" onClick={onRetryBank} data-testid="retry-bank">Couldn’t load the question bank. Try again</button>
              ) : <p className="row" role="status">Loading the question bank…</p>}
            </div>
            <div className="dock">
              <button className="primary" disabled={!ready} data-testid="start-button" onClick={onStart}>
                <MicLabel>Start {trainingMode}</MicLabel>
              </button>
            </div>
          </section>
          <aside className="note">
            <div className="byline"><Clara /> Clara’s note</div>
            {memo?.text ? <><p data-testid="memo">“{memo.text}”</p>
              <button className="link" onClick={() => setSheet("history")}>From your last session <Icon name="arrow" size={16} /></button></> :
              <p>{mock ? "“Try to answer each question as you would in the exam.”" : "“Give a reason, then add one detail from your own life.”"}</p>}
          </aside>
        </main>
      </div>
      {sheet === "season" && (
        <Sheet title="Question bank" onClose={close}>
          <div className="bank-options">
            {seasons.map(item => (
              <button key={item.id} aria-pressed={item === season} onClick={() => chooseSeason(item.id)}>
                <span>{item.label}<small>{item.note}</small>
                  <small>{item.part1_topics.length} Part 1 topics · {item.cue_cards.length} cue cards</small></span>
                {item === season && <Icon name="check" />}
              </button>
            ))}
            {!seasons.length && <p>{practiceOptions.question_bank_label} · {topics.length} topics · {cards.length} cards</p>}
          </div>
        </Sheet>
      )}
      {sheet === "topics" && <TopicBrowser title={interview ? "Choose a topic" : "Choose a cue card"} options={options}
        selected={selected} showPreview={!mock && practiceType === "part2"} onClose={close}
        onSelect={value => { onChange(interview ? { part1Topic: value } : { cueCardTitle: value }); close(); }} />}
      {sheet === "history" && (
        <Sheet title="On this device" onClose={close}>
          <div className="bank-options">
            {memo?.text && <p>From last time · {memo.text}</p>}
            {resume && <button onClick={onResume}>Open saved session <Icon name="arrow" /></button>}
          </div>
        </Sheet>
      )}
    </>
  );
}
