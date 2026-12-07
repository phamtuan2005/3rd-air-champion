import { useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { NEW_NIGHTS_MAX, refundTier, takenNights } from "../../util/stayChange";
import { sendStayChange, StayChangeKind, StayChangeRequest } from "../../util/stayChangeOperations";

// "Change or cancel" on one of the guest's stays in Your Bookings. It sends a
// REQUEST: the stay is untouched until the host moves or cancels it in TiMag,
// and the panel says so before the guest sends, so nobody books a flight
// thinking the new dates are already theirs.
//
// Before this, the only way was to find the chat, and type out which stay,
// which dates, and work out the refund from the policy text themselves.

interface Props {
  hostId: string;
  phone: string;
  stay: { date: string; room: string; roomName: string; duration: number };
  today: string;
  // Is the stay's room free on this night, by TiBook's one availability rule
  // (TiBook.tsx). Absent → no availability line, never a guess.
  roomFreeOn?: (night: string, roomId: string) => boolean;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  onSent: (r: StayChangeRequest) => void;
  onClose: () => void;
}

const StayChangePanel = ({ hostId, phone, stay, today, roomFreeOn, cancellationFullRefundDays, cancellationHalfRefundDays, onSent, onClose }: Props) => {
  const { theme } = useTiBookTheme();
  const { t, fmtDate } = useTiBookLang();
  const [kind, setKind] = useState<StayChangeKind>("reschedule");
  const [checkIn, setCheckIn] = useState(stay.date);
  const [checkOut, setCheckOut] = useState(format(addDays(parseISO(stay.date), stay.duration), "yyyy-MM-dd"));
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const nights = checkIn && checkOut ? differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn)) : 0;
  const sameAsBooked = checkIn === stay.date && nights === stay.duration;
  const datesOk = !!checkIn && checkIn >= today && nights >= 1 && nights <= NEW_NIGHTS_MAX && !sameAsBooked;
  const taken = datesOk && roomFreeOn
    ? takenNights(checkIn, nights, stay.date, stay.duration, (n) => roomFreeOn(n, stay.room))
    : [];

  const policyKnown = cancellationFullRefundDays != null && cancellationHalfRefundDays != null;
  const refund = policyKnown ? refundTier(stay.date, today, cancellationFullRefundDays!, cancellationHalfRefundDays!) : null;

  const send = async () => {
    setSending(true);
    setError("");
    try {
      const saved = await sendStayChange({
        host: hostId,
        guestPhone: phone,
        kind,
        stayDate: stay.date,
        room: stay.room,
        duration: stay.duration,
        ...(kind === "reschedule" ? { newDate: checkIn, newDuration: nights } : {}),
        note: note.trim(),
      });
      onSent(saved);
    } catch (e: any) {
      // The server's reasons are English; the guest reads these instead.
      const status = e?.response?.status;
      setError(
        status === 404
          ? t("We couldn't find this stay under your number. Please message us and we'll sort it out.")
          : status === 429
          ? t("That's a lot of changes for one day. Please message us instead.")
          : t("Something went wrong. Please try again.")
      );
    } finally {
      setSending(false);
    }
  };

  const dateInput = (value: string, onChange: (v: string) => void, min: string, label: string) => (
    <label className="flex flex-1 min-w-0 flex-col gap-1">
      <span className={`text-[11px] font-semibold uppercase tracking-wide ${theme.surfaceMuted2}`}>{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full border ${theme.line} ${theme.field} rounded-xl px-2.5 py-2 text-sm focus:outline-none ${theme.fieldFocus}`}
      />
    </label>
  );

  const tab = (k: StayChangeKind, label: string) => (
    <button
      type="button"
      onClick={() => { setKind(k); setError(""); }}
      className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold transition ${kind === k ? `${theme.btn} text-white` : `${theme.surfaceMuted}`}`}
    >
      {label}
    </button>
  );

  const canSend = kind === "cancel" || datesOk;

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border ${theme.tagBorder} ${theme.surface} p-3`}>
      <div className="flex items-center justify-between">
        <span className={`text-sm font-bold ${theme.textPrimary}`}>{t("Change or cancel this stay")}</span>
        <button type="button" onClick={onClose} className={`${theme.surfaceMuted2} ${theme.mutedHover} text-lg leading-none`} aria-label={t("Close")}>×</button>
      </div>

      <div className={`flex gap-1 rounded-full border ${theme.tagBorder} ${theme.tagBg} p-1`}>
        {tab("reschedule", t("Change dates"))}
        {tab("cancel", t("Cancel stay"))}
      </div>

      {kind === "reschedule" ? (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            {dateInput(checkIn, (v) => {
              // Keep the stay's length when the guest moves the first night,
              // so "the same stay a week later" is one change, not two.
              if (v && checkIn && nights >= 1) setCheckOut(format(addDays(parseISO(v), nights), "yyyy-MM-dd"));
              setCheckIn(v);
            }, today, t("Check-in"))}
            {dateInput(checkOut, setCheckOut, checkIn || today, t("Check-out"))}
          </div>
          {datesOk ? (
            <>
              <p className={`text-sm ${theme.surfaceText}`}>
                {fmtDate(parseISO(checkIn), "EEE, MMM d")} – {fmtDate(parseISO(checkOut), "EEE, MMM d")} · {t(nights !== 1 ? "{n} nights" : "{n} night", { n: nights })}
              </p>
              {roomFreeOn && (taken.length === 0 ? (
                <p className={`text-xs font-semibold ${theme.textPrimary}`}>
                  ✓ {t("{room} is free on those nights.", { room: stay.roomName })}
                </p>
              ) : (
                <p className={`rounded-xl border px-2.5 py-2 text-xs ${theme.alertFill} ${theme.alertBorder} ${theme.alertText}`}>
                  {t("{room} is taken on {dates}. Send it anyway and we'll look for another room for you.", {
                    room: stay.roomName,
                    dates: taken.map((n) => fmtDate(parseISO(n), "MMM d")).join(", "),
                  })}
                </p>
              ))}
            </>
          ) : (
            <p className={`text-xs ${theme.surfaceMuted2}`}>
              {sameAsBooked
                ? t("Pick the new dates you'd like.")
                : nights > NEW_NIGHTS_MAX
                ? t("For a stay longer than {n} nights, please message us.", { n: NEW_NIGHTS_MAX })
                : t("Check-out comes after check-in.")}
            </p>
          )}
        </div>
      ) : (
        refund && (
          <p className={`rounded-xl border px-2.5 py-2 text-sm ${refund.tier === "none" ? `${theme.alertFill} ${theme.alertBorder} ${theme.alertText}` : `${theme.tagBg} ${theme.tagBorder} ${theme.surfaceText}`}`}>
            {refund.tier === "full"
              ? t("Cancelling now, {n} days before check-in, gets you a full refund.", { n: refund.daysBefore })
              : refund.tier === "half"
              ? t("Cancelling now, {n} days before check-in, gets you a 50% refund.", { n: refund.daysBefore })
              : t("Cancelling now, this close to check-in, has no refund under the house policy. If your plans changed for a reason, tell us below.")}
          </p>
        )
      )}

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value.slice(0, 500))}
        rows={2}
        placeholder={t("Anything we should know? (optional)")}
        className={`w-full resize-none border ${theme.line} ${theme.field} rounded-xl px-3 py-2 text-sm focus:outline-none ${theme.fieldFocus}`}
      />

      <button
        type="button"
        disabled={!canSend || sending}
        onClick={send}
        className={`w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-white ${theme.btn} disabled:opacity-50`}
      >
        {sending ? "…" : kind === "cancel" ? t("Send cancellation request") : t("Send change request")}
      </button>
      <p className={`text-[11px] leading-relaxed ${theme.surfaceMuted2}`}>
        {kind === "cancel"
          ? t("We'll confirm in your chat. Until then, your stay is still booked.")
          : t("We'll confirm in your chat. Until then, your stay keeps its current dates.")}
      </p>
      {error && <p className={`text-xs ${theme.alertText2}`}>{error}</p>}
    </div>
  );
};

export default StayChangePanel;
