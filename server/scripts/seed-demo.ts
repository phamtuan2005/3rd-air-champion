// Adds one physics material with a hand-written summary, overview, quiz and
// mock exam, so the app can be tried (and its pages checked) without an API
// key and without paying for a generation. Run: npm run seed:demo -w server
import { StudyOptionsSchema, type StudyContentByKind, type StudyKind } from "@tilearn/shared";
import { config } from "../src/config.js";
import { MaterialStore } from "../src/store.js";

const summary: StudyContentByKind["summary"] = {
  title: "Newton's laws of motion",
  summary: `## The three laws

**First law.** An object stays at rest or moves at constant velocity unless a resultant force acts on it. Constant velocity means *no* resultant force, not *no* forces.

**Second law.** The resultant force equals the rate of change of momentum. For constant mass this is $F = ma$.

**Third law.** If body A exerts a force on body B, then B exerts a force on A that is equal in size, opposite in direction, and of the same type.

## Free-body diagrams

Draw only the forces acting **on** the object you are studying. Resolve them along the direction of motion and at right angles to it, then apply $\\sum F = ma$ in each direction.

$$
\\sum F_x = ma_x \\qquad \\sum F_y = ma_y
$$`,
  key_terms: [
    { term: "Resultant force", definition: "The single force with the same effect as all the forces on an object combined." },
    { term: "Inertia", definition: "An object's resistance to a change in its motion. It depends on mass." },
    { term: "Weight", definition: "The gravitational force on an object, $W = mg$ with $g = 9.81\\,\\text{N kg}^{-1}$ near Earth's surface." },
  ],
  key_formulas: [
    { name: "Newton's second law", latex: "F = ma", meaning: "$F$ resultant force (N), $m$ mass (kg), $a$ acceleration (m s⁻²)" },
    { name: "Momentum", latex: "p = mv", meaning: "$p$ momentum (kg m s⁻¹), $v$ velocity (m s⁻¹)" },
    { name: "Force as change of momentum", latex: "F = \\frac{\\Delta p}{\\Delta t}", meaning: "Holds even when mass changes, e.g. a rocket losing fuel" },
  ],
  common_mistakes: [
    "Putting a third-law pair on the same free-body diagram. The two forces act on **different** objects, so they never cancel.",
    "Using mass in kg where weight in N is needed: the weight of a 2 kg bag is $19.6\\,\\text{N}$, not $2\\,\\text{N}$.",
  ],
};

const overview: StudyContentByKind["overview"] = {
  title: "Newton's laws: how it fits together",
  big_picture: "Newton's laws connect the forces on an object to how its motion changes. Almost every mechanics question, from lifts to satellites, starts with a free-body diagram and $F = ma$.",
  prerequisites: ["Vectors and resolving into components", "SUVAT equations", "Units and prefixes"],
  topics: [
    {
      name: "Forces and free-body diagrams",
      description: "Identifying every force on one object and drawing it to scale and direction.",
      key_points: ["Weight, normal contact force, friction, tension, drag", "Only forces **on** the object"],
      exam_weight: "high",
    },
    {
      name: "Second law and momentum",
      description: "Linking resultant force to acceleration, and to the rate of change of momentum.",
      key_points: ["$F = ma$ for constant mass", "$F = \\Delta p / \\Delta t$ in general"],
      exam_weight: "high",
    },
    {
      name: "Third-law pairs",
      description: "Recognising interaction pairs and why they do not cancel.",
      key_points: ["Same size, opposite direction, same type", "Act on different bodies"],
      exam_weight: "medium",
    },
  ],
  connections: [
    "The first law is the special case of the second law with $F = 0$.",
    "Conservation of momentum follows from the third law: equal and opposite forces for equal times give equal and opposite changes in momentum.",
  ],
  revision_order: [
    { step: "Free-body diagrams", why: "Every other question depends on getting the forces right." },
    { step: "Second law", why: "Turns a diagram into numbers." },
    { step: "Third law and momentum", why: "Builds on both, and is where the trickier questions sit." },
  ],
};

