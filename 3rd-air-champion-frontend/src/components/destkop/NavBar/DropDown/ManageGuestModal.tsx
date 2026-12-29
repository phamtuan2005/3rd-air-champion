import { TIBOOK_ORIGIN } from "../../../../util/tibookSite";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FaChevronDown } from "react-icons/fa";
import { guestType } from "../../../../util/types/guestType";
import { roomType } from "../../../../util/types/roomType";
import RoomBadge from "../../../shared/RoomBadge";
import PickerModal, { PickerOption } from "../../../shared/PickerModal";
import CleanerAvatar from "../../../shared/CleanerAvatar";
import GuestCreditBox from "../../../shared/GuestCreditBox";
import { GUEST_AVATAR_PRESETS } from "../../../../util/guestAvatars";
import { toStoredPhone, withUsCodeDropped } from "../../../../util/formatPhone";
import { DANGER_BUTTON } from "../../../shared/dangerButton";
import { welcomeMessage } from "../../../../util/welcomeMessage";

const manageGuestSchema = z.object({
  name: z
    .string()
    .min(3, "Must be at least 3 characters long")
    .regex(/^[^!@#$%^&*()_+=[\]{};:"\\|,<>/?~]+$/, {
      message: "Name cannot contain a special character",
    }),
  phone: z.string().refine((val) => {
    const digits = val.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }, "Phone number must have between 10 and 15 digits."),
  email: z.string().optional(),
  notes: z.string().optional(),
});

type ManageGuestFormData = z.infer<typeof manageGuestSchema>;

// One field style for the whole modal. Previously every input repeated its own
// border and padding, which is how they drift apart.
const FIELD =
  "w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-gray-400 focus:outline-none";
const LABEL = "block text-xs font-semibold text-gray-600";

const prettyPhone = (raw?: string) => {
  const d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return raw ?? "";
};

interface ManageGuestModalProps {
  guests: guestType[];
  rooms: roomType[];
  onClose: () => void;
  onSave: (guest: guestType, onError: (msg: string) => void) => void;
  onAdd: (
    guest: {
      name: string;
      phone: string;
      email?: string;
      notes?: string;
      returning: boolean;
      // Rates set on the way in. A guest whose rate is agreed now but recorded
      // later gets their first booking at the room's base price, and nobody
      // notices until the money is already wrong.
      pricing?: { room: string; price: number }[];
    },
    onError: (msg: string) => void,
    // Called with the saved guest, rates included; the form then shows the
    // welcome screen instead of closing.
    onDone?: (guest: guestType) => void,
  ) => void;
  onDelete: (guestId: string, onError: (msg: string) => void) => void;
  // Who is sending — signs the welcome text.
  senderName?: string;
  // Opens straight on a blank guest, name and phone already filled — the way in
  // from a booking request by somebody who is not in the guest list yet. The
  // host confirms what the guest typed rather than retyping it.
  prefill?: { name: string; phone: string } | null;
  // Switches to the add form, seeded from a guest search that found nobody.
  onNewGuest?: (prefill: { name: string; phone: string }) => void;
}

