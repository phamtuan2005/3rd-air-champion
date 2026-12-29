import { useRef, useState } from "react";
import { uploadRoomPhoto } from "../../../../util/roomOperations";
import { cleanVenmoUsername, venmoPayUrl } from "../../../../util/payWays";

// The host's Venmo, for TiBook's Pay screen and the booking confirmation.
//
// The QR code is the host's own picture, shown to guests as it is, never one
// TiMag draws from a typed name: a code with a slip in it looks right and
// sends the guest's money to a stranger. The name does what a code on the
// guest's own phone cannot: opens Venmo there, with the amount filled in.
const VenmoFields = ({
  username,
  qr,
  inputCls,
  onUsername,
  onQr,
}: {
  username: string;
  qr: string;
  inputCls: string;
  onUsername: (v: string) => void;
  onQr: (url: string) => void;
}) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const clean = cleanVenmoUsername(username);
  const backend = import.meta.env.VITE_BACKEND_ENDPOINT || "";

  const upload = async (file?: File) => {
    const token = localStorage.getItem("token");
    if (!file || !token) return;
    setUploading(true);
    setError("");
    try {
      // The same door the room photos go through, in a folder of its own.
      onQr(await uploadRoomPhoto(file, "venmo", token));
    } catch (e) {
      setError(typeof e === "string" ? e : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="venmo-name" className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
          Venmo name
        </label>
        <input
          id="venmo-name"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          className={inputCls}
          placeholder="@your-name"
          value={username}
          onChange={(e) => onUsername(e.target.value)}
        />
        {username.trim() && !clean ? (
          <p className="text-[11px] text-red-500">Type the name as Venmo shows it, like @your-name.</p>
        ) : clean ? (
          // Checked before a guest's money depends on it.
          <a href={venmoPayUrl(clean, null, "TT House")} target="_blank" rel="noopener noreferrer" className="text-[11px] font-semibold text-indigo-600 underline">
            Open @{clean} in Venmo to check it is you
          </a>
        ) : (
          <p className="text-[11px] text-gray-400">Gives guests an Open Venmo button with the amount filled in.</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Venmo QR code</span>
        {qr && (
          <img
            src={qr.startsWith("/") ? `${backend}${qr}` : qr}
            alt="Your Venmo QR code"
            className="max-h-56 self-start rounded-lg border border-gray-200 bg-white object-contain p-2"
          />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="px-3 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition disabled:opacity-50"
          >
            {uploading ? "Uploading…" : qr ? "Replace picture" : "Upload picture"}
          </button>
          {qr && (
            <button type="button" onClick={() => onQr("")} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md transition">
              Remove
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        <p className="text-[11px] text-gray-400">Guests see this picture as it is, so crop it to the code.</p>
        {error && <p className="text-[11px] text-red-500">{error}</p>}
      </div>
    </>
  );
};

export default VenmoFields;
