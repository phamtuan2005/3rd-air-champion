import { guestsInWords } from "../guestsInWords";

const says = (n: number, lines: string[]) => {
  for (const line of lines) expect([line, guestsInWords(line)]).toEqual([line, n]);
};

describe("how many a guest's message says are coming", () => {
  it("one", () =>
    says(1, [
      // David, 2026-12-30, the whole of it.
      "it will just be me. i used to live in Milpitas and plan to visit my parents graves and visit a few old places i used to go to frequently. thanks for the room.",
      "Just me!",
      "Hi, it's only me",
      "It'll be just myself for the night",
      "I'm traveling alone for work",
      "I will be by myself.",
      "Solo traveler here, thank you",
      "Just me, visiting my daughter at Stanford",
      "It's just 1 person",
      "Just me and I'll arrive at 9",
      "just me and my dog",
    ]));

  it("two or more", () => {
    says(2, [
      "There are 2 of us",
      "The two of us will arrive around 9",
      // Nadia, 2026-12-24.
      "We both would love to stay",
      "Me and my wife will arrive around 5pm",
      "My husband and I are visiting our son at Stanford",
      "Just me and my wife",
      "I'm traveling with my girlfriend.",
      "We are a couple from Portland",
      "Booked for 2 people",
      "Party of 2",
      "2 adults",
      "There are 2 of us. Is there a sofa bed?",
      "2 of us and we will arrive at 5",
    ]);
    says(3, ["there will be three of us", "2 adults and 1 child", "We are 3 people"]);
    says(4, ["Family of 4, arriving at 6", "all 4 of us", "2 adults, 2 kids"]);
  });

  it("nothing, when it is not plain", () =>
    says(0, [
      "Just staying for a day",
      "",
      "Is it ok for 3 people?",
      "Can 2 of us stay?",
      "There are 2 of us, maybe 3",
      "2 or 3 people",
      "2-3 people",
      "2 of us will arrive tonight and the other tomorrow",
      "One of us will arrive late",
      "Just me and my 2 kids",
      "Me and my wife and our baby",
      "Me, my wife and 2 kids",
      "Just me for now. My wife joins on Friday",
      "It's not just me",
      "It won't be just me",
      "Just me. We will check in at 5",
      "Last time it was just me",
      "I have a meeting with 4 people",
      "I'm going to a wedding with 200 guests",
      "There are 40 people",
      "The listing says it's for 2 guests",
      "2 nights, 1 car",
      "Just let me know",
      "Please leave me alone",
      "There are 2 of us. Sorry, there are 3 of us",
      "my wife and I, and 2 friends",
      "if it's just me, is it cheaper",
      "one more person is coming",
      "Just me and John",
      "just me plus one",
      "just me +1",
      "My wife and I and John",
      "2 adults and Maria",
      "I'm booking this for my parents. Just me paying",
      "My wife and I need a room for our guests",
    ]));
});
