import { SUBJECTS } from "@tilearn/shared";
import { Link } from "react-router-dom";

export function Home() {
  return (
    <>
      <section className="hero">
        <h1>Revise from your own notes</h1>
        <p className="lede">
          Upload a worksheet, lecture slides or a photo of the board. TiLearn turns it into a summary, an overview of the
          topic, a quiz and a mock exam with a mark scheme.
        </p>
      </section>

      <div className="subject-grid">
        {Object.values(SUBJECTS).map((subject) => (
          <Link key={subject.id} to={`/${subject.id}`} className={`subject-card subject-${subject.id}`}>
            <span className="subject-name">{subject.name}</span>
            <span className="subject-tagline">{subject.tagline}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
