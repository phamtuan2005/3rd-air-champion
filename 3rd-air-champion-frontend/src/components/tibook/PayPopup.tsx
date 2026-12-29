import { useState } from "react";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { formatPhone } from "../../util/formatPhone";
import { PayWays, payNote, takesVenmo, venmoPayUrl } from "../../util/payWays";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// Behind every "Pay" button: the two ways to pay, both at once (host,
// 2026-12-29: "when they tap on that the 2 methods: Zelle and Venmo will
// display"). Before this the only way was a text to the host asking how.
//
// TiBook takes no money and never says a stay is paid. The guest pays in their
// own app, the payment reaches TiMag (backend util/settlePayment), and the
// text that follows is what confirms it.
const PayPopup = ({
  ways,
  total,
  checkIns,
  hostName,
  onClose,
}: {
  ways: PayWays;
  // null when it could not be worked out: the ways to pay still show.
  total: number | null;
  checkIns: string[];
  hostName?: string;
  onClose: () => void;
}) => {
  const { theme } = useTiBookTheme();
  const { t } = useTiBookLang();
  const [copied, setCopied] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const hostShown = (hostName ?? "").trim().split(/\s+/)[0] || t("the host");
  const amount = total == null ? "" : Number.isInteger(total) ? `$${total}` : `$${total.toFixed(2)}`;
  // English whatever the guest reads TiBook in: TiMag reads the date in it.
  const note = payNote(checkIns);
  const qr = ways.venmoQr && !qrFailed ? (ways.venmoQr.startsWith("/") ? `${BACKEND_ENDPOINT}${ways.venmoQr}` : ways.venmoQr) : "";

  const copyNumber = () => {
    navigator.clipboard
      ?.writeText((ways.zellePhone ?? "").replace(/\D/g, ""))
      .then(() => setCopied(true))
      // The number is on screen to type: nothing to tell the guest.
      .catch(() => {});
  };

  const card = `rounded-xl border ${theme.line} px-3 py-3`;
  return (
    // Over the held-bookings popup and Your Bookings, which it is opened from.
    <div className={`tibook-type fixed inset-0 z-[135] flex items-center justify-center ${theme.scrim} p-4`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Pay")}
        className={`flex max-h-[85dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl ${theme.surface} shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex shrink-0 items-center justify-between gap-2 border-b ${theme.surfaceBorder} px-4 py-3`}>
          <p className={`text-lg font-bold ${theme.surfaceText}`}>{amount ? t("Pay {amount}", { amount }) : t("Pay")}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xl leading-none ${theme.surfaceMuted} ${theme.chromeHover}`}
          >
            &times;
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
          {ways.zellePhone && (
            <section className={card}>
              <h3 className={`text-sm font-bold ${theme.surfaceText}`}>Zelle</h3>
              <p className={`mt-0.5 text-xs ${theme.surfaceMuted}`}>{t("In your bank's app, send it to this number:")}</p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-lg font-bold ${theme.surfaceText}`}>{formatPhone(ways.zellePhone)}</p>
                  {ways.zelleName && <p className={`text-xs ${theme.surfaceMuted}`}>{ways.zelleName}</p>}
                </div>
                <button
                  type="button"
                  onClick={copyNumber}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.tagBorder} ${theme.tagBg} ${theme.textPrimary}`}
                >
                  {copied ? t("Copied") : t("Copy number")}
                </button>
              </div>
            </section>
          )}

          {takesVenmo(ways) && (
            <section className={card}>
              <h3 className={`text-sm font-bold ${theme.surfaceText}`}>Venmo</h3>
              {ways.venmoUsername && (
                <>
                  <p className={`text-xs ${theme.surfaceMuted}`}>@{ways.venmoUsername}</p>
                  <a
                    href={venmoPayUrl(ways.venmoUsername, total, note)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-2 block w-full rounded-lg ${theme.btn} ${theme.btnHover} py-2.5 text-center text-sm font-bold text-white`}
                  >
                    {t("Open Venmo")}
                  </a>
                </>
              )}
              {qr && (
                <>
                  {/* A phone cannot point its camera at its own screen, so with
                      a name to open, the code is for a second device. */}
                  <p className={`mt-2 text-xs ${theme.surfaceMuted}`}>
                    {ways.venmoUsername ? t("Or scan this code with another phone:") : t("Scan this code with your phone:")}
                  </p>
                  {/* White behind it in every look: a code on a dark sheet does not scan. */}
                  <img
                    src={qr}
                    alt={t("Venmo QR code")}
                    onError={() => setQrFailed(true)}
                    className="mx-auto mt-2 max-h-64 w-auto max-w-full rounded-lg bg-white object-contain p-2"
                  />
                </>
              )}
            </section>
          )}

          <p className={`text-xs leading-relaxed ${theme.surfaceText3}`}>
            {t("Please write “{note}” in the note, so {host} can match it to your stay.", { note, host: hostShown })}{" "}
            {t("You'll get a text once your payment is confirmed.")}
          </p>
        </div>
      </div>
    </div>
  );
};

export default PayPopup;
