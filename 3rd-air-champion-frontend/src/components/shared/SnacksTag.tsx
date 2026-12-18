/**
 * The arriving guest has stayed here before: put out the snacks for them.
 *
 * The host asked for this on the cleaner's own screen (2026-12-18: "This is
 * very important for the cleaners"). A returning guest finds a treat in the
 * room, and the person making the room up is the one who sets it out, so a
 * treat the host remembers and the cleaner never hears about is a treat
 * nobody gets.
 *
 * Worded as what to DO, like "Early check-in · clean first": the cleaner does
 * not need to know the guest's history, only that this room gets the bag.
 *
 * Its own solid line rather than a pale pill beside the headcount: the sofa
 * bed's pill is easy to read past, and a missed treat is the point of this tag.
 * Amber because TiMag already marks a returning guest's stay count in amber
 * ("↩ 3 stays"), and none of TiWork's other room tags use it.
 *
 * The icon is a drawn bag of snacks, not an emoji: there is no emoji for one,
 * and a cookie or popcorn would tell the cleaner to put out the wrong thing.
 */
export const SnackBagIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
    {/* The bag: a pillow shape, fuller in the middle like a sealed bag of chips. */}
    <path d="M6 5 Q12 3.6 18 5 Q19.6 12 18 19 Q12 20.4 6 19 Q4.4 12 6 5 Z" fill="currentColor" />
    {/* Crimped seals, top and bottom. */}
    <path
      d="M6 5 l1.5 -2 l1.5 2 l1.5 -2 l1.5 2 l1.5 -2 l1.5 2 l1.5 -2 l1.5 2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M6 19 l1.5 2 l1.5 -2 l1.5 2 l1.5 -2 l1.5 2 l1.5 -2 l1.5 2 l1.5 -2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* The label on the front of the bag. */}
    <circle cx="12" cy="12" r="3.4" fill="#fde68a" />
  </svg>
);

const SnacksTag = ({
  on,
  label = "Returning guest · put out snacks",
}: {
  on?: boolean;
  label?: string;
}) => {
  if (!on) return null;
  // Rounded corners and allowed to wrap, as EarlyCheckinTag's `wrap`: on a
  // narrow phone a pill that cannot shrink ran out of TiWork's room box.
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-amber-400 px-2 py-0.5 text-sm font-bold text-amber-950">
      <SnackBagIcon className="h-5 w-5 shrink-0" />
      {label}
    </span>
  );
};

export default SnacksTag;
