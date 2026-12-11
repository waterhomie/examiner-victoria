import { SCREENS } from "../state/initialState.js";
import { MarkingScreen } from "./screens/MarkingScreen.jsx";
import { RetakeScreen } from "./screens/RetakeScreen.jsx";
import { ReviewScreen } from "./screens/ReviewScreen.jsx";

export function SessionWorkspace({
  state, desktop, exam, complete, retakeTurn, controller, reviewDisabled,
  feedbackHidden, onHideFeedback, onEnd,
}) {
  if (desktop && state.trainingMode === "mock") return <div className="desk desk-mock">{exam}</div>;

  const active = state.turns.find((turn) => turn.id === state.activeTurnId)
    || (desktop ? state.turns.findLast((turn) => turn.feedback?.coaching) : null);
  let panel;
  if (desktop ? state.marking : state.screen === SCREENS.MARKING) {
    panel = <MarkingScreen marking={state.marking} />;
  } else if (desktop ? state.retake?.text && retakeTurn : state.screen === SCREENS.RETAKE) {
    panel = (
      <RetakeScreen turn={retakeTurn} retake={state.retake} complete={complete} embedded={desktop}
        onTryAgain={() => controller.startRetake(retakeTurn.id)} onNext={controller.goNext} />
    );
  } else if (desktop ? active?.feedback?.coaching : state.screen === SCREENS.REVIEW) {
    panel = (
      <ReviewScreen turn={active} index={state.turns.indexOf(active) + 1} complete={complete} embedded={desktop}
        onHide={desktop && !complete ? onHideFeedback : undefined}
        retakeDisabled={desktop && (reviewDisabled || state.sheet === "type")}
        onRetake={() => controller.startRetake(active.id)} onNext={controller.goNext}
        onListen={controller.listen} onEnd={onEnd} busy={state.busy} />
    );
  }
  if (!desktop) return panel || exam;
  const showFeedback = !feedbackHidden || complete;
  return (
    <div className={"desk" + (showFeedback ? "" : " is-feedback-hidden")}>
      {exam}
      {showFeedback ? (
        <aside className="desk-feedback" aria-label="Answer feedback">
          {panel || (
            <main className="screen paper desk-empty">
              <p className="kicker">REVIEW</p>
              <p className="serif">Your feedback will appear here after each answer.</p>
            </main>
          )}
        </aside>
      ) : null}
    </div>
  );
}