const ManageGuestModal = ({
  guests,
  rooms,
  onClose,
  onSave,
  onAdd,
  onDelete,
  prefill,
  onNewGuest,
  senderName,
}: ManageGuestModalProps) => {
  // The guest just added, once saved with their rates. The form stays open on
  // it so the host can text a welcome with those rates straight away (host,
  // 2026-11-03) — closing on save left nowhere to offer it.
  const [added, setAdded] = useState<guestType | null>(null);
  // Adding, not editing. The guest picker, the avatar, the rates and Delete all
  // belong to an existing record, so none of them are shown — /guest/create
  // takes name, phone, email and notes and nothing else, and a form that
  // collects more than it can save is a form that loses work.
  const addMode = !!prefill;
  const selectableGuests = guests
    .filter((g) => g.name !== "AirBnB")
    .sort((a, b) => a.name.localeCompare(b.name));

  const activeRooms = [...rooms]
    .filter((r) => r.active)
    .sort((a, b) => a.name.localeCompare(b.name));

  // Per-room rates, held as STRINGS so "empty" and "0" stay different things.
  //
  // That distinction is the whole design here. An empty box means this guest has
  // no override and pays the room's own rate. A typed 0 means comped — and there
  // are real guests on deliberate $0 rates, so a blank must never be saved as
  // zero, nor a zero quietly turned into the room rate.
  const pricesFor = (guest?: guestType) => {
    const out: Record<string, string> = {};
    for (const room of rooms) {
      const existing = guest?.pricing?.find((p) => p.room === room.id);
      out[room.id] = existing ? String(existing.price) : "";
    }
    return out;
  };

  const [selectedGuestId, setSelectedGuestId] = useState<string>(
    selectableGuests[0]?.id ?? "",
  );
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingConfirm, setPendingConfirm] =
    useState<ManageGuestFormData | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [guestPickerOpen, setGuestPickerOpen] = useState(false);
  const [character, setCharacter] = useState("");
  // Closed by default. Eighteen faces is the largest thing on this form, and
  // the form is mostly opened to fix a phone number or a rate, not a picture.
  const [avatarOpen, setAvatarOpen] = useState(false);
  // Details, Price or Credits — "everything packed on one form is too much"
  // (host, 2026-12-05). Details and Price are two halves of ONE form with one
  // Save; Credits is a list managed on its own. Adding a guest has no tabs:
  // their rates are set on the way in, beside their name.
  const [tab, setTab] = useState<"details" | "price" | "credits">("details");

  const selectedGuest =
    selectableGuests.find((g) => g.id === selectedGuestId) ??
    selectableGuests[0];

  // In add mode, each room's usual rate, typed in (host, 2026-10-18: "load
  // default room rate"). Never seeded from selectedGuest here: that opened the
  // form with whichever guest sorts first already priced in, and their rates
  // were saved onto a different person.
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    prefill
      ? Object.fromEntries(rooms.map((r) => [r.id, r.price != null ? String(r.price) : ""]))
      : pricesFor(selectedGuest),
  );
  // Seeded from the guest on first render; kept in step by handleGuestChange.
  // Tabs only when editing someone; Credits never for the AirBnB placeholder,
  // whose stays are many people's.
  const tabbed = !addMode && !!selectedGuest;
  const canCredit = tabbed && selectedGuest!.name !== "AirBnB";
  // Credits picked, then the AirBnB guest: no Credits tab, so Details.
  const shown = tab === "credits" && !canCredit ? "details" : tab;
  const showDetails = !tabbed || shown === "details";
  const showPrice = !tabbed || shown === "price";
  const [characterInit, setCharacterInit] = useState(false);
  if (!characterInit && selectedGuest) {
    setCharacter(selectedGuest.character ?? "");
    setCharacterInit(true);
  }

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ManageGuestFormData>({
    resolver: zodResolver(manageGuestSchema),
    values: addMode
      ? { name: prefill!.name, phone: prefill!.phone, email: "", notes: "" }
      : {
          name: selectedGuest?.name ?? "",
          phone: selectedGuest?.phone ?? "",
          email: selectedGuest?.email ?? "",
          notes: selectedGuest?.notes ?? "",
        },
  });

  const handleGuestChange = (id: string) => {
    setSelectedGuestId(id);
    setErrorMessage("");
    setPendingConfirm(null);
    setConfirmDelete(false);
    const guest = selectableGuests.find((g) => g.id === id);
    setPrices(pricesFor(guest));
    setCharacter(guest?.character ?? "");
    setAvatarOpen(false);
    if (guest) {
      reset({
        name: guest.name,
        phone: guest.phone ?? "",
        email: guest.email ?? "",
        notes: guest.notes ?? "",
      });
    }
  };

  // Only rooms with something typed in. A blank box is "no override", which is
  // not the same as an override of zero and must not be sent as one.
  const pricingFromInputs = () =>
    activeRooms
      .filter((room) => (prices[room.id] ?? "").trim() !== "")
      .map((room) => ({ room: room.id, price: Number(prices[room.id]) }))
      // A new guest's boxes start at the room's usual rate, and what is in
      // the box is saved — all of it. Skipping the boxes left at the usual
      // rate was tried (2026-10-18), to keep the guest following the room's
      // price; the host pressed Add, found no rates on the guest, and read it
      // as the form ignoring them. A rate that falls behind a later room
      // price is the Rates modal's to catch.
      .filter((p) => Number.isFinite(p.price) && p.price >= 0);

  const onSubmit: SubmitHandler<ManageGuestFormData> = (data) => {
    setErrorMessage("");
    const cleaned = { ...data, phone: toStoredPhone(data.phone) };
    // Already known to be new — the request card only offers this for a phone
    // that matches nobody, so there is no name to confirm against.
    if (addMode) {
      onAdd(
        { ...cleaned, returning: true, pricing: pricingFromInputs() },
        (msg) => setErrorMessage(msg),
        (guest) => setAdded(guest),
      );
      return;
    }
    if (!selectedGuest) return;
    const nameExistsInList = selectableGuests.some(
      (g) => g.name === cleaned.name,
    );
    if (!nameExistsInList) {
      setPendingConfirm(cleaned);
      return;
    }
    onSave(
      { ...selectedGuest, ...cleaned, pricing: pricingFromInputs(), character },
      (msg) => setErrorMessage(msg),
    );
  };

  // The guest list as picker rows: name in bold, phone underneath. The phone is
  // what separates two guests with the same first name, so it belongs in the
  // list rather than only appearing after the choice is made.
  const guestOptions: PickerOption<string>[] = selectableGuests.map((g) => ({
    value: g.id,
    label: g.name,
    hint: prettyPhone(g.phone) || undefined,
    // Initials in a stable per-name colour — the same avatar the cleaners get,
    // so a person looks like a person everywhere in TiMag. Nothing to upload,
    // nothing stored: no photos on a disk whose filling up takes mongod with it,
    // and no guest faces held for a need that does not exist.
    node: <CleanerAvatar guest name={g.name} character={g.character} sizeClass="h-8 w-8" />,
    rowActive: "bg-gray-50 text-gray-900",
  }));

  return createPortal(
    <div
      className="modal-type fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="text-base font-bold text-gray-900">
            {added ? "Guest added" : addMode ? "New guest" : "Manage guest"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {added ? (
          (() => {
            // The rates as saved on the guest, in the form's room order.
            const rates = activeRooms
              .map((room) => ({ room: room.name, price: added.pricing?.find((p) => p.room === room.id)?.price }))
              .filter((r): r is { room: string; price: number } => typeof r.price === "number");
            const text = welcomeMessage({
              guestName: added.name,
              rates,
              // booktthouse.com, never the address TiMag happens to be open on: the host signs in on the old CloudFront address, and guests were sent links there (2026-12-18).
              bookUrl: `${TIBOOK_ORIGIN}/book`,
              sender: senderName,
            });
            return (
              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                  ✓ {added.name} added
                </p>
                {/* The text as it will go, so nothing about it is a surprise
                    once the phone's Messages app opens. */}
                <div>
                  <p className={LABEL}>Welcome text</p>
                  {/* overflow-wrap anywhere: the TiBook link has no spaces, and
                      without it the end ran off the box — "book got cut off"
                      (host, 2026-11-03). The text sent was always whole. */}
                  <p className="mt-1 whitespace-pre-line rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 [overflow-wrap:anywhere]">
                    {text}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-700"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    disabled={!added.phone}
                    onClick={() => {
                      window.location.href = `sms:${added.phone}?&body=${encodeURIComponent(text)}`;
                    }}
                    className="flex-1 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Text welcome message
                  </button>
                </div>
              </div>
            );
          })()
        ) : !addMode && selectableGuests.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">
            No returning guests found.
          </p>
        ) : (
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
            {addMode ? (
              <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs leading-relaxed text-blue-800">
                {/* Opened from a booking request or from a guest search that
                    found nobody, so it does not claim to know which. */}
                Check the details and set their rates before adding them — an
                avatar can be picked afterwards.
              </p>
            ) : (
            /* Guest selector — a picker, not a native select, which opens the
               OS wheel on a phone and looks nothing like the app. */
            <div>
              <label className={LABEL}>Guest</label>
              <button
                type="button"
                onClick={() => setGuestPickerOpen(true)}
                className="mt-1 flex w-full items-center gap-2 rounded-lg border border-gray-300 px-2.5 py-1.5 text-left"
              >
                <CleanerAvatar
                  guest
                  name={selectedGuest?.name ?? ""}
                  character={character}
                  sizeClass="h-8 w-8"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-900">
                    {selectedGuest?.name}
                  </span>
                  {selectedGuest?.phone && (
                    <span className="block text-[11px] leading-tight text-gray-500">
                      {prettyPhone(selectedGuest.phone)}
                    </span>
                  )}
                </span>
                <FaChevronDown size={10} className="shrink-0 text-gray-400" />
              </button>
            </div>
            )}

            {tabbed && (
              <div className={`grid gap-1 rounded-xl bg-gray-100 p-1 ${canCredit ? "grid-cols-3" : "grid-cols-2"}`}>
                {(canCredit ? (["details", "price", "credits"] as const) : (["details", "price"] as const)).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`rounded-lg py-1.5 text-sm font-semibold ${
                      shown === t ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                    }`}
                  >
                    {t === "details" ? "Details" : t === "price" ? "Price" : "Credits"}
                  </button>
                ))}
              </div>
            )}

            {/* Credits — saved on their own, not by the form's Save. Never for
                the AirBnB placeholder, whose stays are many people's. Keyed by
                guest so a half-typed amount never follows the host to the next
                guest picked. */}
            {tabbed && canCredit && shown === "credits" && (
              <GuestCreditBox key={selectedGuest!.id} guestId={selectedGuest!.id} />
            )}

            {/* Hidden, not removed, on the Credits tab: unmounting would drop
                anything typed here and not yet saved. */}
            <form
              className={`flex flex-col gap-3 ${tabbed && shown === "credits" ? "hidden" : ""}`}
              onSubmit={handleSubmit(onSubmit, (validationErrors) => {
                const first = Object.values(validationErrors)[0];
                setErrorMessage(
                  first?.message ?? "Please fix the errors above.",
                );
              })}
            >
              {/* The Details half. Hidden, not removed, on the other tabs, so
                  what is typed here survives a look at Price and is still
                  saved by the one Save below. */}
              <div className={showDetails ? "flex flex-col gap-3" : "hidden"}>
              <div>
                <label className={LABEL}>Name</label>
                <input type="text" className={`mt-1 ${FIELD}`} {...register("name")} />
                {errors.name && (
                  <span className="text-xs text-red-500">{errors.name.message}</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={LABEL}>Phone</label>
                  {(() => {
                    const field = register("phone");
                    return <input type="tel" className={`mt-1 ${FIELD}`} {...field} onChange={withUsCodeDropped(field.onChange)} />;
                  })()}
                  {errors.phone && (
                    <span className="text-xs text-red-500">{errors.phone.message}</span>
                  )}
                </div>
                <div>
                  <label className={LABEL}>Email</label>
                  <input type="email" className={`mt-1 ${FIELD}`} {...register("email")} />
                </div>
              </div>

              {!addMode && (
              <div>
                <label className={LABEL}>Avatar</label>
                {/* What they look like now, and a way in. The grid itself stays
                    shut until asked for. */}
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-gray-200 px-2.5 py-2">
                  <CleanerAvatar
                    guest
                    name={selectedGuest?.name ?? ""}
                    character={character}
                    sizeClass="h-9 w-9"
                  />
                  <span className="flex-1 text-xs text-gray-500">
                    {GUEST_AVATAR_PRESETS.find((p) => p.character === character)?.label ??
                      "Custom"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAvatarOpen((o) => !o)}
                    className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700"
                  >
                    {avatarOpen ? "Done" : "Change"}
                  </button>
                </div>

                {/* Every option drawn with THIS guest's name as the seed, so the
                    grid shows what they will actually look like rather than a
                    generic sample. Two guests picking the same look still get
                    different faces, because the name is part of the seed. */}
                <div
                  className={`mt-1.5 grid-cols-6 gap-1.5 rounded-xl border border-gray-200 p-2 ${
                    avatarOpen ? "grid" : "hidden"
                  }`}
                >
                  {GUEST_AVATAR_PRESETS.map((preset) => {
                    const selected = character === preset.character;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.label}
                        onClick={() => setCharacter(preset.character)}
                        className={`flex items-center justify-center rounded-lg p-0.5 transition-all ${
                          selected ? "ring-2 ring-gray-900" : "ring-1 ring-transparent hover:ring-gray-300"
                        }`}
                      >
                        <CleanerAvatar
                          guest
                          name={selectedGuest?.name ?? ""}
                          character={preset.character}
                          sizeClass="h-9 w-9"
                        />
                      </button>
                    );
                  })}
                </div>
                {avatarOpen && (
                  <p className="mt-1 text-[11px] leading-tight text-gray-400">
                    Drawn, not uploaded — nothing is stored but the choice. The first
                    option returns to plain initials.
                  </p>
                )}
              </div>
              )}

              <div>
                <label className={LABEL}>Notes</label>
                <textarea className={`mt-1 ${FIELD}`} rows={2} {...register("notes")} />
              </div>
              </div>

              {/* The Price half — this guest's own rate for each room. */}
              {activeRooms.length > 0 && showPrice && (
                <div>
                  <label className={LABEL}>Room rates</label>
                  <div className="mt-1 divide-y divide-gray-100 rounded-xl border border-gray-200">
                    {activeRooms.map((room) => (
                      <div key={room.id} className="flex items-center gap-2 px-2.5 py-2">
                        {/* The shared badge, so a room looks the same here as it
                            does on the calendar, in bookings and in Stats. */}
                        {/* The rate sits right beside its room. A spacer used to
                            push it to the far edge, leaving a gap wide enough to
                            read a price against the wrong room — which on this
                            form means charging the wrong rate. RoomBadge takes a
                            fixed width from `rooms`, so the inputs still line up
                            in a column without anything holding them apart. */}
                        <RoomBadge room={room} rooms={activeRooms} />
                        <span className="text-sm text-gray-400">$</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          // The room's own rate as placeholder, so an empty box
                          // reads as "pays the usual" rather than as missing data.
                          placeholder={String(room.price ?? "")}
                          value={prices[room.id] ?? ""}
                          onChange={(e) =>
                            setPrices((p) => ({ ...p, [room.id]: e.target.value }))
                          }
                          className="w-24 rounded-lg border border-gray-300 px-2 py-1 text-right text-sm focus:border-gray-400 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                  {/* Says what the code actually does. There is no endpoint to
                      delete a saved rate, so promising that a cleared box removes
                      one would be a lie the host only discovers later. */}
                  <p className="mt-1 text-[11px] leading-tight text-gray-400">
                    {addMode
                      ? "Filled in with each room's usual rate, and saved as this guest's rates. Change one for their own price, or enter 0 to comp a room."
                      : "Blank means this guest pays the room's usual rate. Enter 0 to comp a room. A saved rate can be changed, but not cleared."}
                  </p>
                </div>
              )}

              {errorMessage && (
                <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700">
                  {errorMessage}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {/* Destructive action kept quiet and apart from the everyday
                    ones — it still arms a confirmation before anything happens. */}
                {addMode ? (
                  <span />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(true);
                      setPendingConfirm(null);
                    }}
                    className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-semibold text-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white"
                  >
                    {addMode ? "Add guest" : "Save"}
                  </button>
                </div>
              </div>
            </form>

            {/* Name mismatch confirmation */}
            {pendingConfirm && (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-900">
                  "{pendingConfirm.name}" is not in your guest list. What would you like
                  to do?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="flex-1 rounded-lg bg-blue-600 px-2 py-1.5 text-xs font-semibold text-white"
                    onClick={() => {
                      onAdd(
                        {
                          name: pendingConfirm.name,
                          phone: pendingConfirm.phone,
                          email: pendingConfirm.email,
                          notes: pendingConfirm.notes,
                          returning: true,
                        },
                        (msg) => {
                          setErrorMessage(msg);
                          setPendingConfirm(null);
                        },
                      );
                    }}
                  >
                    Add new
                  </button>
                  <button
                    type="button"
                    className="flex-1 rounded-lg bg-gray-900 px-2 py-1.5 text-xs font-semibold text-white"
                    onClick={() => {
                      if (!selectedGuest) return;
                      onSave({ ...selectedGuest, ...pendingConfirm }, (msg) => {
                        setErrorMessage(msg);
                        setPendingConfirm(null);
                      });
                    }}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-white px-2 py-1.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-300"
                    onClick={() => setPendingConfirm(null)}
                  >
                    Back
                  </button>
                </div>
              </div>
            )}

            {/* Delete confirmation */}
            {confirmDelete && (
              <div className="flex flex-col gap-2 rounded-xl border border-red-300 bg-red-50 p-3">
                <p className="text-xs font-semibold text-red-900">
                  Delete "{selectedGuest?.name}"? This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={`${DANGER_BUTTON} flex-1`}
                    onClick={() => {
                      if (!selectedGuest) return;
                      onDelete(selectedGuest.id, (msg) => {
                        setErrorMessage(msg);
                        setConfirmDelete(false);
                      });
                    }}
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    className="flex-1 rounded-lg bg-white px-2 py-1.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-300"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <PickerModal
        open={guestPickerOpen}
        title="Choose guest"
        subtitle={`${selectableGuests.length} returning guests`}
        options={guestOptions}
        value={selectedGuestId}
        onChange={handleGuestChange}
        onClose={() => setGuestPickerOpen(false)}
        searchable
        searchPlaceholder="Search name or phone"
        // The search box is where the host looks for a guest, so it is also
        // where a missing one gets added. What they typed goes into the form —
        // as the phone if it is a number, the name otherwise — rather than being
        // typed a second time.
        onCreate={
          onNewGuest
            ? (q) =>
                /^[\d\s()+.-]+$/.test(q)
                  ? onNewGuest({ name: "", phone: q })
                  : onNewGuest({ name: q, phone: "" })
            : undefined
        }
        createLabel={(q) => `Add "${q}" as a new guest`}
      />
    </div>,
    document.body,
  );
};

export default ManageGuestModal;
