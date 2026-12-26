import { useState } from "react";
import type { Role } from "../auth";

const TOURS: Record<Role, { title: string; copy: string }[]> = {
  worker: [
    {
      title: "Karibu. I am Nia.",
      copy: "I will walk you through Kipato. Your M-Pesa statement stays on this device. A landlord never sees the raw file.",
    },
    {
      title: "Open a statement privately",
      copy: "Start with orders, then open Wanjiru, Chebet, Amina or Brian. Loans and refunds stay out of provable income. That view is only for you.",
    },
    {
      title: "Prove a threshold, not a life story",
      copy: "When you are ready, make a proof for “at least KES X a month”. The verifier learns pass or fail, and who signed the totals.",
    },
  ],
  verifier: [
    {
      title: "You ask for a rule, not a statement",
      copy: "Set rent, the multiple, and the months. Kipato turns that into a threshold such as KES 45,000 for 3 months.",
    },
    {
      title: "Paste the applicant’s proof",
      copy: "The proof has no clients, no balances and no transactions. If a worker already made one in this browser, it will be waiting here.",
    },
    {
      title: "Keep the Stellar receipt",
      copy: "The contract checks the proof. You keep the transaction hash for the file. AI does not decide trust.",
    },
  ],
  agent: [
    {
      title: "Screen several people without reading statements",
      copy: "Write the rule in plain language. The agent turns it into a threshold and asks each applicant for a proof.",
    },
    {
      title: "Three sample applicants",
      copy: "Amina, Brian and Chebet are invented people. Their statements are parsed in this browser, then proofs are checked on Stellar.",
    },
    {
      title: "A small fee per check",
      copy: "The live path pays USDC over x402. If the wallet has no testnet USDC, the check still records that payment was not completed.",
    },
  ],
};

export function Onboarding({
  role,
  name,
  onDone,
}: {
  role: Role;
  name: string;
  onDone: () => void;
}) {
  const slides = TOURS[role];
  const [index, setIndex] = useState(0);
  const slide = slides[index]!;
  const last = index === slides.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="tour-card rise">
        <img src="/art/nia.jpg" alt="" />
        <p className="eyebrow">
          Step {index + 1} of {slides.length}
        </p>
        <h2 id="tour-title">{slide.title}</h2>
        <p>
          {name}, {slide.copy}
        </p>
        <div className="tour-dots" aria-hidden="true">
          {slides.map((item, dot) => (
            <span key={item.title} className={dot === index ? "on" : undefined} />
          ))}
        </div>
        <div className="tour-actions">
          <button type="button" className="text-btn" onClick={onDone}>
            Skip
          </button>
          {index > 0 ? (
            <button type="button" className="btn ghost" onClick={() => setIndex(index - 1)}>
              Back
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (last) onDone();
              else setIndex(index + 1);
            }}
          >
            {last ? "Start" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