const quiz: StudyContentByKind["quiz"] = {
  title: "Newton's laws quiz",
  questions: [
    {
      question: "A car travels along a straight road at a constant $25\\,\\text{m s}^{-1}$. What is the resultant force on it?",
      options: ["Zero", "Forwards, equal to the engine's driving force", "Backwards, equal to air resistance", "It depends on the car's mass"],
      correct_option: 0,
      explanation: "Constant velocity means zero acceleration, so by $F = ma$ the resultant force is zero. The driving force and the resistive forces are both there, but they balance.",
      topic: "First law",
    },
    {
      question: "A resultant force of $12\\,\\text{N}$ acts on a $4.0\\,\\text{kg}$ trolley. What is its acceleration?",
      options: ["$48\\,\\text{m s}^{-2}$", "$0.33\\,\\text{m s}^{-2}$", "$3.0\\,\\text{m s}^{-2}$", "$8.0\\,\\text{m s}^{-2}$"],
      correct_option: 2,
      explanation: "$a = F/m = 12 / 4.0 = 3.0\\,\\text{m s}^{-2}$. Multiplying instead of dividing gives 48; dividing the wrong way round gives 0.33.",
      topic: "Second law",
    },
    {
      question: "A book rests on a table. Which force forms a Newton's third-law pair with the book's weight?",
      options: [
        "The normal contact force of the table on the book",
        "The gravitational pull of the book on the Earth",
        "The normal contact force of the book on the table",
        "Friction between the book and the table",
      ],
      correct_option: 1,
      explanation: "A third-law pair is the same type of force acting on the other body. Weight is the Earth's gravitational pull on the book, so its pair is the book's gravitational pull on the Earth. The table's push is equal and opposite only because the book is in equilibrium.",
      topic: "Third law",
    },
  ],
};

const exam: StudyContentByKind["exam"] = {
  title: "Mechanics: Newton's laws — mock paper",
  duration_minutes: 30,
  instructions: "Answer **all** questions. Take $g = 9.81\\,\\text{N kg}^{-1}$. Show your working: marks are given for method.",
  questions: [
    {
      prompt: "A lift of mass $800\\,\\text{kg}$ accelerates upwards at $1.5\\,\\text{m s}^{-2}$.\n\n(a) Draw a free-body diagram for the lift.\n\n(b) Calculate the tension in the cable.",
      marks: 4,
      topic: "Second law",
      mark_scheme: [
        { point: "Diagram: tension upwards, weight downwards, tension arrow longer", marks: 1 },
        { point: "Uses $T - mg = ma$", marks: 1 },
        { point: "Substitutes: $T = 800 \\times (9.81 + 1.5)$", marks: 1 },
        { point: "$T = 9.0 \\times 10^{3}\\,\\text{N}$ (9048 N)", marks: 1 },
      ],
      worked_solution: "Upwards is positive. The resultant force is $T - mg$, so\n\n$$T - mg = ma \\Rightarrow T = m(g + a) = 800 \\times (9.81 + 1.5) = 9048\\,\\text{N} \\approx 9.0 \\times 10^{3}\\,\\text{N}$$",
    },
    {
      prompt: "A $0.15\\,\\text{kg}$ ball hits a wall at $8.0\\,\\text{m s}^{-1}$ and rebounds at $6.0\\,\\text{m s}^{-1}$. It is in contact with the wall for $0.020\\,\\text{s}$. Calculate the average force the wall exerts on the ball.",
      marks: 3,
      topic: "Momentum",
      mark_scheme: [
        { point: "Change in velocity includes the change of direction: $\\Delta v = 14\\,\\text{m s}^{-1}$", marks: 1 },
        { point: "$\\Delta p = 0.15 \\times 14 = 2.1\\,\\text{kg m s}^{-1}$", marks: 1 },
        { point: "$F = 2.1 / 0.020 = 105\\,\\text{N}$, directed away from the wall", marks: 1 },
      ],
      worked_solution: "Take away from the wall as positive: $u = -8.0$, $v = +6.0\\,\\text{m s}^{-1}$.\n\n$$\\Delta p = m(v - u) = 0.15 \\times 14 = 2.1\\,\\text{kg m s}^{-1}$$\n\n$$F = \\frac{\\Delta p}{\\Delta t} = \\frac{2.1}{0.020} = 105\\,\\text{N} \\text{ away from the wall}$$",
    },
  ],
};

const store = new MaterialStore(config.dataDir);
const material = await store.create({
  subject: "physics",
  title: "Demo: Newton's laws",
  source: { kind: "topic", topic: "Newton's laws of motion" },
});
const options = StudyOptionsSchema.parse({ examMinutes: 30 });
const contents: { [K in StudyKind]: StudyContentByKind[K] } = { summary, overview, quiz, exam };
for (const kind of Object.keys(contents) as StudyKind[]) {
  await store.saveStudy(material.id, { kind, options, generatedAt: new Date().toISOString(), content: contents[kind] });
}
console.log(`Added "${material.title}" (${material.id}) to ${config.dataDir}`);
