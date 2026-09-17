import { STUDY_KINDS, type Material, type StudyKind } from "@tilearn/shared";
import { useLanguage } from "../i18n";
import { ICON_STROKE, KIND_ICONS } from "../icons";

/** The four study kinds in a row, coloured in when made. */
export function KindDots({ material, here }: { material: Material; here?: StudyKind }) {
  const { t } = useLanguage();
  return (
    <span className="kind-dots">
      {STUDY_KINDS.map((k) => {
        const Icon = KIND_ICONS[k];
        const made = Boolean(material.study[k]);
        return (
          <span key={k} className={`kind-dot${made ? " made" : ""}${k === here ? " here" : ""}`}>
            <Icon className="icon" size={15} strokeWidth={ICON_STROKE} aria-hidden />
            {t.kinds[k]}
            {/* Made or not is shown by colour alone, which a screen reader cannot see. */}
            <span className="sr-only">: {made ? t.rail.made : t.rail.notYet}</span>
          </span>
        );
      })}
    </span>
  );
}
