import BarEnd from "./BarEnd";
import Choices from "../ui/Choices";

/** "What do you need?": grade, and on phones the thickness. The desktop board shows every thickness at once. */
export default function SpecPicker({ grades, grade, onGrade, sizes, mm, onSize }) {
  return (
    <div className="space-y-5">
      {grades.length > 1 && (
        <Choices layout="row" compact legend="Grade" value={grade || ""} onChange={onGrade} options={[{ value: "", label: "All" }, ...grades.map((g) => ({ value: g, label: g }))]} />
      )}
      <div className="lg:hidden">
        <Choices
          layout="row" legend="Thickness" value={mm} onChange={onSize}
          options={sizes.map((s) => ({ value: s, label: `${s} mm`, art: (active) => <BarEnd mm={s} active={active} /> }))}
        />
      </div>
    </div>
  );
}
