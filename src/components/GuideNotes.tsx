import type { GuideExercise } from "../types";

/** Use the same source and order as the full guide, including the safety cues. */
export function GuideNotes({ exercise }: { exercise: GuideExercise }) {
  return (
    <>
      <section className="lesson-steps">
        <h3>動作步驟</h3>
        <ol>{exercise.instructions.map(text => <li key={text}>{text}</li>)}</ol>
      </section>
      <section className="lesson-cues">
        <h3>動作重點</h3>
        <ul>{exercise.cues.map(text => <li key={text}>{text}</li>)}</ul>
      </section>
    </>
  );
}
