export type Role = "worker" | "verifier" | "agent";

export type Session = {
  role: Role;
  name: string;
  sample?: string;
};

const KEY = "kipato-session";

export const DEMO_USERS: Record<Role, { name: string; blurb: string; sample?: string }[]> = {
  worker: [
    { name: "Wanjiru Njeri", blurb: "TikTok shoe seller · loans and refunds on the sample", sample: "wanjiru-statement.txt" },
    { name: "Chebet Kiptoo", blurb: "Clear pass on the sample statement", sample: "chebet-statement.txt" },
    { name: "Amina Otieno", blurb: "Pass on the sample statement", sample: "amina-statement.txt" },
    { name: "Brian Otieno", blurb: "One month below the rent rule", sample: "brian-statement.txt" },
  ],
  verifier: [{ name: "Wanjiku Mwangi", blurb: "Property manager checking a rent rule" }],
  agent: [{ name: "Kipato screening agent", blurb: "Rule-based mode, no AI key required" }],
};

export function readSession(): Session | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Session;
    if (!parsed.role || !parsed.name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSession(session: Session): void {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  sessionStorage.removeItem(KEY);
}

export function dashboardPath(role: Role): string {
  return `/app/${role}`;
}

export function portraitFor(name: string): string {
  if (name.startsWith("Wanjiru")) return "/art/hero-worker.jpg";
  if (name.startsWith("Chebet")) return "/art/chebet.jpg";
  if (name.startsWith("Amina")) return "/art/amina.jpg";
  if (name.startsWith("Brian")) return "/art/brian.jpg";
  if (name.startsWith("Wanjiku")) return "/art/wanjiku.jpg";
  if (name.toLowerCase().includes("agent")) return "/art/agent.jpg";
  return "/art/nia.jpg";
}

const TOUR_PREFIX = "kipato-tour-";

export function tourSeen(role: Role): boolean {
  return sessionStorage.getItem(`${TOUR_PREFIX}${role}`) === "1";
}

export function markTourSeen(role: Role): void {
  sessionStorage.setItem(`${TOUR_PREFIX}${role}`, "1");
}

export function resetTour(role: Role): void {
  sessionStorage.removeItem(`${TOUR_PREFIX}${role}`);
}
