import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fitsWithin } from "../../util/fitsOnScreen";

/*
 * Says `full` when it fits on one line in the space it is given, and `short`
 * when it would be cut off.
 *
 * Written for Hero's month line. With several rooms picked it named every one
 * — "Cozy or Cute or King or Queen · 12 nights open" — and on a phone the line
 * ran past the edge and the guest saw half a room name and no night count.
 * The host asked for "4 rooms selected" instead whenever the names do not fit
 * (2026-12-11). Names when they fit, because a named room says more than a
 * number.
 *
 * It measures a hidden copy of `full`, not what is on screen: measuring what is
 * shown would see the short form fit and switch back to the long one, and the
 * line would flicker between the two.
 */
const FitsOr = ({ full, short, className = "" }: { full: ReactNode; short: ReactNode; className?: string }) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const probe = probeRef.current;
    if (!box || !probe) return;
    const check = () => setFits(fitsWithin(probe.getBoundingClientRect().width, box.getBoundingClientRect().width));
    check();
    // The box resizes when the phone turns or the month name beside it
    // changes length; the probe when a web font arrives late.
    const ro = new ResizeObserver(check);
    ro.observe(box);
    ro.observe(probe);
    return () => ro.disconnect();
  }, [full]);

  return (
    // min-w-0 flex-1: in a flex row it takes what is left and no more, so its
    // width is the space the line really has. A block elsewhere does the same.
    <span ref={boxRef} className={`relative block min-w-0 flex-1 whitespace-nowrap ${className}`}>
      <span ref={probeRef} aria-hidden className="invisible absolute left-0 top-0 w-max whitespace-nowrap">
        {full}
      </span>
      {fits ? full : short}
    </span>
  );
};

export default FitsOr;
